'use strict';
/* =====================================================================
   WhoDrives – feedback & fun (loaded after maps.js, before app.js)
   - sounds made on the fly with Web Audio: no audio files, nothing licensed
   - 🔥 after logging km, ✓ + "ka-ching" after a finished trip
   - "I'm here": the waiting person's phone rings (when WhoDrives is open)
   - month summary, always 1st → last day of a calendar month
   - Wrapped preview for the group and for each person (story style)
   - invite by QR code, "add to home screen"
   ===================================================================== */

/* ---------- Sounds & vibration ---------- */
const SOUND_KEY = 'whodrives-plus.sound';
const soundOn = () => { try { return localStorage.getItem(SOUND_KEY) !== '0'; } catch (e) { return true; } };
let actx = null;
function audio() {
  if (!soundOn()) return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!actx) { try { actx = new AC(); } catch (e) { return null; } }
  if (actx.state === 'suspended') actx.resume().catch(() => {});
  return actx;
}
// browsers only allow sound after the person has touched the page: get it ready on the first tap
addEventListener('pointerdown', () => { if (soundOn()) audio(); }, { once: true, capture: true });

function tone(c, { f, t = 0, d = 0.25, type = 'sine', v = 0.2, f2 = 0 }) {
  const o = c.createOscillator(), g = c.createGain(), at = c.currentTime + t;
  o.type = type;
  o.frequency.setValueAtTime(f, at);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, at + d);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(v, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + d);
  o.connect(g).connect(c.destination);
  o.start(at); o.stop(at + d + 0.03);
}
function hiss(c, { t = 0, d = 0.08, v = 0.12, hp = 3000 }) {
  const len = Math.ceil(c.sampleRate * d), buf = c.createBuffer(1, len, c.sampleRate), ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = buf; f.type = 'highpass'; f.frequency.value = hp; g.gain.value = v;
  s.connect(f).connect(g).connect(c.destination);
  s.start(c.currentTime + t);
}
const sfx = {
  /** "ka-ching": a short rattle and two bright bells (our own sound, made here) */
  ching() {
    const c = audio(); if (!c) return;
    hiss(c, { d: 0.06, v: 0.1 }); hiss(c, { t: 0.06, d: 0.05, v: 0.07, hp: 5000 });
    [[1318.5, 0.1], [1760, 0.19]].forEach(([f, t]) => { tone(c, { f, t, d: 0.9, type: 'triangle', v: 0.17 }); tone(c, { f: f * 2.76, t, d: 0.35, v: 0.035 }); });
  },
  /** a warm "whoosh" with a spark on top */
  fire() {
    const c = audio(); if (!c) return;
    hiss(c, { d: 0.32, v: 0.09, hp: 700 });
    tone(c, { f: 180, f2: 620, d: 0.28, type: 'sawtooth', v: 0.035 });
    tone(c, { f: 988, t: 0.16, d: 0.4, type: 'triangle', v: 0.1 });
    tone(c, { f: 1480, t: 0.24, d: 0.35, type: 'triangle', v: 0.06 });
  },
  /** ding-dong, twice: somebody is waiting for you */
  bell() {
    const c = audio(); if (!c) return;
    [[659.3, 0], [523.3, 0.45], [659.3, 1.3], [523.3, 1.75]].forEach(([f, t]) => { tone(c, { f, t, d: 1.2, v: 0.26 }); tone(c, { f: f * 3, t, d: 0.4, v: 0.04 }); });
  },
  pop() { const c = audio(); if (!c) return; tone(c, { f: 520, f2: 1040, d: 0.12, type: 'triangle', v: 0.12 }); },
  whoosh() { const c = audio(); if (!c) return; hiss(c, { d: 0.22, v: 0.05, hp: 1800 }); }
};
const buzz = p => { try { if (soundOn()) navigator.vibrate?.(p); } catch (e) {} };
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- 🔥 and ✓ ---------- */
function fxLayer() {
  let l = document.getElementById('fx');
  if (!l) { l = document.createElement('div'); l.id = 'fx'; l.className = 'fx'; l.setAttribute('aria-hidden', 'true'); $('#app').appendChild(l); }
  return l;
}
function emojiBurst(list = ['🔥'], n = 16) {
  const l = fxLayer(), count = reducedMotion() ? 1 : n;
  for (let i = 0; i < count; i++) {
    const s = document.createElement('span');
    s.className = 'fx-emoji';
    s.textContent = list[i % list.length];
    s.style.left = `${8 + Math.random() * 84}%`;
    s.style.setProperty('--dx', `${Math.round((Math.random() - 0.5) * 90)}px`);
    s.style.setProperty('--r', `${Math.round((Math.random() - 0.5) * 50)}deg`);
    s.style.setProperty('--s', (0.8 + Math.random() * 0.9).toFixed(2));
    s.style.animationDelay = `${(Math.random() * 0.35).toFixed(2)}s`;
    s.style.animationDuration = `${(1.3 + Math.random() * 0.8).toFixed(2)}s`;
    s.addEventListener('animationend', () => s.remove());
    l.appendChild(s);
  }
}
function checkPop(text) {
  const el = document.createElement('div');
  el.className = 'fx-check';
  el.innerHTML = `<svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27l7.5 7.5L38 19"/></svg>${text ? `<b>${esc(text)}</b>` : ''}`;
  fxLayer().appendChild(el);
  setTimeout(() => el.remove(), 1900);
}
function celebrate(kind, text) {
  if (kind === 'km') { emojiBurst(['🔥', '🔥', '🔥', '✨']); sfx.fire(); buzz(30); }
  if (kind === 'done') { checkPop(text); sfx.ching(); buzz([25, 70, 35]); }
  if (kind === 'party') { emojiBurst(['🎉', '🏆', '✨', '🚗', '👑'], 18); sfx.ching(); }
}

/* ---------- Overlays on top of everything (the "I'm here" ring, Wrapped) ---------- */
let funOv = null; // { el, close }
function openFunOverlay(cls, html, onClose) {
  closeFunOverlay();
  const el = document.createElement('div');
  el.className = cls;
  el.innerHTML = html;
  $('#app').appendChild(el);
  BG.forEach(s => $(s).setAttribute('inert', ''));
  $('#sheet').setAttribute('inert', '');
  requestAnimationFrame(() => el.classList.add('show'));
  funOv = { el, onClose };
  return el;
}
function closeFunOverlay() {
  if (!funOv) return false;
  const { el, onClose } = funOv;
  funOv = null;
  el.remove();
  $('#sheet').removeAttribute('inert');
  if (!$('#app').classList.contains('open') && !wheel) BG.forEach(s => $(s).removeAttribute('inert'));
  onClose && onClose();
  return true;
}
const funOverlayClose = () => closeFunOverlay();

/* ---------- "I'm here": the driver waits at your stop ----------
   The driver taps "Jsem tu" (or GPS sees the car at the stop): the trip document gets here = { id, at }.
   The waiting person's phone, with WhoDrives open, rings and shows a big card. While somebody waits
   for a pickup their phone syncs every 8 s instead of 20 s. A web app can't ring a closed app, so the
   driver also gets a one-tap SMS. */
