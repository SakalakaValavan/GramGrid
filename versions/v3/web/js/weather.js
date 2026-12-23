/* Weather in, one place. Order of preference:
   1. the year of real Sulur weather shipped in data/sulur-year.js (works offline),
   2. the local server (server.py), which fetches Open-Meteo and stores every row in SQLite,
   3. Open-Meteo directly from the browser.
   For another place (Weather.use) the first source is the rows that were uploaded, typed in or fetched for it.
   Nothing is ever made up: if a day cannot be found, the caller gets an error to show. */
(function () {
  'use strict';
  const Y = window.GG_YEAR, IST = 19800, HOME = { id: 'sulur', name: 'Sulur', lat: 11.03, lon: 77.13, tilt: 11, az: 0, tz: 5.5, kind: 'stored' }; let SITE = HOME, shift = 0;
  const W = { server: false, checked: null, cache: new Map() };
  const day0 = iso => Date.parse(iso + 'T00:00:00+05:30') / 1000;
  W.day0 = day0; W.iso = ts => new Date((ts + IST) * 1000).toISOString().slice(0, 10); W.add = (iso, n) => W.iso(day0(iso) + n * 86400 + 3600); W.now = () => Date.now() / 1000 + shift; W.today = () => W.iso(W.now());
  HOME.rows = Y.gti.map((g, i) => ({ ts: Y.t0 + 3600 * i, gti: g, ghi: Y.ghi[i], dhi: Y.dhi[i], temp_c: Y.t10[i] / 10, wind_ms: Y.w10[i] / 10, cloud: Y.cc[i] }));
  const cut = (rows, a, b) => rows.filter(r => r.ts >= a - 1800 && r.ts <= b + 5400);
  const covers = (rows, a, b) => rows.length > 1 && rows[0].ts - 3600 <= a && rows[rows.length - 1].ts >= b && rows[rows.length - 1].ts - rows[0].ts === (rows.length - 1) * 3600;

  W.ready = (async () => { if (!/^http/.test(location.protocol) || window.top !== window.self) return false; try { const c = new AbortController(); setTimeout(() => c.abort(), 10000); const r = await fetch('/api/health', { signal: c.signal }); W.server = r.ok && (await r.json()).ok === true; } catch (e) { W.server = false; } return W.server; })();

  async function getJSON(u) { const r = await fetch(u); let j; try { j = await r.json(); } catch (e) { throw new Error('The weather service sent an unreadable answer (HTTP ' + r.status + ').'); } if (!r.ok || j.error) throw new Error(String(j.reason || (j.error !== true && j.error) || 'HTTP ' + r.status)); return j; }
  async function direct(s, e) {
    const old = day0(s) < Date.now() / 1000 - 90 * 86400, off = shift, base = old ? 'https://archive-api.open-meteo.com/v1/archive' : 'https://api.open-meteo.com/v1/forecast';
    // ask in UTC: Open-Meteo's hours are UTC hours, and asking in India time (UTC+5:30) labels them half an hour early
    const q = new URLSearchParams({ latitude: SITE.lat, longitude: SITE.lon, tilt: SITE.tilt, azimuth: SITE.az, hourly: 'shortwave_radiation,diffuse_radiation,global_tilted_irradiance,temperature_2m,wind_speed_10m,cloud_cover', timezone: 'UTC', timeformat: 'unixtime', wind_speed_unit: 'ms', start_date: W.add(s, -1), end_date: W.add(e, 1) });
    let j; try { j = await getJSON(base + '?' + q); } catch (x) { throw new Error(x instanceof TypeError ? 'Could not reach Open-Meteo. Check the internet connection.' : 'Open-Meteo said: ' + x.message); }
    const h = j.hourly; return h.time.map((t, i) => ({ ts: t + off, gti: h.global_tilted_irradiance[i], ghi: h.shortwave_radiation[i], dhi: h.diffuse_radiation[i], temp_c: h.temperature_2m[i], wind_ms: h.wind_speed_10m[i], cloud: h.cloud_cover[i] })).filter(r => r.gti != null && r.temp_c != null);
  }
  async function viaServer(s, e) {
    const p = `lat=${SITE.lat}&lon=${SITE.lon}&tilt=${SITE.tilt}&azimuth=${SITE.az}&start=${s}&end=${e}`; await getJSON('/api/weather/fetch?' + p);
    return (await getJSON('/api/weather?' + p)).rows.map(r => ({ ts: r.ts_utc, gti: r.gti_wm2, ghi: r.ghi_wm2, dhi: r.dhi_wm2, temp_c: r.temp_c, wind_ms: r.wind_ms, cloud: r.cloud_pct }));
  }
  // rows for local days [start, start + days); fresh = ask Open-Meteo even if the day is bundled
  W.get = async function (start, days, fresh) {
    const a = day0(start), end = W.add(start, days - 1), b = a + days * 86400, win = { t0: a, t1: b }, key = start + '+' + days;
    if (!fresh && start >= W.first && end <= W.last) return { rows: cut(W.year, a, b), win, source: SITE.source || 'Open-Meteo archive (ECMWF IFS), stored in the app', kind: 'stored' };
    if (SITE.fixed) throw new Error(`The data for ${SITE.name} covers ${W.first} to ${W.last} only.`);
    if (!fresh && W.cache.has(key)) return W.cache.get(key);
    await W.ready; const rows = cut(W.server && !shift ? await viaServer(start, end) : await direct(start, end), a, b);
    if (!covers(rows, a, b)) throw new Error('Open-Meteo has no complete data for ' + start + (days > 1 ? ' to ' + end : '') + '.');
    const o = { rows, win, source: W.server ? 'Open-Meteo, saved in SQLite just now' : 'Open-Meteo, fetched just now', kind: end >= W.today() ? 'forecast' : 'fresh' }; W.cache.set(key, o); return o;
  };
  // switch the whole app to another place (no argument = back to Sulur). rows cover whole local days, first to last
  W.use = function (p) {
    SITE = p || HOME; shift = Math.round(SITE.tz * 3600) - IST; W.site = SITE; W.id = SITE.id; W.name = SITE.name; W.year = SITE.rows; W.cache.clear();
    W.first = p ? p.first : Y.first; W.last = p ? p.last : Y.last;
    W.days = Math.round((day0(W.last) - day0(W.first)) / 86400) + 1; W.full = W.days >= 330; W.dt = W.days > 31 ? 300 : 60; W.win = { t0: day0(W.first), t1: day0(W.last) + 86400 };
    W.span = W.full ? 'over a year' : W.days === 1 ? 'over the day' : `over the ${W.days} days`;
    const sums = {}; for (const r of W.year) { const d = W.iso(r.ts - 1800); if (d >= W.first && d <= W.last) sums[d] = (sums[d] || 0) + r.gti; } W.daySum = sums;
    const ds = Object.keys(sums).sort((x, y) => sums[y] - sums[x]); W.sunniest = ds[0]; W.cloudiest = ds[ds.length - 1];
    SunPos.place(SITE.lat, SITE.lon, shift);
  };
  W.direct = async (site, s, e) => { const keep = SITE, k = shift; SITE = site; shift = Math.round(site.tz * 3600) - IST; const q = direct(s, e); SITE = keep; shift = k; return q; };
  W.json = getJSON; W.home = HOME; W.use(null);
  window.Weather = W;
})();
