/* Finds a town by name, forgiving the spelling, without the internet.
   Listed places (capitals and southern districts, data/places.js) come first and have a stored year of real weather.
   The other Indian towns and the world capitals (data/towns.js) are only loaded when someone searches. */
(function () {
  'use strict';
  const D = window.GG_PLACES, Finder = window.Finder = {}, R = Math.PI / 180;
  const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
  // the same sound written in different ways becomes the same letters: Thirupathi = Tirupati, Belgaavi = Belgavi
  const sound = s => plain(s).replace(/zh/g, 'l').replace(/([bcdgjkpt])h/g, '$1').replace(/sh/g, 's').replace(/ph/g, 'p').replace(/w/g, 'v').replace(/q|ck/g, 'k').replace(/oo/g, 'u').replace(/ee/g, 'i').replace(/y/g, 'i').replace(/x/g, 'ks').replace(/(.)\1+/g, '$1');
  // letters to add, drop, change or swap to turn a into b, or more than max
  function edits(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1; let p2 = null, p = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const c = [i]; let low = i; for (let j = 1; j <= b.length; j++) { let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (p2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1); c.push(v); low = Math.min(low, v); } if (low > max) return max + 1; p2 = p; p = c; }
    return p[b.length];
  }
  const entry = (o, names) => { o.keys = names.filter(Boolean).map(n => ({ p: plain(n), s: sound(n) })).filter(k => k.p); return o; };
  const listed = D.list.map(a => entry({ id: a[0], name: a[1], district: a[2], state: a[3], lat: a[4], lon: a[5] }, [a[1], a[2], ...a[6].split(',')]));
  let towns = null;
  Finder.towns = async function (load) { if (towns) return towns; if (!window.GG_TOWNS) await load('data/towns.js'); return towns = GG_TOWNS.split('\n').map(l => { const a = l.split('|'); return entry({ name: a[0], state: a[1], lat: +a[2], lon: +a[3], abroad: a[5] === '1' }, [a[0], ...a[4].split(',')]); }); };

  // lower is better: 0 same name, 1 same sound, 2 starts with it, 3+ a letter or two different
  function score(o, q, s) {
    let best = 99; const max = s.length < 4 ? 0 : s.length < 8 ? 1 : 2;
    o.keys.forEach((k, i) => { const late = i ? .3 : 0; let v = 99; if (k.p === q) v = 0; else if (k.s === s) v = 1; else if (q.length > 1 && k.p.startsWith(q)) v = 2 + (k.p.length - q.length) * .01; else if (s.length > 2 && k.s.startsWith(s)) v = 2.4; else if (max) { const e = edits(s, k.s, max); if (e <= max) v = 2.5 + e; } best = Math.min(best, v + late); });
    return best;
  }
  Finder.search = function (text, n = 6) {
    const q = plain(text), s = sound(text); if (!q) return []; const out = [];
    for (const o of listed) { const v = score(o, q, s); if (v < 90) out.push([v - .45, out.length, o]); }
    if (towns) for (const o of towns) { const v = score(o, q, s); if (v < 90) out.push([v + (o.abroad ? .2 : 0), out.length, o]); }
    out.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const best = out.length ? out[0][0] : 0;
    // once something fits well, wild guesses are left out
    return out.filter(x => x[0] <= Math.max(best + 1.6, best < 1.5 ? 2.8 : 0)).slice(0, n).map(x => Object.assign({ score: x[0] }, x[2]));
  };
  Finder.states = ['Karnataka', 'Andhra Pradesh', 'Tamil Nadu', 'Telangana', 'Kerala', 'Puducherry'];
  Finder.group = g => listed.filter(o => g ? o.state === g : !Finder.states.includes(o.state)).sort((a, b) => a.name.localeCompare(b.name));
  Finder.km = (a, b, c, d) => { const x = Math.sin((c - a) * R / 2) ** 2 + Math.cos(a * R) * Math.cos(c * R) * Math.sin((d - b) * R / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
  Finder.nearest = (lat, lon) => listed.filter(o => o.id !== 'sulur').map(o => ({ o, km: Finder.km(lat, lon, o.lat, o.lon) })).sort((a, b) => a.km - b.km)[0];

  // a stored year -> hourly rows with sunlight on the panels
  Finder.weather = async function (id, place, load) {
    if (!(window.GG_WX || {})[id]) { const st = listed.find(o => o.id === id).state; await load('data/wx/' + (Finder.states.includes(st) ? st.toLowerCase().replace(/ /g, '-') : 'cities') + '.js'); } const w = GG_WX[id], n = w.n;
    const b = new Uint8Array(await new Response(new Blob([Uint8Array.from(atob(w.z), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), dt = new Int8Array(b.buffer, 4 * n, n), rows = []; let t = w.t;
    for (let i = 0; i < n; i++) { t += dt[i]; rows.push({ ts: w.t0 + 3600 * i, ghi: b[i] | b[n + i] << 8, dhi: b[2 * n + i] | b[3 * n + i] << 8, temp_c: t / 10, wind_ms: b[5 * n + i] / 5, cloud: b[6 * n + i] }); }
    Sheet.toPanels(rows, place, 0); return rows;
  };
  Finder.first = D.first; Finder.last = D.last; Finder.count = listed.length;
})();