const HERE_FRESH = 10 * 60e3, HERE_KEY = 'whodrives-plus.here';
function hereCheck() {
  if (funOv || document.visibilityState === 'hidden') return;
  const me = meId();
  if (!me) return;
  const t = activeTrips().find(x => !x.planned && x.here?.id === me && x.driver !== me && Date.now() - x.here.at < HERE_FRESH);
  if (!t) return;
  const seen = readMap(HERE_KEY);
  if (seen[t.id] === t.here.at) return;
  seen[t.id] = t.here.at;
  writeMap(HERE_KEY, Object.fromEntries(Object.entries(seen).slice(-20)));
  const d = M(t.driver), place = M(me).place?.label;
  openFunOverlay('here-ov', `<div class="here-card" role="alertdialog" aria-modal="true" aria-labelledby="hereTitle">
      <div class="here-car" aria-hidden="true">🚗</div>
      <span class="wheel-lbl">${esc(agoText(Date.now() - t.here.at))}</span>
      <h3 id="hereTitle" tabindex="-1">${esc(d.name)} je tu!</h3>
      <p>Čeká na tebe${place ? ` – ${esc(shortLabel(place))}` : ''}. Můžeš vyrazit ven 🙂</p>
      <button class="btn primary" data-act="here-ok" type="button">👍 Jdu!</button>
      ${d.phone && addrAllowed() ? `<a class="btn outline block" style="margin-top:8px" href="tel:${esc(d.phone)}">📞 Zavolat řidiči</a>` : ''}
    </div>`);
  funOv.el.querySelector('#hereTitle').focus({ preventScroll: true });
  sfx.bell(); buzz([300, 120, 300, 120, 300]);
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(hereCheck, 400); });
setInterval(() => { // (app.js isn't loaded yet when this file runs: look things up inside)
  if (!SYNC_ON || document.visibilityState !== 'visible' || sync.running) return;
  const me = meId();
  if (me && activeTrips().some(t => !t.planned && t.driver !== me && !t.ret && t.stops.some((s, i) => s.id === me && i >= t.leg))) runSync();
}, 8000);

/* ---------- Month summary: 1st day 00:00 → last day 23:59 ---------- */
const MONTHS = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
const MONTHS_IN = ['v lednu', 'v únoru', 'v březnu', 'v dubnu', 'v květnu', 'v červnu', 'v červenci', 'v srpnu', 'v září', 'v říjnu', 'v listopadu', 'v prosinci'];
const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);
const MONTH_KEY = 'whodrives-plus.month';

/** Everything from shared rides (2+ people) in [from, to). */
function periodStats(from, to) {
  const ms = members(), per = {};
  ms.forEach(m => (per[m.id] = { m, drove: 0, droveN: 0, rode: 0, rodeN: 0, night: 0, sober: 0 }));
  const rs = rides().filter(r => r.ts >= from && r.ts < to && r.riders.length >= 2).sort((a, b) => a.ts - b.ts);
  const months = new Array(12).fill(0), labels = {}, pairs = {};
  let km = 0, savedKm = 0;
  rs.forEach(r => {
    km += r.km;
    months[new Date(r.ts).getMonth()] += r.km;
    labels[r.label] = (labels[r.label] || 0) + 1;
    const d = per[r.driver];
    if (d) { d.drove += r.km; d.droveN++; if (r.night) d.night++; if (r.sober) d.sober++; }
    r.riders.forEach(id => { const p = per[id]; if (p && id !== r.driver) { p.rode += r.km; p.rodeN++; } });
    const inCar = r.riders.filter(id => per[id]);
    for (let i = 0; i < inCar.length; i++) for (let j = i + 1; j < inCar.length; j++) {
      const k = [inCar[i], inCar[j]].sort().join('|'); pairs[k] = (pairs[k] || 0) + 1;
    }
    savedKm += Math.max(0, r.riders.filter(id => per[id]?.m.car).length - 1) * r.km;
  });
  const rows = Object.values(per);
  const top = k => { const max = Math.max(0, ...rows.map(p => p[k])); return max > 0 ? { who: rows.filter(p => p[k] === max).map(p => p.m), v: max } : null; };
  const topLabel = Object.entries(labels).sort((a, b) => b[1] - a[1])[0];
  const topPair = Object.entries(pairs).sort((a, b) => b[1] - a[1])[0];
  return {
    rides: rs, km: Math.round(km), savedKm: Math.round(savedKm), co2: Math.round(savedKm * 0.14), rows, months, per,
    taxi: top('drove'), princess: top('rode'), owl: top('night'), sober: top('sober'),
    topLabel: topLabel ? { label: topLabel[0], n: topLabel[1] } : null,
    topPair: topPair && topPair[1] >= 2 ? { ids: topPair[0].split('|'), n: topPair[1] } : null
  };
}
function monthStats(y, m) {
  const from = new Date(y, m, 1).getTime(), to = new Date(y, m + 1, 1).getTime();
  return { y, m, from, to, ...periodStats(from, to) };
}
const isThisMonth = (y, m) => { const n = new Date(); return n.getFullYear() === y && n.getMonth() === m; };
const prevMonth = () => { const n = new Date(); return n.getMonth() ? [n.getFullYear(), n.getMonth() - 1] : [n.getFullYear() - 1, 11]; };
const lastDay = (y, m) => new Date(y, m + 1, 0).getDate();
const whoNames = w => joinNames(w.who.map(m => m.name));
const avStack = (list, cls = '') => `<span class="av-stack ${cls}">${list.slice(0, 3).map(m => av(m)).join('')}</span>`;

/** Once per phone and group: the month that has just ended, on the first open after it. */
function monthCheck() {
  const g = grp();
  if (!g || g.joining || members().length < 2 || funOv) return;
  const [y, m] = prevMonth(), tag = `${y}-${pad(m + 1)}`, seen = readMap(MONTH_KEY);
  if (seen[g.id] === tag) return;
  seen[g.id] = tag; writeMap(MONTH_KEY, seen);
  if (monthStats(y, m).rides.length) openMonth(y, m, true);
}

