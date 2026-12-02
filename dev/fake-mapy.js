// Dev only (never loaded by the real index.html): offline stand-in for the Mapy.com API,
// so address search and trip planning work in local demos. The real key only works on the app's domain.
// Load it right after maps.js; it replaces the global `mapy()` with approximate answers.
(() => {
  const PLACES = [
    ['Náměstí Míru', 'Praha 2', 50.07548, 14.43754], ['Anděl', 'Praha 5', 50.07106, 14.40363],
    ['Dejvická', 'Praha 6', 50.10027, 14.39303], ['Palmovka', 'Praha 8', 50.10431, 14.47474],
    ['Florenc', 'Praha 8', 50.09051, 14.43853], ['Sportovní hala', 'Strahov, Praha 6', 50.08063, 14.38757],
    ['Stromovka', 'Praha 7', 50.10707, 14.41955], ['Letňany', 'Praha 18', 50.12658, 14.51441],
    ['Chodov', 'Praha 4', 50.03159, 14.49105], ['Zličín', 'Praha 5', 50.05384, 14.29047],
    ['Špindlerův Mlýn', 'Krkonoše', 50.72616, 15.60940], ['Harrachov', 'Krkonoše', 50.77229, 15.42872],
    ['Brno, hlavní nádraží', 'Brno', 49.19060, 16.61282], ['Plzeň, náměstí Republiky', 'Plzeň', 49.74775, 13.37760],
  ].map(([name, location, lat, lon]) => ({ name, location, lat, lon }));
  const norm = s => String(s || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
  const item = p => ({ name: p.name, location: p.location, position: { lat: p.lat, lon: p.lon } });
  const pt = s => { const [lon, lat] = String(s).split(',').map(Number); return { lat, lon }; };
  // road ≈ 1.3 × straight line; ~30 km/h in town, ~80 km/h on longer trips
  const leg = (a, b) => {
    const d = haversine(a, b) * 1.3;
    return { length: Math.round(d), duration: Math.round(d / (d > 20000 ? 22 : 8.3) + (d > 50 ? 45 : 0)) };
  };
  const wait = () => new Promise(r => setTimeout(r, 200 + Math.random() * 200));

  window.mapy = async (path, params = {}) => {
    await wait();
    if (path === '/suggest' || path === '/geocode') {
      const q = norm(params.query);
      const hits = PLACES.filter(p => norm(`${p.name} ${p.location}`).includes(q));
      return { items: hits.slice(0, path === '/geocode' ? 1 : 6).map(item) };
    }
    if (path === '/rgeocode') {
      const here = { lat: +params.lat, lon: +params.lon };
      const near = [...PLACES].sort((a, b) => haversine(here, a) - haversine(here, b))[0];
      return { items: [item(near)] };
    }
    if (path === '/routing/matrix-m') {
      const S = params.starts.split(';').map(pt), E = params.ends.split(';').map(pt);
      return { matrix: S.map(a => E.map(b => leg(a, b))) };
    }
    if (path === '/routing/route') {
      const pts = [pt(params.start), ...(params.waypoints ? params.waypoints.split(';').map(pt) : []), pt(params.end)];
      const parts = pts.slice(1).map((b, i) => leg(pts[i], b));
      return { length: parts.reduce((s, p) => s + p.length, 0), duration: parts.reduce((s, p) => s + p.duration, 0), parts };
    }
    const e = new Error('mapy_404'); e.status = 404; throw e;
  };
})();
