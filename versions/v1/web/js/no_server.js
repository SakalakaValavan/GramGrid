/* Lets this version open by double-clicking index.html, on a computer with nothing installed.
   It is loaded only when the page is opened as a file. It answers the same /api/ requests as
   server.py, inside the page: weather comes from Open-Meteo, and without internet from the
   stored year in data/sulur-year.js (the same Open-Meteo source). Nothing is made up: a day
   that neither of them has gives an error. Through server.py this file is never loaded. */
(function () {
  'use strict';
  const IST = 19800, DAY = 86400, realFetch = window.fetch.bind(window), weather = new Map(), log = [];
  let runs = [], offlineUntil = 0;
  try { runs = JSON.parse(localStorage.getItem('gramgrid-runs')) || []; } catch (e) { /* private window */ }
  const nowUtc = () => new Date().toISOString().slice(0, 19) + '+00:00';
  const day0 = iso => Date.parse(iso + 'T00:00:00+05:30') / 1000;
  const local = ts => new Date((ts + IST) * 1000).toISOString().slice(0, 19) + '+05:30';
  const today = () => local(Date.now() / 1000).slice(0, 10);
  const addDays = (iso, n) => local(day0(iso) + n * DAY).slice(0, 10);
  const site = p => ({ lat: +(+p.get('lat')).toFixed(4), lon: +(+p.get('lon')).toFixed(4), tilt: +p.get('tilt'), az: +p.get('azimuth') });
  const keyOf = s => [s.lat, s.lon, s.tilt, s.az].join();
  const store = s => { const k = keyOf(s); if (!weather.has(k)) weather.set(k, new Map()); return weather.get(k); };

  async function live(s, start, end) {
    const recent = day0(start) >= day0(today()) - 90 * DAY, source = recent ? 'forecast' : 'archive';
    const base = recent ? 'https://api.open-meteo.com/v1/forecast' : 'https://archive-api.open-meteo.com/v1/archive';
    const next = addDays(end, 1), q = new URLSearchParams({
      latitude: s.lat, longitude: s.lon, tilt: s.tilt, azimuth: s.az,
      hourly: 'shortwave_radiation,direct_normal_irradiance,diffuse_radiation,global_tilted_irradiance,temperature_2m,wind_speed_10m,cloud_cover',
      timezone: 'Asia/Kolkata', timeformat: 'unixtime', wind_speed_unit: 'ms', start_date: start, end_date: next <= addDays(today(), 15) ? next : end });
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 12000);
    try {
      const r = await realFetch(base + '?' + q, { signal: stop.signal }), j = await r.json();
      if (!r.ok || j.error) throw new Error('Open-Meteo returned HTTP ' + r.status + ': ' + (j.reason || ''));
      const h = j.hourly, rows = [];
      h.time.forEach((t, i) => {
        if (h.global_tilted_irradiance[i] == null || h.temperature_2m[i] == null) return;
        rows.push({ ts_utc: t, ghi_wm2: h.shortwave_radiation[i], dni_wm2: h.direct_normal_irradiance[i], dhi_wm2: h.diffuse_radiation[i],
          gti_wm2: h.global_tilted_irradiance[i], temp_c: h.temperature_2m[i], wind_ms: h.wind_speed_10m[i], cloud_pct: h.cloud_cover[i] });
      });
      return { rows, source };
    } finally { clearTimeout(timer); }
  }

  function stored(s, start, end) {
    const Y = window.GG_YEAR;
    if (!Y || keyOf(s) !== '11.03,77.13,11,0') throw new Error('this place or panel angle needs the internet');
    // the stored hours are UTC hours; this version labels hours in India time, half an hour earlier
    const rows = [], a = day0(start) + 3600, b = day0(end) + DAY;
    for (let i = 0; i < Y.gti.length; i++) {
      const ts = Y.t0 + 3600 * i - 1800;
      if (ts >= a && ts <= b) rows.push({ ts_utc: ts, ghi_wm2: Y.ghi[i], dni_wm2: null, dhi_wm2: Y.dhi[i], gti_wm2: Y.gti[i], temp_c: Y.t10[i] / 10, wind_ms: Y.w10[i] / 10, cloud_pct: Y.cc[i] });
    }
    if (!rows.length) throw new Error('without internet, only ' + Y.first + ' to ' + Y.last + ' is stored. Pick a day in that range, or connect to the internet');
    return { rows, source: 'stored year' };
  }

  async function fetchWeather(p) {
    const s = site(p), start = p.get('start'), end = p.get('end'), days = (day0(end) - day0(start)) / DAY, at = nowUtc();
    if (days < 0) throw new Error('end date is before start date');
    if (days > 31) throw new Error('please request at most 31 days at a time');
    if (day0(end) > day0(today()) + 15 * DAY) throw new Error('Open-Meteo forecasts reach at most 16 days ahead');
    let got, why = '';
    if (Date.now() > offlineUntil) {
      try { got = await live(s, start, end); if (!got.rows.length) got = null; }
      catch (e) { why = /^Open-Meteo/.test(e.message) ? e.message : 'could not reach Open-Meteo'; offlineUntil = Date.now() + 60000; }
    } else why = 'could not reach Open-Meteo';
    if (!got) {
      try { got = stored(s, start, end); }
      catch (e) { log.unshift({ fetched_at: at, start_date: start, end_date: end, rows: 0, status: why || e.message }); throw new Error((why ? why + ', and ' : '') + e.message); }
    }
    const db = store(s);
    got.rows.forEach(r => db.set(r.ts_utc, Object.assign({ ts_local: local(r.ts_utc), source_api: got.source, fetched_at: at }, r)));
    log.unshift({ fetched_at: at, start_date: start, end_date: end, rows: got.rows.length, status: 'ok' });
    return { rows: got.rows.length, source: got.source, fetched_at: at };
  }

  function readWeather(p) {
    const a = day0(p.get('start')) + 3600, b = day0(p.get('end')) + DAY;
    const rows = Array.from(store(site(p)).values()).filter(r => r.ts_utc >= a && r.ts_utc <= b).sort((x, y) => x.ts_utc - y.ts_utc);
    return { rows, expected_rows: Math.floor((b - a) / 3600) + 1 };
  }

  function coverage() {
    const days = [];
    weather.forEach((db, k) => {
      const [latitude, longitude, tilt, azimuth] = k.split(',').map(Number), by = new Map();
      db.forEach(r => {
        const day = r.ts_local.slice(0, 10), d = by.get(day) || { latitude, longitude, tilt, azimuth, day, hours: 0, fetched_at: '', source_api: r.source_api };
        d.hours++; if (r.fetched_at > d.fetched_at) d.fetched_at = r.fetched_at; by.set(day, d);
      });
      days.push(...by.values());
    });
    return { days: days.sort((x, y) => x.day < y.day ? 1 : -1).slice(0, 400), log: log.slice(0, 20) };
  }

  function saveRun(body) {
    const id = runs.reduce((m, r) => Math.max(m, r.id), 0) + 1;
    runs.unshift({ id, created_at: nowUtc(), start_date: body.start, end_date: body.end, kpi_json: JSON.stringify(body.kpi), balance_json: JSON.stringify(body.balance) });
    runs = runs.slice(0, 30);
    try { localStorage.setItem('gramgrid-runs', JSON.stringify(runs)); } catch (e) { /* private window */ }
    return { id };
  }

  window.fetch = async (url, options) => {
    if (typeof url !== 'string' || !url.startsWith('/api/')) return realFetch(url, options);
    const u = new URL(url, 'http://gramgrid.local'), p = u.searchParams, send = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json' } });
    try {
      switch (u.pathname) {
        case '/api/health': return send({ ok: true, db: 'this browser', time: nowUtc() });
        case '/api/weather/fetch': return send(await fetchWeather(p));
        case '/api/weather': return send(readWeather(p));
        case '/api/weather/coverage': return send(coverage());
        case '/api/runs': return send(options && options.method === 'POST' ? saveRun(JSON.parse(options.body)) : { runs });
        default: return send({ error: 'not found' }, 404);
      }
    } catch (e) { return send({ error: e.message }, 400); }
  };

  // Browsers refuse to start a background thread from a file, so start it from the text in year_worker_text.js.
  const RealWorker = window.Worker;
  window.Worker = function (url, options) {
    return new RealWorker(url === 'js/year.worker.js' ? URL.createObjectURL(new Blob([window.GG_WORKER_TEXT], { type: 'text/javascript' })) : url, options);
  };

  // Say where things really are in this mode: there is no server and no SQLite file.
  const say = t => t.replace('Local server running', 'No server needed').replace(/\b(stored|kept|store it|stored rows?|weather|rows already|saved with timestamps) in SQLite/gi, '$1 in this browser')
    .replace(/(API|already|from|→) (in )?SQLite/g, (m, w, i) => (i ? w + ' in' : w) + ' this browser').replace(/in SQLite/g, 'in this browser');
  const fix = root => {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = root.nodeType === 3 ? root : w.nextNode(); n; n = w.nextNode()) if (/SQLite|Local server running/.test(n.data)) { const s = say(n.data); if (s !== n.data) n.data = s; }
  };
  addEventListener('DOMContentLoaded', () => {
    fix(document.body);
    new MutationObserver(list => list.forEach(m => m.type === 'characterData' ? fix(m.target) : m.addedNodes.forEach(fix))).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
})();