let mon = null;
function openMonth(y, m, fresh = false) {
  mon = { y, m, fresh };
  openSheetShell(monthHtml(), 'month');
  if (fresh) setTimeout(() => celebrate('party'), 350);
  countUp($('#sheet'));
}
function awardHtml(icon, title, w, line) {
  if (!w) return '';
  return `<div class="award">
    <span class="aw-ico" aria-hidden="true">${icon}</span>
    <div class="aw-main"><small>${title}</small><b>${esc(whoNames(w))}${w.who.some(m => m.id === meId()) ? ' <span class="tag you">ty</span>' : ''}</b><span>${line}</span></div>
    ${avStack(w.who)}
  </div>`;
}
function monthHtml() {
  const { y, m, fresh } = mon, st = monthStats(y, m), live = isThisMonth(y, m);
  const first = new Date(Math.min(...Object.values(grp().docs).filter(v => v.d && !v.del && v.d.ts).map(v => v.d.ts), Date.now()));
  const canBack = new Date(y, m, 1) > new Date(first.getFullYear(), first.getMonth(), 1);
  const title = fresh ? `${cap1(MONTHS[m])} je za námi 🎉` : live ? `${cap1(MONTHS[m])} zatím` : `${cap1(MONTHS[m])} ${y}`;
  const body = st.rides.length ? `
    <div class="mon-stats">
      <div class="big"><b data-count="${st.km}" data-suffix=" km">${st.km.toLocaleString('cs-CZ')} km</b><small>ujeto spolu</small></div>
      <div><b data-count="${st.co2}" data-prefix="−" data-suffix=" kg">−${st.co2} kg</b><small>CO₂ ušetřeno</small></div>
      <div><b data-count="${st.rides.length}">${st.rides.length}</b><small>${plural(st.rides.length, 'jízda', 'jízdy', 'jízd')}</small></div>
    </div>
    ${awardHtml('🚕', 'Taxikář měsíce', st.taxi, `odřídil(a) <b>${Math.round(st.taxi?.v || 0)} km</b>`)}
    ${awardHtml('👑', 'Passenger princess měsíce', st.princess, `nechal(a) se vozit <b>${Math.round(st.princess?.v || 0)} km</b>`)}
    <div class="sec"><span>Celá parta</span><small>🚗 za volantem · 🎒 vezli ho</small></div>
    <div class="list">${st.rows.filter(p => p.droveN || p.rodeN).sort((a, b) => b.drove - a.drove || b.rode - a.rode).map(p => `
      <div class="row${p.m.id === meId() ? ' me' : ''}">${av(p.m)}
        <div class="main"><b>${esc(p.m.name)}${youTag(p.m.id)}</b><small>🚗 ${Math.round(p.drove)} km${p.droveN ? ` (${p.droveN}×)` : ''} · 🎒 ${Math.round(p.rode)} km</small></div>
      </div>`).join('')}</div>
    ${live ? `<p class="fine">Měsíc ještě běží – počítá se do ${lastDay(y, m)}. ${m + 1}. Celkové výsledky přijdou 1. ${(m + 1) % 12 + 1}.</p>` : ''}
    <button class="btn primary" style="margin-top:14px" data-act="month-share" type="button">📣 Poslat partě</button>`
    : `<div class="empty" style="padding:28px 8px"><span class="big">🗓️</span><b>${cap1(MONTHS_IN[m])} žádné společné jízdy</b>${live ? 'Zapište první a soutěž o taxikáře měsíce začíná.' : 'Zkus jiný měsíc.'}</div>`;
  return `${sheetHead(title)}
    <div class="mon-nav">
      <button class="icon-btn" data-act="month-nav" data-d="-1" type="button" aria-label="Předchozí měsíc" ${canBack ? '' : 'disabled'}>‹</button>
      <span>1. ${m + 1}. – ${lastDay(y, m)}. ${m + 1}. ${y}</span>
      <button class="icon-btn" data-act="month-nav" data-d="1" type="button" aria-label="Další měsíc" ${live ? 'disabled' : ''}>›</button>
    </div>
    ${body}`;
}
function monthCardHtml() {
  const now = new Date();
  let y = now.getFullYear(), m = now.getMonth(), st = monthStats(y, m), prev = false;
  if (!st.rides.length && now.getDate() <= 10) { [y, m] = prevMonth(); st = monthStats(y, m); prev = true; }
  if (!st.rides.length) return '';
  const cell = (icon, w, lbl) => `<div><span aria-hidden="true">${icon}</span><b>${w ? esc(w.who[0].name) + (w.who.length > 1 ? ` +${w.who.length - 1}` : '') : '–'}</b><small>${lbl}</small></div>`;
  return `<button class="month-card" data-act="month" data-y="${y}" data-m="${m}" type="button">
    <span class="mc-head"><b>📅 ${prev ? `${cap1(MONTHS[m])} – výsledky` : `${cap1(MONTHS[m])} zatím`}</b><small>${prev ? 'celý měsíc' : `do ${lastDay(y, m)}. ${m + 1}.`}</small>${icons.chev}</span>
    <span class="mc-grid">
      <div><span aria-hidden="true">🛣️</span><b>${st.km.toLocaleString('cs-CZ')} km</b><small>ujeto</small></div>
      ${cell('🚕', st.taxi, 'taxikář')}
      ${cell('👑', st.princess, 'princess')}
    </span>
  </button>`;
}
const monthRowHtml = () => `<button class="row row-btn" data-act="month" type="button">
  <span class="main"><b>🗓️ Měsíční shrnutí</b><small>Km, CO₂, taxikář a passenger princess měsíce</small></span>${icons.chev}</button>`;
function monthShare() {
  const { y, m } = mon, st = monthStats(y, m);
  const text = [`🗓️ ${cap1(MONTHS[m])} ${y} – ${settings().title}`,
    `🛣️ ${st.km} km spolu · 🌍 CO₂ −${st.co2} kg · ${st.rides.length} ${plural(st.rides.length, 'jízda', 'jízdy', 'jízd')}`,
    st.taxi ? `🚕 Taxikář měsíce: ${whoNames(st.taxi)} (${Math.round(st.taxi.v)} km)` : '',
    st.princess ? `👑 Passenger princess: ${whoNames(st.princess)} (${Math.round(st.princess.v)} km)` : '', '– WhoDrives'].filter(Boolean).join('\n');
  shareText({ title: 'Shrnutí měsíce', text });
}

