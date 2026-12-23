/* Reads a filled data sheet (.xlsx or .csv), checks it, and turns it into a place the simulation can run.
   Nothing is sent anywhere: the file is opened inside the page. Problems stop the run (errors) or are listed (notes). */
(function () {
  'use strict';
  const IST = 19800, R = Math.PI / 180, SUN = 1367, MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), stop = m => { throw new Error(m); };
  const num = v => { if (typeof v === 'number') return v; const m = String(v == null ? '' : v).replace(/−/g, '-').replace(/,(?=\d{2,3}\b)/g, '').match(/-?\d+(\.\d+)?/); return m ? +m[0] : NaN; };
  const has = v => v !== '' && v != null, words = v => String(v == null ? '' : v).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  // ---------------------------------------------------------------- .xlsx = a zip of XML files
  async function unzip(buf) {
    const d = new DataView(buf), u = new Uint8Array(buf); let e = u.length - 22; while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) stop('This file is not a readable Excel file. Save it as .xlsx and try again.');
    const out = {}; let p = d.getUint32(e + 16, true);
    for (let n = d.getUint16(e + 10, true); n--;) { const how = d.getUint16(p + 10, true), size = d.getUint32(p + 20, true), nl = d.getUint16(p + 28, true), at = d.getUint32(p + 42, true), name = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl)); out[name] = { how, size, at }; p += 46 + nl + d.getUint16(p + 30, true) + d.getUint16(p + 32, true); }
    return async name => { const f = out[name]; if (!f) return null; const s = f.at + 30 + d.getUint16(f.at + 26, true) + d.getUint16(f.at + 28, true), raw = u.subarray(s, s + f.size); if (!f.how) return new TextDecoder().decode(raw);
      return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text(); };
  }
  const xml = t => new DOMParser().parseFromString(t, 'application/xml'), tags = (n, t) => [...n.getElementsByTagNameNS('*', t)];
  async function xlsx(buf) {
    if (!window.DecompressionStream) stop('This browser is too old to open Excel files. Save the sheet as CSV, or use a newer Chrome or Edge.');
    const get = await unzip(buf), wb = await get('xl/workbook.xml'); if (!wb) stop('This file is not an Excel workbook.');
    const rel = {}; tags(xml(await get('xl/_rels/workbook.xml.rels')), 'Relationship').forEach(r => { rel[r.getAttribute('Id')] = r.getAttribute('Target').replace(/^\/?(xl\/)?/, 'xl/'); });
    const st = await get('xl/sharedStrings.xml'), S = st ? tags(xml(st), 'si').map(s => tags(s, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('')) : [], out = [];
    for (const s of tags(xml(wb), 'sheet')) {
      const id = s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || s.getAttribute('r:id'), t = await get(rel[id]); if (!t) continue; const rows = [];
      for (const c of tags(xml(t), 'c')) { const m = /^([A-Z]+)(\d+)$/.exec(c.getAttribute('r') || ''); if (!m) continue; const x = [...m[1]].reduce((a, q) => a * 26 + q.charCodeAt(0) - 64, 0) - 1, y = m[2] - 1, k = c.getAttribute('t'), v = tags(c, 'v')[0], q = v ? v.textContent : '';
        const val = k === 's' ? S[+q] : k === 'inlineStr' ? tags(c, 't').map(z => z.textContent).join('') : k === 'str' || k === 'd' ? q : k === 'e' ? '' : q === '' ? '' : +q; if (has(val)) (rows[y] || (rows[y] = []))[x] = typeof val === 'string' ? val.trim() : val; }
      out.push({ name: s.getAttribute('name'), rows: Array.from(rows, r => r || []) });
    }
    return out;
  }
  function csv(text) { const rows = [], sep = (text.split('\n', 5).join('').match(/;/g) || []).length > 4 ? ';' : /\t/.test(text.slice(0, 500)) ? '\t' : ','; for (const l of text.replace(/^\uFEFF/, '').split(/\r?\n/)) { const r = []; let c = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === sep && !q) { r.push(c.trim()); c = ''; } else c += ch; } r.push(c.trim()); rows.push(r); } return [{ name: 'hourly', rows }]; }

  // ---------------------------------------------------------------- sunlight
  const horizon = (lat, dec) => Math.acos(clamp(-Math.tan(lat * R) * Math.tan(dec), -1, 1));
  // sunlight above the air on flat ground over one day, Wh/m2
  const topDay = (lat, ts) => { const s = SunPos.at(ts, lat, 0), w = horizon(lat, s.dec), E0 = 1 + .033 * Math.cos(2 * Math.PI * ((ts / 86400 - 10957.5) % 365.25) / 365.25); return 24 / Math.PI * SUN * E0 * (Math.cos(lat * R) * Math.cos(s.dec) * Math.sin(w) + w * Math.sin(lat * R) * Math.sin(s.dec)); };
  // direction of a tilted panel: az 0 = south, -90 = east, 90 = west, 180 = north
  const facing = (s, tilt, az) => Math.max(0, s.up * Math.cos(tilt * R) + (-s.north * Math.cos(az * R) - s.east * Math.sin(az * R)) * Math.sin(tilt * R));
  const sky = (g, d, Rb, tilt) => Math.max(0, g - d) * Rb + d * (1 + Math.cos(tilt * R)) / 2 + g * .2 * (1 - Math.cos(tilt * R)) / 2;
  // hourly sunlight on flat ground -> on the panels (isotropic sky). Without a diffuse reading it is estimated (Erbs, 1982)
  function toPanels(rows, p, shift) { for (const r of rows) { let cz = 0, ci = 0; for (let k = 0; k < 12; k++) { const s = SunPos.at(r.ts - shift - 3600 + (k + .5) * 300, p.lat, p.lon); if (s.up > 0) { cz += s.up / 12; ci += facing(s, p.tilt, p.az) / 12; } }
      if (r.dhi == null) { const kt = cz > .01 ? clamp(r.ghi / (SUN * cz), 0, 1) : 0, f = kt <= .22 ? 1 - .09 * kt : kt <= .8 ? .9511 - .1604 * kt + 4.388 * kt ** 2 - 16.638 * kt ** 3 + 12.336 * kt ** 4 : .165; r.dhi = r.ghi * f; }
      r.dhi = Math.min(r.dhi, r.ghi); r.gti = sky(r.ghi, r.dhi, cz > .01 ? Math.min(ci / cz, 5) : 0, p.tilt); } }
  // monthly averages -> a typical day for each month, every hour (Collares-Pereira and Rabl; Liu and Jordan; Erbs)
  function fromMonths(M, p, shift) {
    const rows = [], Y = 2026;
    for (let m = 0; m < 12; m++) for (let d = 1; d <= DAYS[m]; d++) {
      const mid = Date.UTC(Y, m, d) / 1000 - IST, s0 = SunPos.at(mid - shift + 43200, p.lat, p.lon), w = horizon(p.lat, s0.dec), H = M.sun[m] * 1000, K = H / topDay(p.lat, mid + 43200), k = clamp(K, .3, .8);
      const Hd = H * (w <= 81.4 * R ? 1.391 - 3.56 * k + 4.189 * k * k - 2.137 * k ** 3 : 1.311 - 3.022 * k + 3.427 * k * k - 1.821 * k ** 3), a = .409 + .5016 * Math.sin(w - 60 * R), b = .6609 - .4767 * Math.sin(w - 60 * R), P = [];
      for (let q = 0; q < 144; q++) { const s = SunPos.at(mid - shift + (q + .5) * 600, p.lat, p.lon), e = Math.max(0, Math.cos(s.H) - Math.cos(w)) * (s.up > 0 ? 1 : 0); P.push({ g: (a + b * Math.cos(s.H)) * e, d: e, Rb: s.up > .02 ? Math.min(5, facing(s, p.tilt, p.az) / s.up) : 0 }); }
      const G = P.reduce((x, q) => x + q.g, 0) || 1, D = P.reduce((x, q) => x + q.d, 0) || 1, lo = M.lo[m], hi = M.hi[m];
      for (let h = 0; h < 24; h++) { let g = 0, df = 0, t = 0; for (let j = h * 6; j < h * 6 + 6; j++) { const q = P[j], gg = q.g / G * H * 6, dd = Math.min(gg, q.d / D * Hd * 6); g += gg / 6; df += dd / 6; t += sky(gg, dd, q.Rb, p.tilt) / 6; }
        rows.push({ ts: mid + 3600 * (h + 1), ghi: g, dhi: df, gti: t, temp_c: (lo + hi) / 2 + (hi - lo) / 2 * Math.cos((h + 1 - 15) / 12 * Math.PI), wind_ms: null, cloud: clamp((.75 - K) / .55 * 100, 0, 100) }); }
    }
    return rows;
  }

  // ---------------------------------------------------------------- facts -> a checked place. F: plain values, some may be missing
  const PV = GGEngine.DEFAULTS.pv.module, STD = GGEngine.DEFAULTS.load.profileW;
  function build(F) {
    const E = [], N = [], read = [], p = { fixed: true };
    const need = (k, name, a, b) => { const v = F[k]; if (!has(v)) { E.push(`${name} is missing.`); return NaN; } const n = num(v); if (!isFinite(n)) E.push(`${name} should be a number, but it says “${v}”.`); else if (n < a || n > b) E.push(`${name} is ${n}. It should be between ${a} and ${b}.`); return n; };
    const pick = (k, name, std, a, b, unit, d = 0) => { const v = F[k]; let n = num(v), own = has(v) && isFinite(n); if (has(v) && !own) N.push(`${name}: “${v}” is not a number, so the standard ${std}${unit} is used.`); if (own && (n < a || n > b)) { const c = clamp(n, a, b); N.push(`${name}: this model works from ${a} to ${b}${unit}, so ${n} became ${c}.`); n = c; } n = own ? n : std; read.push([name, +n.toFixed(d) + unit, own]); return n; };
    p.name = String(F.name || '').replace(/\s+/g, ' ').trim().slice(0, 34); if (!p.name) E.push('The name of the place is missing.');
    const side = (v, neg) => { const n = num(v); return typeof v === 'string' && isFinite(n) && neg.test(v) ? -Math.abs(n) : v; }; if (has(F.lat)) F.lat = side(F.lat, /s\s*$/i); if (has(F.lon)) F.lon = side(F.lon, /w\s*$/i);
    p.lat = need('lat', 'Latitude', -66, 66); p.lon = need('lon', 'Longitude', -180, 180);
    const india = p.lat > 6 && p.lat < 37.5 && p.lon > 68 && p.lon < 97.6; p.tz = has(F.tz) && isFinite(num(F.tz)) ? num(F.tz) : india ? 5.5 : Math.round(p.lon / 15); if (Math.abs(p.tz * 15 - p.lon) > 45) N.push(`The clock is ${p.tz} hours from UTC, which is unusual for longitude ${p.lon}. Check both.`);
    if (E.length) return { errors: E };
    read.push(['Place', `${p.name}, ${Math.abs(p.lat).toFixed(2)}° ${p.lat < 0 ? 'S' : 'N'}, ${Math.abs(p.lon).toFixed(2)}° ${p.lon < 0 ? 'W' : 'E'}`, true]);
    const flat = clamp(Math.round(Math.abs(p.lat)), 5, 60); p.tilt = pick('tilt', 'Panel tilt', flat, 0, 90, '°'); const dirs = { south: 0, 'south east': -45, east: -90, 'south west': 45, west: 90, north: 180, 'north east': -135, 'north west': 135 }, dw = words(F.face); p.az = dirs[dw] != null ? dirs[dw] : p.lat < 0 ? 180 : 0; read.push(['Panels face', Object.keys(dirs).find(k => dirs[k] === p.az), dirs[dw] != null]);
    const shift = Math.round(p.tz * 3600) - IST;
    if (F.hours && F.hours.length) hourly(F, p, shift, E, N, read); else if (F.sun && F.sun.some(has)) monthly(F, p, shift, E, N, read); else E.push('There is no sunlight data. Fill in the 12 months, or the hourly tab.');
    if (E.length) return { errors: E, notes: N, read };

    // the solar system and the home, as settings of the app
    const P = JSON.parse(JSON.stringify(App.START)); P.modules = Math.round(pick('panels', 'Solar panels', 3, 2, 6, '')); const W = pick('watt', 'Each panel', PV.Pmp, 50, 800, ' W'); if (W !== PV.Pmp) { P.adv['pv.module.Pmp'] = W; P.adv['pv.module.Imp'] = +(W / PV.Vmp).toFixed(3); P.adv['pv.module.Isc'] = +(PV.Isc * W / PV.Pmp).toFixed(3); }
    P.Ah = Math.round(pick('battery', 'Battery', 2.56, 1.28, 10.24, ' kWh', 2) / 51.2 * 1000); const inv = pick('inverter', 'Inverter', 1000, 200, 5000, ' VA'); if (inv !== 1000) P.adv['inverter.Prated'] = inv; P.dust = Math.round(pick('dust', 'Dust on the panels', 2, 0, 30, '%')); const rate = pick('price', 'Price of a unit', 6, 0, 30, ' rupees', 2); if (rate !== 6) P.adv['econ.tariff'] = rate;
    if (/^n/.test(words(F.grid))) P.grid = 'off'; const c0 = num(F.cutFrom), c1 = num(F.cutTo); if (P.grid !== 'off' && c0 >= 0 && c0 < 24 && c1 >= 0 && c1 <= 24 && c0 !== c1) { P.grid = 'cut'; P.from = Math.floor(c0); P.to = Math.floor(c1) % 24; } read.push(['Grid', P.grid === 'off' ? 'none' : P.grid === 'cut' ? `power cut from ${P.from}:00 to ${P.to}:00` : 'on all day', has(F.grid) || P.grid === 'cut']);
    const A = F.things || [], day = STD.reduce((a, b) => a + b, 0) / 1000;
    if (A.length) { const u = Array(24).fill(0); let bad = 0; for (const a of A) { const w = num(a.w), n = has(a.n) ? num(a.n) : 1, f = num(a.from), t = num(a.to); if (!(w > 0 && w <= 5000 && n > 0 && n <= 100 && f >= 0 && f <= 24 && t >= 0 && t <= 24)) { bad++; N.push(`Appliance “${a.name || 'no name'}” was left out. It needs watts, how many, and hours from 0 to 24.`); continue; } let h = Math.floor(f) % 24, k = Math.round(t > f ? t - f : t - f + 24); while (k-- > 0) { u[h] += w * n; h = (h + 1) % 24; } }
      if (bad === A.length) return { errors: ['None of the appliances could be used. Each one needs watts and the hours it runs.'], notes: N, read }; P.profile = u; read.push(['Home use', `${(u.reduce((a, b) => a + b, 0) / 1000).toFixed(1)} kWh a day, from ${A.length - bad} appliance${A.length - bad > 1 ? 's' : ''}`, true]); if (Math.max(...u) > inv * .95) N.push(`At its busiest hour the home uses ${Math.round(Math.max(...u))} W. The inverter gives up to ${Math.round(inv * .95)} W, so the grid adds the rest.`); }
    else if (has(F.units) && num(F.units) > 0) { const n = clamp(num(F.units), 10, 1500), q = n / 30.4 / day; P.profile = STD.map(v => +(v * q).toFixed(1)); read.push(['Home use', `${(n / 30.4).toFixed(1)} kWh a day, from ${n} units a month`, true]); }
    else read.push(['Home use', day.toFixed(1) + ' kWh a day', false]);
    p.P = P; p.read = read; p.notes = N; p.id = p.name + '|' + p.lat + '|' + p.lon + '|' + p.kind + '|' + Date.now(); return { place: p, notes: N, read };
  }

  function monthly(F, p, shift, E, N, read) {
    const sun = F.sun.map(num), hi = (F.hi || []).map(num), lo = (F.lo || []).map(num), gone = sun.map((v, i) => isFinite(v) ? '' : MON[i]).filter(Boolean); if (sun.length < 12 || gone.length) return E.push(`Sunlight is missing for ${gone.join(', ') || 'some months'}. All 12 months are needed.`);
    if (Math.min(...sun) > 20) { sun.forEach((v, i) => { sun[i] = v / DAYS[i]; }); N.push('The sunlight numbers look like monthly totals, so each was divided by the days in its month.'); }
    sun.forEach((v, i) => { const top = topDay(p.lat, Date.UTC(2026, i, 15, 12) / 1000) / 1000; if (v < 0 || v > top * .85) E.push(`${MON[i]}: ${+v.toFixed(2)} kWh/m² a day is ${v < 0 ? 'below zero' : `more than the ground can get. Above the air it is ${top.toFixed(1)} at this latitude`}. Check the unit.`); else if (v < top * .15) N.push(`${MON[i]}: ${+v.toFixed(2)} kWh/m² a day is very low for this latitude. Check it.`); }); if (E.length > 3) E.splice(2, E.length, `${E.length - 2} more months have the same problem.`); if (E.length) return;
    const okT = hi.length === 12 && lo.length === 12 && hi.every(isFinite) && lo.every(isFinite); if (!okT) { N.push('Some temperatures are missing, so 32 °C by day and 22 °C at night are used for those months.'); for (let i = 0; i < 12; i++) { if (!isFinite(hi[i])) hi[i] = 32; if (!isFinite(lo[i])) lo[i] = 22; } }
    for (let i = 0; i < 12; i++) if (hi[i] < lo[i] || hi[i] > 58 || lo[i] < -45) return E.push(`${MON[i]}: day ${hi[i]} °C and night ${lo[i]} °C do not fit together.`);
    p.kind = 'monthly'; p.first = '2026-01-01'; p.last = '2026-12-31'; p.rows = fromMonths({ sun, hi, lo }, p, shift); p.source = 'typical days worked out from the monthly averages you gave'; const y = sun.reduce((a, v, i) => a + v * DAYS[i], 0) / 365; read.push(['Sunlight', `${y.toFixed(2)} kWh/m² a day, from 12 monthly averages`, true]); p.bars = sun.map((v, i) => [MON[i], v]);
    N.push('Monthly averages hide cloudy days, so the result comes out a little high. For Sulur they give 75% instead of 73%. Hourly data is more exact.');
  }

  function hourly(F, p, shift, E, N, read) {
    let H = F.hours.filter(r => isFinite(r.t) && isFinite(r.g)); const lost = F.hours.length - H.length; if (lost) N.push(`${lost} row${lost > 1 ? 's' : ''} had no readable date, hour or sunlight and ${lost > 1 ? 'were' : 'was'} left out.`); if (H.length < 24) return E.push('The hourly tab needs at least 24 hours in a row.');
    const mx = H.reduce((a, r) => Math.max(a, r.g), 0); if (mx <= 2) return E.push(`The strongest sunlight is ${mx}. That looks like kW/m². The sheet needs W/m², so multiply by 1000.`); if (mx > 1500) return E.push(`The strongest sunlight is ${Math.round(mx)} W/m². The sun never gives that much on the ground. Check the unit.`);
    if (H.some(r => r.g < -20)) return E.push('Some sunlight values are far below zero. Check the sunlight column.');
    const at = new Map(); let twice = 0; for (const r of H) { if (at.has(r.t)) twice++; else at.set(r.t, r); } if (twice) N.push(`${twice} hour${twice > 1 ? 's appear' : ' appears'} twice. The first one was used.`);
    H = [...at.values()].sort((a, b) => a.t - b.t); let best = [], run = [H[0]], filled = 0;
    const end = () => { if (run.length > best.length) best = run; }; for (let i = 1; i < H.length; i++) { const a = H[i - 1], b = H[i], gap = Math.round((b.t - a.t) / 3600); if (gap > 1 && gap <= 4) { for (let k = 1; k < gap; k++) { const f = k / gap, mixv = (x, y) => x == null || y == null ? null : x + (y - x) * f; run.push({ t: a.t + 3600 * k, g: mixv(a.g, b.g), c: mixv(a.c, b.c), d: mixv(a.d, b.d), w: mixv(a.w, b.w) }); filled++; } } else if (gap > 4) { end(); run = []; } run.push(b); } end();
    if (filled) N.push(`${filled} missing hour${filled > 1 ? 's were' : ' was'} filled in from the hours beside ${filled > 1 ? 'them' : 'it'}.`);
    let m0 = Math.ceil((best[0].t - 3600 + IST) / 86400) * 86400 - IST, m1 = Math.floor((best[best.length - 1].t + IST) / 86400) * 86400 - IST; if (m1 - m0 < 86400) return E.push('There is no complete day from midnight to midnight in the hourly tab.');
    if (m1 - m0 > 366 * 86400) { m0 = m1 - 365 * 86400; N.push('Only the last 365 days were used.'); } const all = H.length + filled; best = best.filter(r => r.t > m0 && r.t - 3600 < m1); if (all - best.length > 2 && m1 - m0 < 365 * 86400) N.push(`The longest unbroken stretch of whole days was used. ${all - best.length} other hours were left out.`); p.first = Weather.iso(m0); p.last = Weather.iso(m1 - 86400);
    const noT = best.filter(r => r.c == null || !isFinite(r.c)).length; if (noT === best.length) N.push('There is no temperature column, so 28 °C is used all day.'); else if (noT) N.push(`${noT} hours had no temperature. The value before them was used.`); let last = (best.find(r => r.c != null && isFinite(r.c)) || { c: 28 }).c;
    for (const r of best) { if (r.c == null || !isFinite(r.c)) r.c = last; last = r.c; } if (best.some(r => r.c > 60 || r.c < -50)) return E.push('Some temperatures are above 60 °C or below −50 °C. Check the unit and the column.');
    // the readings must be dark at night, or the clock or the place is wrong
    let night = 0, lit = 0, first = null; for (const r of best) { r.g = Math.max(0, r.g); if (r.g > 20) { lit++; const e = Math.max(...[0, .5, 1].map(f => SunPos.at(r.t - shift - 3600 * f, p.lat, p.lon).elevation)); if (e < -1.5) { night++; if (!first) first = r; } } }
    if (!lit) return E.push('The hourly tab has no sunlight at all.'); if (night) { const d = new Date((first.t - 3600 + IST) * 1000), when = `${d.getUTCDate()} ${MON[d.getUTCMonth()]}, ${String(d.getUTCHours()).padStart(2, '0')}:00`; if (night > lit * .06) return E.push(`${night} hours have sunlight while the sun is down at ${p.name}. The first is ${when}. Check the hour column, the time zone, and the latitude and longitude.`); N.push(`${night} hour${night > 1 ? 's' : ''} had sunlight after dark, first at ${when}. Set to zero.`); for (const r of best) if (r.g > 20 && Math.max(...[0, .5, 1].map(f => SunPos.at(r.t - shift - 3600 * f, p.lat, p.lon).elevation)) < -1.5) r.g = 0; }
    p.kind = 'hourly'; p.source = F.source || 'the hourly readings you gave';
    p.rows = best.map(r => { const s = SunPos.at(r.t - shift - 1800, p.lat, p.lon), k = s.up > .1 ? clamp(r.g / (SUN * s.up), 0, .8) : .6; return { ts: r.t, ghi: r.g, dhi: r.d == null || !isFinite(r.d) ? null : Math.max(0, r.d), temp_c: r.c, wind_ms: r.w == null || !isFinite(r.w) ? null : r.w, cloud: r.cc != null && isFinite(r.cc) ? r.cc : clamp((.72 - k) / .55 * 100, 0, 100) }; });
    if (!p.rows.some(r => r.dhi != null)) N.push('There is no diffuse sunlight column, so it was estimated from total sunlight (Erbs correlation).'); toPanels(p.rows, p, shift);
    const n = p.rows.length / 24, tot = p.rows.reduce((a, r) => a + r.ghi, 0) / 1000; read.push(['Sunlight', `${(tot / n).toFixed(2)} kWh/m² a day, from ${p.rows.length.toLocaleString('en-IN')} hourly readings`, true]);
    const by = new Map(); for (const r of p.rows) { const d = new Date((r.ts - 1800 + IST) * 1000), k = n > 45 ? MON[d.getUTCMonth()] : d.getUTCDate() + ' ' + MON[d.getUTCMonth()], o = by.get(k) || { s: 0, n: 0 }; o.s += r.ghi / 1000; o.n += 1 / 24; by.set(k, o); } p.bars = [...by].map(([k, o]) => [k, o.s / o.n]);
  }

  // ---------------------------------------------------------------- tabs of the sheet -> facts
  const LABEL = [[/^(name of the )?place|^name/, 'name'], [/^latitude/, 'lat'], [/^longitude/, 'lon'], [/^time zone|^clock/, 'tz'], [/^number of (solar )?panels/, 'panels'], [/^(power|watts?) of (each|one) panel/, 'watt'], [/^panel tilt|^tilt/, 'tilt'], [/^panels? face/, 'face'], [/^battery/, 'battery'], [/^inverter/, 'inverter'], [/^dust/, 'dust'], [/^(is there )?(a )?grid/, 'grid'], [/^power cut (starts|from)/, 'cutFrom'], [/^power cut (ends|to)/, 'cutTo'], [/^price/, 'price'], [/^units (on|used|a|per)/, 'units']];
  // a date cell: an Excel day number, 2026-12-22, or 22/12/2026 (day first). An hour cell: 13, 13:00 or an Excel time
  function dateOf(v) { if (typeof v === 'number') return v > 20000 && v < 80000 ? { d: Math.floor(v), f: v % 1 } : null; const s = String(v || ''), a = /(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ]+(\d{1,2}):?(\d{2})?)?/.exec(s), b = !a && /(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4})(?:[T ]+(\d{1,2}):?(\d{2})?)?/.exec(s), q = a ? [+a[1], +a[2], +a[3], a[4], a[5]] : b ? [+b[3], +b[2], +b[1], b[4], b[5]] : null; if (!q || q[1] < 1 || q[1] > 12 || q[2] < 1 || q[2] > 31) return null; return { d: Date.UTC(q[0], q[1] - 1, q[2]) / 864e5 + 25569, f: q[3] == null ? 0 : (+q[3] + (+q[4] || 0) / 60) / 24 }; }
  const hourOf = v => { if (typeof v === 'number') return v > 0 && v < 1 ? v * 24 : v; const m = /(\d{1,2})(?::(\d{2}))?/.exec(String(v || '')); return m ? +m[1] + (+m[2] || 0) / 60 + (/pm/i.test(v) && +m[1] < 12 ? 12 : 0) : NaN; };
  function hoursTab(rows, F) {
    const hi = rows.findIndex(r => r.some(c => /date|time/.test(words(c))) && r.some(c => /sun|radiation|ghi|irradian/.test(words(c)))); if (hi < 0) return; const h = rows[hi].map(words), col = (re, no) => h.findIndex(c => re.test(c) && !(no && no.test(c)));
    const c = { d: col(/^date|^time|timestamp/), h: col(/^hour/), g: col(/shortwave|ghi|sunlight|global|irradian|solar/, /diffuse|tilted/), t: col(/temp/), f: col(/diffuse|dhi/), w: col(/wind/), k: col(/cloud/) }, ends = /^shortwave radiation/.test(h[c.g]); if (c.d < 0 || c.g < 0) return; const out = [], opt = (r, i) => i < 0 || !has(r[i]) ? null : num(r[i]);
    for (const r of rows.slice(hi + 1)) { if (!r || !r.some(has) || /^example/i.test(String(r[0] || ''))) continue; if (!has(r[c.g]) && (c.t < 0 || !has(r[c.t]))) continue; const d = dateOf(r[c.d]), hr = c.h >= 0 ? hourOf(r[c.h]) : d ? d.f * 24 : NaN; out.push({ t: d ? Math.round((d.d - 25569) * 24 + hr) * 3600 - IST + (ends ? 0 : 3600) : NaN, g: num(r[c.g]), c: opt(r, c.t), d: opt(r, c.f), w: opt(r, c.w), cc: opt(r, c.k) }); }
    // Open-Meteo's hours are UTC hours, so where the clock is half an hour off UTC its labels are half an hour early
    if (F.late) for (const o of out) o.t += F.late; if (out.length) F.hours = out;
  }
  function facts(tabs) {
    const F = {};
    for (const { rows } of tabs) {
      // a file straight from open-meteo.com starts with the place
      const om = rows.findIndex(r => words(r[0]) === 'latitude' && words(r[1]) === 'longitude'); if (om >= 0) { const v = rows[om + 1], h = rows[om].map(words); F.lat = v[0]; F.lon = v[1]; F.tz = num(v[h.indexOf('utc offset seconds')]) / 3600; F.late = ((F.tz * 3600) % 3600 + 3600) % 3600; F.source = 'the Open-Meteo file you gave'; }
      const mon = rows.map(r => MON.findIndex(m => String(r[0] || '').slice(0, 3).toLowerCase() === m.toLowerCase())); if (mon.filter(m => m >= 0).length >= 6) { F.sun = Array(12).fill(''); F.hi = Array(12).fill(''); F.lo = Array(12).fill(''); rows.forEach((r, i) => { const m = mon[i]; if (m >= 0) { F.sun[m] = r[1] ?? ''; F.hi[m] = r[2] ?? ''; F.lo[m] = r[3] ?? ''; } }); continue; }
      const ah = rows.findIndex(r => /^appliance/.test(words(r[0])) && r.some(c => /watt/.test(words(c)))); if (ah >= 0) { F.things = rows.slice(ah + 1).filter(r => r && (has(r[1]) || has(r[0]) && !/^total/i.test(String(r[0]))) && !/^example/i.test(String(r[0] || ''))).map(r => ({ name: String(r[0] || ''), w: r[1], n: r[2], from: hourOf(r[3]), to: hourOf(r[4]) })); }
      hoursTab(rows, F);
      if (ah < 0) for (const r of rows) { const k = LABEL.find(l => l[0].test(words(r[0]))); if (k && has(r[1]) && !has(F[k[1]])) F[k[1]] = r[1]; }
    }
    return F;
  }
  async function read(name, buf) { if (/\.xls$/i.test(name)) stop('This is the old .xls format. Open it in Excel and save it as .xlsx.'); const u = new Uint8Array(buf.slice(0, 2)), zip = u[0] === 0x50 && u[1] === 0x4b; if (!zip && !/\.(csv|txt|tsv)$/i.test(name)) stop('Please use the data sheet (.xlsx) or a .csv file.');
    const F = facts(zip ? await xlsx(buf) : csv(new TextDecoder().decode(buf))); if (!has(F.name) && F.source) F.name = name.replace(/\.[^.]+$/, '').replace(/open-meteo[-_.\dNSEWm]*/i, 'Your place').replace(/[_-]+/g, ' '); if (!Object.keys(F).length) stop('Nothing in this file looks like the data sheet. Get the blank sheet, fill it in and drop it here.'); return build(F); }
  window.Sheet = { read, build, facts, csv, xlsx, toPanels, MON };
})();
