// Dev only: injected into each phone (same-origin iframe) of dev/showcase.html to open one screen.
// It runs as a classic script, so it can use the app's own functions and state.
window.__show = {
  /** Fresh shared group from the built-in demo data, with Plus switched on through the simulated Stripe. */
  async setup() {
    // never on the real site: this wipes the app's local data
    if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) throw new Error('showcase runs only locally');
    Object.keys(localStorage).filter(k => k.startsWith('whodrives-plus.')).forEach(k => localStorage.removeItem(k));
    store.groups = {}; store.current = null;
    wheelArmed = false;
    createDemo();
    const demo = Object.values(store.groups).find(g => g.docs.settings?.d?.title?.startsWith('Florbal'));
    const g = newGroup();
    g.docs = JSON.parse(JSON.stringify(demo.docs));
    Object.values(g.docs).forEach(v => { v.dirty = true; });
    const adam = Object.keys(g.docs).find(k => k.startsWith('m:') && g.docs[k].d.name === 'Adam').slice(2);
    store.groups = { [g.id]: g }; store.current = g.id;
    setMe(adam, g);
    persist();
    sync.running = false;
    await runSync();
    const keys = await groupKeys(g), manage = newSecret();
    const { url } = await billing('billing-checkout', { token: keys.auth, interval: 'year', return_url: returnUrl(), manage });
    const mm = readMap(MANAGE_KEY); mm[g.id] = manage; writeMap(MANAGE_KEY, mm);
    await fetch(url + '/pay', { method: 'POST', mode: 'no-cors' });
    for (let i = 0; i < 10 && !isPlus(g); i++) { await new Promise(r => setTimeout(r, 400)); await runSync(); }
    render();
    return isPlus(g);
  },
  home() { closeWheel(true); closeSheet(); goTab('home'); },
  async trip() {
    goTab('home'); openTripSheet();
    for (let i = 0; i < 40 && !tp?.res; i++) await new Promise(r => setTimeout(r, 200));
    const sec = [...document.querySelectorAll('#sheet .sec')].find(e => /trasa/i.test(e.textContent));
    if (sec) document.getElementById('sheet').scrollTo({ top: sec.offsetTop - 140, behavior: 'smooth' });
  },
  wheel() {
    goTab('home');
    const tied = members().filter(m => m.car).slice(0, 3);
    openWheel({ driver: tied[2], tied, km: 0, h: 914279388, sig: 'showcase|' + Date.now() });
  },
  settle() {
    goTab('settle');
    const s = plan(), i = s.findIndex(x => !M(x.from).car);
    if (i >= 0) openQr(s[i]);
  },
  plus() { // the offer as a group without Plus sees it
    goTab('group');
    const g = grp(), keep = g.planUntil;
    g.planUntil = 0; openPlusSheet(); g.planUntil = keep;
  },
  report() {
    goTab('settle');
    openReport();
    document.querySelector('#sheet [data-act="report-period"][data-k="all"]')?.click();
  },
  group() { closeSheet(); goTab('group'); },
};