/** Numbers count up when they appear (data-count, optional data-prefix / data-suffix). */
function countUp(root) {
  if (reducedMotion()) return;
  root.querySelectorAll('[data-count]').forEach(el => {
    const to = +el.dataset.count, pre = el.dataset.prefix || '', suf = el.dataset.suffix || '', t0 = performance.now(), dur = 1100;
    if (!(to > 0)) return;
    const step = now => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = `${pre}${Math.round(to * e).toLocaleString('cs-CZ')}${suf}`;
      if (k < 1 && document.contains(el)) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

/* ---------- Wrapped (preview): the group's year and your own, Spotify-style stories ---------- */
const WR_DUR = 6500;
let wr = null;
const wrYear = () => { const n = new Date(); return n.getMonth() === 0 && n.getDate() <= 15 ? n.getFullYear() - 1 : n.getFullYear(); };
function yearStats(y) { return { y, ...periodStats(new Date(y, 0, 1).getTime(), new Date(y + 1, 0, 1).getTime()) }; }
const S = (bg, html) => ({ bg, html });
function kmCompare(km) {
  if (km >= 205) return `To je jako <b>${num(km / 205, 1)}×</b> z Prahy do Brna.`;
  if (km >= 42) return `To je <b>${num(km / 42.2, 1)}</b> maratonu – jenže vsedě.`;
  return 'Dobrý začátek. Příští rok to rozjedete.';
}
function monthBars(months) {
  const max = Math.max(1, ...months), now = new Date();
  return `<div class="wr-bars-chart" aria-hidden="true">${months.map((v, i) => `<span class="${v === max && v > 0 ? 'peak' : ''}${wrYear() === now.getFullYear() && i > now.getMonth() ? ' future' : ''}"><i style="height:${Math.max(4, v / max * 100)}%"></i><small>${MONTHS[i].slice(0, 2)}</small></span>`).join('')}</div>`;
}
const bigAv = m => `<span class="av wr-av" style="background:${esc(m.color)}">${esc(m.name[0])}</span>`;

function groupSlides(y) {
  const st = yearStats(y), t = esc(settings().title);
  const intro = S('wr-c1', `<span class="wr-k">WhoDrives Wrapped</span><b class="wr-mega">${y}</b><p class="wr-p">${t}</p><span class="wr-chip">náhled</span>`);
  if (!st.rides.length) return [intro, S('wr-c2', `<span class="wr-k">Zatím ticho na silnici</span><b class="wr-t">Letos žádné společné jízdy</b><p class="wr-p">Až budete jezdit spolu, tady se objeví váš rok.</p>`)];
  const best = st.months.indexOf(Math.max(...st.months));
  const sl = [intro,
    S('wr-c2', `<span class="wr-k">Letos jste spolu najeli</span><b class="wr-mega" data-count="${st.km}">${st.km.toLocaleString('cs-CZ')}</b><b class="wr-t">kilometrů</b><p class="wr-p">${kmCompare(st.km)}</p>`),
    S('wr-c3', `<span class="wr-k">${st.rides.length} ${plural(st.rides.length, 'společná jízda', 'společné jízdy', 'společných jízd')}</span><b class="wr-t">Nejvíc jste jezdili ${MONTHS_IN[best]}</b>${monthBars(st.months)}<p class="wr-p">${Math.round(st.months[best])} km za jediný měsíc.</p>`)];
  if (st.topLabel) sl.push(S('wr-c4', `<span class="wr-k">Vaše cesta roku</span><b class="wr-t wr-huge">${esc(st.topLabel.label)}</b><p class="wr-p">Jeli jste tam <b>${st.topLabel.n}×</b>. Auto už tam trefí samo.</p>`));
  if (st.taxi) sl.push(S('wr-c5', `<span class="wr-k">🚕 Taxikář roku</span>${st.taxi.who.map(bigAv).join('')}<b class="wr-t">${esc(whoNames(st.taxi))}</b><p class="wr-p">Odřídil(a) <b data-count="${Math.round(st.taxi.v)}" data-suffix=" km">${Math.round(st.taxi.v)} km</b> – to je ${Math.round(st.taxi.v / Math.max(1, st.km) * 100)} % všech kilometrů party.</p>`));
  if (st.princess) sl.push(S('wr-c6', `<span class="wr-k">👑 Passenger princess roku</span>${st.princess.who.map(bigAv).join('')}<b class="wr-t">${esc(whoNames(st.princess))}</b><p class="wr-p">Nechal(a) se vozit <b>${Math.round(st.princess.v)} km</b>. Zadní sedadlo je trůn.</p>`));
  sl.push(S('wr-c7', `<span class="wr-k">🌍 Díky spolujízdě</span><b class="wr-mega" data-count="${st.co2}" data-prefix="−">−${st.co2}</b><b class="wr-t">kg CO₂</b><p class="wr-p">Auta zůstala doma na <b>${st.savedKm.toLocaleString('cs-CZ')} km</b>.${st.co2 >= 22 ? ` Tolik CO₂ spolykají za rok asi ${Math.round(st.co2 / 22)} ${plural(Math.round(st.co2 / 22), 'strom', 'stromy', 'stromů')}.` : ''}</p>`));
  const extra = [];
  if (st.owl) extra.push(`<li><span>🌙</span><div><small>Noční sova</small><b>${esc(whoNames(st.owl))}</b><em>${st.owl.v}× v noci za volantem</em></div></li>`);
  if (st.sober) extra.push(`<li><span>🥤</span><div><small>Střízlivý hrdina</small><b>${esc(whoNames(st.sober))}</b><em>${st.sober.v}× nepil(a), aby ostatní mohli</em></div></li>`);
  if (st.topPair) extra.push(`<li><span>🤝</span><div><small>Nerozlučná dvojka</small><b>${esc(joinNames(st.topPair.ids.map(id => M(id).name)))}</b><em>${st.topPair.n}× ve stejném autě</em></div></li>`);
  if (extra.length) sl.push(S('wr-c8', `<span class="wr-k">Ceny party</span><ul class="wr-awards">${extra.join('')}</ul>`));
  sl.push(S('wr-c1', `<span class="wr-k">${t} · ${y}</span><div class="wr-sum">
      <div><b>${st.km.toLocaleString('cs-CZ')}</b><small>km spolu</small></div><div><b>${st.rides.length}</b><small>jízd</small></div>
      <div><b>−${st.co2}</b><small>kg CO₂</small></div><div><b>${esc(st.taxi ? st.taxi.who[0].name : '–')}</b><small>taxikář</small></div></div>
      <div class="wr-acts"><button class="btn light" data-act="wr-share" type="button">📣 Sdílet</button>${meId() ? '<button class="btn accent" data-act="wr-me" type="button">Můj Wrapped →</button>' : ''}</div>`, true));
  sl[sl.length - 1].last = true;
  return sl;
}

function personaOf(p) {
  const tot = p.drove + p.rode;
  if (!tot) return null;
  const r = p.drove / tot;
  if (r >= 0.65) return { icon: '🚕', name: 'Taxikář', text: 'Bez tebe by parta chodila pěšky. Volant ti sluší.' };
  if (r <= 0.35) return { icon: '👑', name: 'Passenger princess', text: 'Zadní sedadlo je tvůj trůn a DJ pult zároveň.' };
  return { icon: '⚖️', name: 'Férovka', text: 'Půl roku za volantem, půl na sedadle spolujezdce. Přesně podle WhoDrives.' };
}
function meSlides(y) {
  const me = meId(), st = yearStats(y), p = st.per[me], m = M(me);
  const intro = S('wr-c6', `<span class="wr-k">Tvůj rok ${y}</span>${bigAv(m)}<b class="wr-t">${esc(m.name)}</b><p class="wr-p">${esc(settings().title)}</p><span class="wr-chip">náhled</span>`);
  if (!p || !(p.droveN + p.rodeN)) return [intro, S('wr-c2', `<b class="wr-t">Letos jsi s partou ještě nejel(a)</b><p class="wr-p">První jízda a tvůj Wrapped se začne plnit.</p>`)];
  const drivers = st.rows.filter(x => x.drove > 0).sort((a, b) => b.drove - a.drove), rank = drivers.findIndex(x => x.m.id === me) + 1;
  const buddies = {};
  st.rides.filter(r => r.riders.includes(me)).forEach(r => r.riders.forEach(id => { if (id !== me) buddies[id] = (buddies[id] || 0) + 1; }));
  const buddy = Object.entries(buddies).sort((a, b) => b[1] - a[1])[0];
  const labels = {};
  st.rides.filter(r => r.riders.includes(me)).forEach(r => (labels[r.label] = (labels[r.label] || 0) + 1));
  const fav = Object.entries(labels).sort((a, b) => b[1] - a[1])[0];
  const pers = personaOf(p);
  const sl = [intro,
    S('wr-c2', `<span class="wr-k">Za volantem jsi letos ujel(a)</span><b class="wr-mega" data-count="${Math.round(p.drove)}">${Math.round(p.drove)}</b><b class="wr-t">km</b><p class="wr-p">${p.droveN ? `${p.droveN}× jsi vezl(a) partu${rank ? ` – <b>${rank}. místo</b> z ${drivers.length} řidičů` : ''}.` : 'Letos jsi neřídil(a) ani jednou. Vozili tě.'}</p>`),
    S('wr-c3', `<span class="wr-k">A tebe vozili</span><b class="wr-mega" data-count="${Math.round(p.rode)}">${Math.round(p.rode)}</b><b class="wr-t">km</b><p class="wr-p">${p.rodeN}× jsi seděl(a) vedle řidiče nebo vzadu.</p>`)];
  if (buddy) sl.push(S('wr-c5', `<span class="wr-k">Tvůj parťák do auta</span>${bigAv(M(buddy[0]))}<b class="wr-t">${esc(M(buddy[0]).name)}</b><p class="wr-p">${buddy[1]}× jste jeli spolu.</p>`));
  if (fav) sl.push(S('wr-c4', `<span class="wr-k">Tvoje cesta roku</span><b class="wr-t wr-huge">${esc(fav[0])}</b><p class="wr-p">${fav[1]}× tam a zase zpátky.</p>`));
  if (pers) sl.push(S('wr-c8', `<span class="wr-k">Tvůj typ spolujízdy</span><span class="wr-emoji" aria-hidden="true">${pers.icon}</span><b class="wr-t">${pers.name}</b><p class="wr-p">${pers.text}</p>`));
  sl.push(S('wr-c1', `<span class="wr-k">${esc(m.name)} · ${y}</span><div class="wr-sum">
      <div><b>${Math.round(p.drove)}</b><small>km za volantem</small></div><div><b>${Math.round(p.rode)}</b><small>km vezli tebe</small></div>
      <div><b>${p.droveN + p.rodeN}</b><small>jízd</small></div><div><b>${pers ? pers.icon : '🚗'}</b><small>${pers ? pers.name : ''}</small></div></div>
      <div class="wr-acts"><button class="btn light" data-act="wr-share" type="button">📣 Sdílet</button><button class="btn accent" data-act="wr-group" type="button">Wrapped party →</button></div>`));
  sl[sl.length - 1].last = true;
  return sl;
}

function openWrapped(kind = 'group') {
  if (kind === 'me' && !meId()) return toast('Nejdřív řekni, kdo jsi – Skupina → Kdo jsem?');
  const y = wrYear(), slides = kind === 'me' ? meSlides(y) : groupSlides(y);
  const el = openFunOverlay('wr-ov', `
    <div class="wr-prog" aria-hidden="true">${slides.map(() => '<i><b></b></i>').join('')}</div>
    <button class="wr-x" data-act="wr-close" type="button" aria-label="Zavřít">${icons.x}</button>
    <button class="wr-tap prev" data-act="wr-prev" type="button" aria-label="Předchozí"></button>
    <button class="wr-tap next" data-act="wr-next" type="button" aria-label="Další"></button>
    <div class="wr-stage" aria-live="polite"></div>`, () => { clearTimeout(wr?.timer); wr = null; });
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'WhoDrives Wrapped');
  wr = { el, slides, i: -1, kind, y, timer: null };
  wrGo(0);
  el.querySelector('.wr-x').focus({ preventScroll: true });
}
function wrGo(i) {
  if (!wr) return;
  i = Math.max(0, Math.min(wr.slides.length - 1, i));
  if (i === wr.i) return;
  wr.i = i;
  const s = wr.slides[i], el = wr.el;
  el.className = `wr-ov show ${s.bg}`;
  el.querySelector('.wr-stage').innerHTML = `<div class="wr-slide">${s.html}</div>`;
  el.querySelectorAll('.wr-prog i').forEach((b, k) => { b.className = k < i ? 'done' : k === i ? 'now' : ''; });
  const bar = el.querySelector('.wr-prog i.now b');
  if (bar) bar.style.animationDuration = `${WR_DUR}ms`;
  countUp(el);
  sfx.whoosh();
  clearTimeout(wr.timer);
  if (!s.last) wr.timer = setTimeout(() => wrGo(wr.i + 1), WR_DUR);
}
function wrShare() {
  const y = wr.y;
  let text;
  if (wr.kind === 'me') {
    const p = yearStats(y).per[meId()], pers = p && personaOf(p);
    text = `🎁 Můj WhoDrives Wrapped ${y}\n🚗 Za volantem ${Math.round(p?.drove || 0)} km · 🎒 vezli mě ${Math.round(p?.rode || 0)} km${pers ? `\n${pers.icon} Jsem ${pers.name}` : ''}\n– WhoDrives`;
  } else {
    const st = yearStats(y);
    text = [`🎁 WhoDrives Wrapped ${y} – ${settings().title}`, `🛣️ ${st.km} km spolu · ${st.rides.length} jízd · 🌍 CO₂ −${st.co2} kg`,
      st.taxi ? `🚕 Taxikář roku: ${whoNames(st.taxi)}` : '', st.princess ? `👑 Passenger princess roku: ${whoNames(st.princess)}` : '', '– WhoDrives'].filter(Boolean).join('\n');
  }
  shareText({ title: 'WhoDrives Wrapped', text });
}
function wrappedCardHtml() {
  const n = new Date();
  if (!(n.getMonth() === 11 || (n.getMonth() === 0 && n.getDate() <= 15))) return '';
  const y = wrYear();
  if (!yearStats(y).rides.length) return '';
  return `<section class="wr-card">
    <span class="wr-chip">náhled</span>
    <b>🎁 WhoDrives Wrapped ${y}</b>
    <small>Váš rok na cestách: kilometry, taxikář a passenger princess roku, cesta roku.</small>
    <div class="acts"><button class="btn light" data-act="wrapped" data-kind="group" type="button">▶ Parta</button>
      <button class="btn glass" data-act="wrapped" data-kind="me" type="button">▶ Já</button></div>
  </section>`;
}
const wrappedRowHtml = () => `<button class="row row-btn" data-act="wrapped" data-kind="group" type="button">
  <span class="main"><b>🎁 Wrapped ${wrYear()} <span class="tag soon">náhled</span></b><small>Rok party jako na Spotify – pro partu i pro tebe</small></span>${icons.chev}</button>`;

/* ---------- Invite by QR code ----------
   WhoDrives is a web app: the camera opens the invite link, the app opens and adds the person
   to the group right away; from there it can go on the home screen. So one code does both. */
let inviteQrSvg = null;
function openInviteQr() {
  const g = grp();
  if (!g?.secret || !canShareLinks()) return;
  try { inviteQrSvg = QR.svg(inviteUrl(g), 2, 'QR kód pozvánky do skupiny'); } catch (e) { inviteQrSvg = null; }
  openSheetShell(`<div class="qr-box">
      ${sheetHead('Pozvat QR kódem')}
      <small class="qr-sub">${esc(settings().title)}</small>
      <div class="qr-frame invite">${inviteQrSvg || '<p>QR kód se nepodařilo vytvořit.</p>'}</div>
      <div class="qr-hint">Ať to naskenují foťákem v mobilu</div>
      <ol class="qr-steps">
        <li><span aria-hidden="true">📷</span>Otevřou foťák a namíří ho na kód.</li>
        <li><span aria-hidden="true">👆</span>Klepnou na odkaz – otevře se WhoDrives a rovnou je přidá do party.</li>
        <li><span aria-hidden="true">📲</span>Appka se pak přidá na plochu. Nic se nestahuje z obchodu, takže stačí tenhle jeden kód.</li>
      </ol>
      <div class="qr-acts">
        <button class="btn soft" style="flex:1" data-act="invite-qr-save" type="button">⬇️ Obrázek</button>
        <button class="btn primary" style="flex:2" data-act="invite" type="button">Poslat odkaz</button>
      </div>
      <p class="fine">Kód je klíč ke skupině – ukazuj ho jen lidem z party.</p>
    </div>`, 'qr-invite');
}

/* ---------- Add to home screen ---------- */
const INSTALL_KEY = 'whodrives-plus.install';
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (grp() && !$('#app').classList.contains('open')) render(); });
addEventListener('appinstalled', () => { installEvt = null; try { localStorage.setItem(INSTALL_KEY, '1'); } catch (e) {} });
const installDismissed = () => { try { return localStorage.getItem(INSTALL_KEY) === '1'; } catch (e) { return false; } };
function installCardHtml() {
  const g = grp();
  if (!g || g.demo || isStandalone() || installDismissed() || !/^https?:$/.test(location.protocol)) return '';
  if (!installEvt && !isIOS() && !isAndroid()) return '';
  return `<section class="card me-card install-card">
    <div class="me-head"><h4>📲 Přidej si WhoDrives na plochu</h4><button class="close-x" data-act="install-skip" type="button" aria-label="Teď ne">${icons.x}</button></div>
    <p>Otevře se jako appka, přes celou obrazovku. Nic se nestahuje z obchodu a nezabere to místo.</p>
    <div class="acts"><button class="btn primary" data-act="install" type="button">${installEvt ? 'Přidat na plochu' : 'Ukázat jak'}</button></div>
  </section>`;
}
function openInstallSheet() {
  const ios = isIOS();
  const steps = ios
    ? ['Klepni na <b>Sdílet</b> (čtvereček se šipkou nahoru) – v Safari dole, v Chromu nahoře.', 'Sjeď níž a vyber <b>Přidat na plochu</b>.', 'Potvrď <b>Přidat</b>. WhoDrives je na ploše vedle ostatních appek.']
    : ['Klepni na menu prohlížeče <b>⋮</b> vpravo nahoře.', 'Vyber <b>Přidat na plochu</b> nebo <b>Instalovat aplikaci</b>.', 'Potvrď. WhoDrives je na ploše vedle ostatních appek.'];
  openSheetShell(`${sheetHead('Přidat na plochu')}
    <ol class="qr-steps big">${steps.map((s, i) => `<li><span aria-hidden="true">${i + 1}</span>${s}</li>`).join('')}</ol>
    <div class="sheet-acts"><button class="btn primary" data-act="install-done" type="button">Hotovo 👍</button></div>`, 'install');
}

/* ---------- Notifications on the phone (Web Push) ----------
   Each phone that switches them on gets a random id per group (sid). The server keeps where to deliver
   (the browser's push address), the group keeps which member has which sid (inside the encrypted member card).
   The text is encrypted with the group key; only the receiving phone's service worker can read it.
   The VAPID key comes from the server (push-send makes it on first use). iPhone: only from the home screen app. */
const PUSH_LS = 'whodrives-plus.push', PUSH_SKIP = 'whodrives-plus.pushSkip', VAPID_LS = 'whodrives-plus.vapid';
const pushApi = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const pushPossible = (g = grp()) => SYNC_ON && pushApi() && !!g?.secret && !!g.enc && !g.demo && /^https:$/.test(location.protocol);
const pushNeedsHome = () => isIOS() && !isStandalone();
const pushPerm = () => ('Notification' in window ? Notification.permission : 'denied');
const pushOn = (g = grp()) => !!g && pushPerm() === 'granted' && !!readMap(PUSH_LS)[g.id];
function idb() {
  return new Promise((ok, no) => {
    const r = indexedDB.open('whodrives-plus-push', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('subs');
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
}
async function idbSet(k, v) {
  const db = await idb();
  await new Promise((ok, no) => { const tx = db.transaction('subs', 'readwrite'); v === undefined ? tx.objectStore('subs').delete(k) : tx.objectStore('subs').put(v, k); tx.oncomplete = ok; tx.onerror = () => no(tx.error); });
  db.close();
}
async function vapidKey() {
  try { const v = localStorage.getItem(VAPID_LS); if (v) return v; } catch (e) {}
  const { key } = await billing('push-send', { op: 'key' });
  try { localStorage.setItem(VAPID_LS, key); } catch (e) {}
  return key;
}
/** Switch notifications on for a group on this phone. With `ask`, asks for the permission (needs a tap). */
async function pushSubscribe(g = grp(), { ask = false } = {}) {
  if (!pushPossible(g) || pushNeedsHome()) return false;
  if (ask && pushPerm() === 'default') await Notification.requestPermission();
  if (pushPerm() !== 'granted') return false;
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64u(await vapidKey()) });
  const j = sub.toJSON(), map = readMap(PUSH_LS), sid = map[g.id] || rid(12), keys = await groupKeys(g);
  await rpc('wd_sub_set', { p_secret: keys.auth, p_sid: sid, p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
  await idbSet(sid, { key: keys.key });
  map[g.id] = sid; writeMap(PUSH_LS, map);
  pushClaim(g, sid);
  return true;
}
/** My sid belongs to my member card only (after "this is me" changed, it moves). */
function pushClaim(g, sid) {
  const me = meId(g);
  for (const [k, v] of Object.entries(g.docs)) {
    if (!k.startsWith('m:') || v.del || !v.d) continue;
    const has = (v.d.push || []).includes(sid), mine = k === 'm:' + me;
    if (mine && !has) put(k, { ...v.d, push: [...(v.d.push || []), sid].slice(-4) }, g);
    if (!mine && has) put(k, { ...v.d, push: v.d.push.filter(x => x !== sid) }, g);
  }
}
async function pushUnsubscribe(g = grp()) {
  const map = readMap(PUSH_LS), sid = map[g.id];
  if (!sid) return;
  delete map[g.id]; writeMap(PUSH_LS, map);
  const me = meId(g), m = me && g.docs['m:' + me]?.d;
  if (m?.push?.includes(sid)) put('m:' + me, { ...m, push: m.push.filter(x => x !== sid) }, g);
  try { await rpc('wd_sub_del', { p_secret: (await groupKeys(g)).auth, p_sid: sid }); await idbSet(sid); } catch (e) {}
}
/** Send a notification to members' phones (never to myself). n = { t: title, b: body, tag, urgent } */
async function notify(ids, n) {
  const g = grp();
  if (!SYNC_ON || !g?.secret || !g.enc || g.demo) return;
  const me = meId(), sids = [...new Set(ids.filter(id => id !== me).flatMap(id => M(id).push || []))].slice(0, 20);
  if (!sids.length) return;
  try {
    const keys = await groupKeys(g), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode('push') }, keys.key,
      te.encode(JSON.stringify({ t: n.t, b: n.b, g: settings().title, tag: n.tag || 'wd' }))));
    const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
    await billing('push-send', { token: keys.auth, to: sids, data: { e: b64u(out) }, urgent: !!n.urgent });
  } catch (e) { console.warn('notify', e); }
}
let pushTried = new Set();
function pushAuto() { // notifications already allowed on this phone: also for a group joined later, once "who am I" is known
  const g = grp();
  if (!g || pushPerm() !== 'granted' || !pushPossible(g) || !meId(g) || pushTried.has(g.id)) return;
  const sid = readMap(PUSH_LS)[g.id];
  const m = g.docs['m:' + meId(g)]?.d;
  if (sid && m?.push?.includes(sid)) return;
  pushTried.add(g.id);
  pushSubscribe(g).catch(e => console.warn('push', e));
}
function pushRowHtml() {
  const g = grp();
  if (!SYNC_ON || !g?.secret || g.demo || !pushApi()) return '';
  const on = pushOn(g), denied = pushPerm() === 'denied';
  const sub = pushNeedsHome() ? 'Na iPhonu jen z appky na ploše – nejdřív ji tam přidej'
    : !g.enc ? 'Jen v šifrovaných skupinách'
    : denied ? 'Zakázané v prohlížeči – povol je v nastavení webu'
    : on ? 'Dozvíš se, když řidič vyráží nebo na tebe čeká' : 'Klepni a zapni – „David je tu!“ přijde i se zavřenou appkou';
  return `<button class="row row-btn" data-act="push-toggle" type="button" ${denied || pushNeedsHome() || !g.enc ? 'disabled' : ''}>
      <span class="main"><b>🔔 Upozornění na mobil</b><small>${sub}</small></span>
      <span class="val">${on ? '<span class="tag ok">zapnutá</span>' : denied ? '<span class="tag nocar">zakázaná</span>' : ''}</span></button>`;
}
function pushCardHtml() {
  const g = grp();
  if (!pushPossible(g) || pushNeedsHome() || !meId() || pushPerm() !== 'default' || readMap(PUSH_SKIP)[g.id]) return '';
  return `<section class="card me-card">
    <div class="me-head"><h4>🔔 Zapni si upozornění</h4><button class="close-x" data-act="push-skip" type="button" aria-label="Teď ne">${icons.x}</button></div>
    <p>Pípne ti, když řidič vyráží a v kolik u tebe bude, a hlavně když už na tebe čeká před domem. I se zavřenou appkou.</p>
    <div class="acts"><button class="btn primary" data-act="push-toggle" type="button">🔔 Zapnout</button></div>
  </section>`;
}

/* ---------- Reactions on rides ---------- */
function reactBarHtml(r) {
  const me = meId(), re = r.re || {};
  if (!me || r.riders.length < 2) return '';
  const counts = REACTS.map(e => [e, Object.values(re).filter(x => x === e).length]);
  const who = Object.entries(re).map(([id, e]) => `${e} ${M(id).name}`).join(', ');
  return `<div class="rx" ${who ? `title="${esc(who)}"` : ''}>${counts.map(([e, c]) => `<button class="rx-b${re[me] === e ? ' on' : ''}" data-act="react" data-k="${esc(r.k)}" data-e="${e}" type="button" aria-pressed="${re[me] === e}" aria-label="${e}${c ? ` ${c}` : ''}">${e}${c ? `<small>${c}</small>` : ''}</button>`).join('')}
    ${who ? `<span class="rx-who">${esc(who)}</span>` : ''}</div>`;
}

/* ---------- Badges & streak (worked out from the rides, nothing stored but what you've seen) ---------- */
const BADGE_SEEN = 'whodrives-plus.badges';
function myCounts(id = meId()) {
  const rs = rides().filter(r => r.riders.length >= 2);
  const c = { drove: 0, droveN: 0, rodeN: 0, night: 0, sober: 0, fair: 0 };
  rs.forEach(r => {
    if (r.driver === id) { c.drove += r.km; c.droveN++; if (r.night) c.night++; if (r.sober) c.sober++; }
    else if (r.riders.includes(id)) c.rodeN++;
  });
  c.react = rs.filter(r => r.driver === id).reduce((a, r) => a + Object.keys(r.re || {}).length, 0);
  return c;
}
const BADGES = [
  { id: 'first', icon: '🚗', name: 'První jízda za volantem', k: 'droveN', need: 1 },
  { id: 'km100', icon: '💯', name: '100 km za volantem', k: 'drove', need: 100 },
  { id: 'km500', icon: '🛣️', name: '500 km za volantem', k: 'drove', need: 500 },
  { id: 'km1000', icon: '🏆', name: '1000 km za volantem', k: 'drove', need: 1000 },
  { id: 'taxi10', icon: '🚕', name: 'Taxikář – 10 jízd za volantem', k: 'droveN', need: 10 },
  { id: 'night3', icon: '🌙', name: 'Noční jezdec – 3 noční jízdy', k: 'night', need: 3 },
  { id: 'sober3', icon: '🥤', name: 'Střízlivý anděl – 3× nepil(a)', k: 'sober', need: 3 },
  { id: 'ride10', icon: '🎒', name: 'Věrný spolujezdec – 10 jízd', k: 'rodeN', need: 10 },
  { id: 'clap10', icon: '👏', name: 'Oblíbený řidič – 10 reakcí', k: 'react', need: 10 },
];
/** Weeks in a row (up to this one or last one) with at least one shared ride. */
function weekStreak() {
  const wk = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
  const weeks = new Set(rides().filter(r => r.riders.length >= 2).map(r => wk(r.ts)));
  let w = wk(Date.now()), n = 0;
  if (!weeks.has(w)) w -= 7 * 864e5; // this week isn't over yet
  while (weeks.has(w)) { n++; w = wk(w - 3 * 864e5); }
  return n;
}
const earned = (c = myCounts()) => BADGES.filter(b => c[b.k] >= b.need).map(b => b.id);
function badgeCheck() {
  const g = grp(), me = meId();
  if (!g || g.joining || !me || g.demo) return;
  const seen = readMap(BADGE_SEEN), key = g.id + ':' + me, have = earned();
  if (!seen[key]) { seen[key] = have; return writeMap(BADGE_SEEN, seen); } // first look: no flood of old badges
  const fresh = have.filter(id => !seen[key].includes(id));
  if (!fresh.length) return;
  seen[key] = have; writeMap(BADGE_SEEN, seen);
  const b = BADGES.find(x => x.id === fresh[fresh.length - 1]);
  setTimeout(() => { emojiBurst([b.icon, '✨', '🏅'], 14); sfx.ching(); toast(`🏅 Nový odznak: ${b.icon} ${b.name}!`, { label: 'Ukázat', run: openBadges }); }, 900);
}
const badgesRowHtml = () => meId() ? `<button class="row row-btn" data-act="badges" type="button">
  <span class="main"><b>🏅 Moje odznaky</b><small>${earned().length} z ${BADGES.length}${weekStreak() > 1 ? ` · 🔥 parta jezdí ${weekStreak()} týdny v řadě` : ''}</small></span>${icons.chev}</button>` : '';
function openBadges() {
  const c = myCounts(), have = new Set(earned(c)), st = weekStreak();
  openSheetShell(`${sheetHead('🏅 Moje odznaky')}
    <div class="streak${st ? '' : ' off'}"><span aria-hidden="true">🔥</span><div><b>${st} ${plural(st, 'týden', 'týdny', 'týdnů')} v řadě</b><small>${st ? 'Parta jezdí spolu každý týden. Nepřerušte to!' : 'Jeďte spolu tenhle týden a série začne.'}</small></div></div>
    <div class="badges">${BADGES.map(b => {
      const on = have.has(b.id), pct = Math.min(100, Math.round(c[b.k] / b.need * 100));
      return `<div class="badge-i${on ? ' on' : ''}"><span class="bi" aria-hidden="true">${b.icon}</span><b>${esc(b.name)}</b>
        ${on ? '<small>získáno ✓</small>' : `<span class="bp"><i style="width:${pct}%"></i></span><small>${Math.round(c[b.k])} / ${b.need}</small>`}</div>`;
    }).join('')}</div>`, 'badges');
}

/* ---------- "Jedeš dnes?" – on days with a saved trip or a planned one ---------- */
function goingCardHtml() {
  const me = meId(), g = grp();
  if (!me) return '';
  const today = new Date().getDay(), day = ymd();
  const route = presets().find(p => p.route && p.route.day === today && (p.route.driver === me || p.route.stops.includes(me)));
  const planned = activeTrips().find(t => t.planned && ymd(new Date(t.dep)) === day && t.riders.includes(me));
  if (!route && !planned) return '';
  const doc = id => g.docs[`off:${day}:${id}`];
  const answered = id => !!doc(id) && !doc(id).del;
  const no = id => answered(id) && doc(id).d?.on;
  const people = (planned ? planned.riders : [route.route.driver, ...route.route.stops]).filter(id => members().some(m => m.id === id));
  const yes = people.filter(id => answered(id) && !no(id)), nope = people.filter(no), wait = people.filter(id => !answered(id));
  const what = planned ? `${planned.label} ${hm(planned.dep)}` : `${route.label}${route.route.time ? ' ' + route.route.time : ''}`;
  const list = `<div class="going-list">${yes.map(id => `<span class="gl yes">${av(M(id))}${esc(M(id).name)}</span>`).join('')}${nope.map(id => `<span class="gl no">${av(M(id))}${esc(M(id).name)}</span>`).join('')}${wait.map(id => `<span class="gl">${av(M(id))}${esc(M(id).name)} ?</span>`).join('')}</div>`;
  if (answered(me)) return `<section class="card going-card done"><div class="me-head"><h4>${no(me) ? '❌ Dnes nejedeš' : '✅ Jedeš'} · ${esc(what)}</h4>
    <button class="link-btn" data-act="going" data-v="${no(me) ? 1 : 0}" type="button">Změnit</button></div>${list}</section>`;
  return `<section class="card going-card"><h4>🙋 Jedeš dnes? · ${esc(what)}</h4>
    <p>Řidič hned uvidí, koho nabírat.</p>
    <div class="acts"><button class="btn primary" data-act="going" data-v="1" type="button">✅ Jedu</button><button class="btn soft" data-act="going" data-v="0" type="button">❌ Dnes ne</button></div>
    ${list}</section>`;
}

/* ---------- Countdown for whoever waits for a pickup ---------- */
function etaText(at, live) {
  const m = Math.round((at - Date.now()) / 60e3);
  if (m <= 0) return '🚗 <b>Každou chvíli u tebe</b>';
  return `⏱ <b>Za ${m} min u tebe</b> <small>${hm(at)}${live ? ' · podle polohy' : ' · podle plánu'}</small>`;
}
setInterval(() => {
  document.querySelectorAll('.tb-eta[data-eta]').forEach(el => { el.innerHTML = etaText(+el.dataset.eta, el.dataset.live === '1'); });
}, 15000);

function afterRender() { badgeCheck(); pushAuto(); }

/* ---------- Actions (merged into app.js actions) ---------- */
const funActions = {
  'push-toggle': t => withBusy(t, async () => {
    const g = grp();
    try {
      if (pushOn(g)) { await pushUnsubscribe(g); render(); return toast('🔕 Upozornění z téhle skupiny vypnutá.'); }
      const ok = await pushSubscribe(g, { ask: true });
      render();
      if (ok) { sfx.pop(); toast('🔔 Hotovo – upozornění chodí i se zavřenou appkou.'); }
      else toast(pushPerm() === 'denied' ? 'Upozornění jsou v prohlížeči zakázaná – povol je v nastavení webu.' : 'Upozornění se nepodařilo zapnout.');
    } catch (e) { console.warn(e); toast(navigator.onLine ? 'Upozornění se teď nepodařilo zapnout. Zkus to za chvíli.' : 'Jsi offline – zkus to po připojení.'); }
  }),
  'push-skip': () => { const m = readMap(PUSH_SKIP); m[grp().id] = 1; writeMap(PUSH_SKIP, m); render(); },
  'react': t => {
    const doc = grp().docs[t.dataset.k]?.d, me = meId(), e = t.dataset.e;
    if (!doc || !me) return;
    const re = { ...(doc.re || {}) }, adding = re[me] !== e;
    if (adding) re[me] = e; else delete re[me];
    put(t.dataset.k, { ...doc, re });
    render();
    if (adding) {
      sfx.pop(); buzz(15);
      const r = t.getBoundingClientRect(), a = $('#app').getBoundingClientRect(), s = document.createElement('span');
      s.className = 'fx-emoji'; s.textContent = e; s.style.left = `${r.left - a.left}px`; s.style.bottom = `${a.bottom - r.top}px`;
      s.style.setProperty('--dx', '0px'); s.style.setProperty('--r', '0deg'); s.style.setProperty('--s', '1');
      s.addEventListener('animationend', () => s.remove()); fxLayer().appendChild(s);
      if (doc.driver !== me) notify([doc.driver], { t: `${e} ${M(me).name} reaguje na tvoji jízdu`, b: `${doc.label} · ${doc.km} km`, tag: 'react-' + t.dataset.k });
    }
  },
  'badges': () => openBadges(),
  'going': t => {
    const me = meId(), on = t.dataset.v === '0'; // on = "can't come today"
    put(`off:${ymd()}:${me}`, { on });
    render();
    if (!on) { sfx.pop(); toast('✅ Super, počítá se s tebou.'); }
    else {
      toast('Dobře, dnes bez tebe. Řidič to uvidí.');
      const today = new Date().getDay(), planned = activeTrips().find(x => x.planned && ymd(new Date(x.dep)) === ymd() && x.riders.includes(me));
      const route = presets().find(p => p.route && p.route.day === today && p.route.stops.includes(me));
      const driver = planned?.driver || route?.route.driver;
      if (driver && driver !== me) notify([driver], { t: `❌ ${M(me).name} dnes nejede`, b: `${planned?.label || route.label} – nemusíš pro něj/ni zajíždět`, tag: 'going-' + me });
    }
  },
  'here-ok': () => { closeFunOverlay(); toast('👍 Tak hurá ven!'); },
  'month': t => { const n = new Date(); openMonth(t.dataset.y ? +t.dataset.y : n.getFullYear(), t.dataset.m ? +t.dataset.m : n.getMonth()); },
  'month-nav': t => {
    if (!mon) return;
    const d = new Date(mon.y, mon.m + +t.dataset.d, 1);
    mon = { y: d.getFullYear(), m: d.getMonth(), fresh: false };
    $('#sheet').innerHTML = monthHtml();
    countUp($('#sheet'));
    document.querySelector(`#sheet [data-d="${t.dataset.d}"]:not([disabled])`)?.focus({ preventScroll: true });
  },
  'month-share': () => monthShare(),
  'wrapped': t => openWrapped(t.dataset.kind || 'group'),
  'wr-next': () => { if (!wr) return; if (wr.i >= wr.slides.length - 1) return closeFunOverlay(); wrGo(wr.i + 1); },
  'wr-prev': () => wr && wrGo(wr.i - 1),
  'wr-close': () => closeFunOverlay(),
  'wr-share': () => wrShare(),
  'wr-me': () => openWrapped('me'),
  'wr-group': () => openWrapped('group'),
  'invite-qr': () => openInviteQr(),
  'invite-qr-save': async () => {
    if (!inviteQrSvg) return;
    try {
      const blob = await qrPng(inviteQrSvg, [settings().title.slice(0, 28), 'Naskenuj a přidej se • WhoDrives']);
      const file = new File([blob], 'whodrives-pozvanka.png', { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Pozvánka do WhoDrives' }); return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast('QR kód uložen jako obrázek.');
    } catch (e) { if (e.name !== 'AbortError') toast('Obrázek se nepodařilo uložit.'); }
  },
  'install': async () => {
    if (!installEvt) return openInstallSheet();
    const e = installEvt; installEvt = null;
    try { await e.prompt(); const r = await e.userChoice; if (r?.outcome === 'accepted') { try { localStorage.setItem(INSTALL_KEY, '1'); } catch (x) {} toast('📲 Hotovo – WhoDrives je na ploše.'); } } catch (x) {}
    render();
  },
  'install-skip': () => { try { localStorage.setItem(INSTALL_KEY, '1'); } catch (e) {} render(); },
  'install-done': () => { try { localStorage.setItem(INSTALL_KEY, '1'); } catch (e) {} closeSheet(); render(); },
  'sound-toggle': () => {
    const on = !soundOn();
    try { localStorage.setItem(SOUND_KEY, on ? '1' : '0'); } catch (e) {}
    render();
    if (on) sfx.ching();
    toast(on ? '🔊 Zvuky a efekty zapnuté' : '🔇 Zvuky vypnuté');
  }
};
