/* "Village" page: the same solar system on six buildings, each on its own or sharing one line.
   Building 1 is the home from the other pages. The rest have assumed hourly use. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s), GG = window.GGEngine, f = (v, d = 0) => (+v).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d }), sum = a => a.reduce((x, y) => x + y, 0);
  const D = GG.DEFAULTS.load.profileW, day = o => { const a = Array(24).fill(15); for (const [x, y, w] of o) for (let i = x; i < y; i++) a[i] = w; return a; };
  const HOMES = [
    { name: 'Your home' }, { name: 'Small home', p: D.map(v => v * .55) }, { name: 'Large family', p: D.map(v => v * 1.45) },
    { name: 'Shop', p: day([[0, 8, 40], [8, 10, 120], [10, 18, 220], [18, 21, 320], [21, 24, 40]]) }, { name: 'Classroom', p: day([[8, 9, 150], [9, 16, 420]]) }, { name: 'Water pump', p: day([[10, 14, 560]]) }];
  const Village = window.Village = { HOMES, mode: 'alone' }; let days = null, year = null, busy = false, key = '', run = 0, labels = false;
  // your design on every roof; only the hourly use differs
  const mine = () => { const q = App.params(App.P); return ((q.load && q.load.profileW) || D).map(v => v * App.P.load); };
  const with_ = (p, dt) => { const o = App.params(App.P); o.load = { profileW: p, scale: 1 }; o.sim = Object.assign({}, o.sim, { dtSec: dt }); return o; };

  async function work(dayOnly) {
    const k = JSON.stringify([Weather.id, App.P, App.start, App.days]); if (k === key && (year || dayOnly || busy)) return; const have = k === key && days; key = k; const my = ++run; if (!have) days = null; year = null; busy = !dayOnly; draw();
    const P = HOMES.map((h, i) => i ? h.p : mine()), mean = P[0].map((_, h) => sum(P.map(p => p[h])) / P.length); Village.P = P;
    try {
      if (!have) { const wx = { rows: App.wx.rows, win: App.wx.win }, R = await Promise.all(P.concat([mean]).map(p => Jobs.run('day', Object.assign({ params: with_(p, 60) }, wx)))); if (my !== run) return;
      days = { each: R.slice(0, 6), all: R[6] }; draw(); again(); } if (dayOnly) return;
      const Y = { rows: Weather.year, win: Weather.win };
      const [all, ...each] = await Promise.all([Jobs.run('share', Object.assign({ params: with_(mean, 600), profiles: P }, Y)), ...P.map(p => Jobs.run('batch', Object.assign({ list: [with_(p, 600)] }, Y)))]); if (my !== run) return;
      const e = each.map(x => x[0]), use = sum(e.map(x => x.loadKWh));
      year = { alone: { pc: sum(e.map(x => x.invOut)) / use * 100, shares: e.map(x => x.solarFraction), grid: sum(e.map(x => x.gridKWh)), curt: sum(e.map(x => x.curtKWh)), uns: sum(e.map(x => x.unservedKWh)) }, share: { pc: all.kpi.solarFraction, shares: all.shares, grid: all.kpi.gridKWh * 6, curt: all.kpi.curtKWh * 6, uns: all.kpi.unservedKWh * 6 } }; Village.year = year; busy = false; draw();
    } catch (x) { if (my === run) { key = ''; busy = false; $('#vTx').textContent = x.message; } }
  }

  function draw() {
    if (App.page !== 'village') return; const m = Village.mode, y = year && year[m], o = year && year.alone;
    $('#vMode').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === m));
    if (!$('#vList').firstChild) $('#vList').innerHTML = HOMES.map(h => `<li><span>${h.name}</span><div><i style="transform:scaleX(0)"></i></div><b></b></li>`).join('');
    count(y ? y.pc : null); $('#vTx').textContent = y ? (m === 'share' ? `of the village’s power comes from the sun ${Weather.span}. Alone, it was ${Math.round(o.pc)}%.` : `of the village’s power comes from the sun ${Weather.span}.`) : `Running all six buildings through ${Weather.days} day${Weather.days > 1 ? 's' : ''}…`;
    [...$('#vList').children].forEach((li, i) => { const v = y ? y.shares[i] : 0; li.querySelector('i').style.transform = `scaleX(${(v / 100).toFixed(4)})`; li.querySelector('b').textContent = y ? Math.round(v) + '%' : ''; });
    const t = App.run ? App.run.params.econ.tariff : 6;
    $('#vFacts').innerHTML = y ? [[f(y.grid) + ' kWh', 'bought from the grid ' + (Weather.full ? 'in a year' : 'in that time')], m === 'share' ? ['₹' + f((o.grid - y.grid) * t), Weather.full ? 'less to pay the grid each year' : 'less to pay the grid'] : [f(y.curt) + ' kWh', 'of sunshine wasted on full batteries']].map(a => `<div><b>${a[0]}</b><span>${a[1]}</span></div>`).join('') : '';
  }
  let shownPc = null, raf = 0; function count(v) { cancelAnimationFrame(raf); const el = $('#vPc'); if (v == null) { el.textContent = '–'; shownPc = null; return; } const a = shownPc == null || App.still ? v : shownPc, t0 = performance.now(); shownPc = v; const go = t => { const e = Math.min(1, Math.max(0, (t - t0) / 900)), q = 1 - Math.pow(1 - e, 3); el.textContent = Math.round(a + (v - a) * q) + '%'; if (e < 1) raf = requestAnimationFrame(go); }; if (a === v) el.textContent = Math.round(v) + '%'; else raf = requestAnimationFrame(go); }

  // what every building gives or takes at this moment (W, at the socket side)
  Village.at = function (i, mode = App.page === 'home' ? 'share' : Village.mode) {
    if (!days) return null; const R = days.each, A = days.all, use = R.map(r => r.load[i]), o = { use, net: [], grid: [], src: [], soc: [] };
    if (mode === 'share') { const q = A.load[i] || 1; R.forEach((r, h) => { o.net[h] = A.inv[i] - use[h] * A.inv[i] / q; const g = use[h] * A.grid[i] / q; o.grid[h] = g; if (g > 2) o.net[h] = -use[h]; o.src[h] = A.uns[i] > 1 ? 'uns' : g > 2 ? 'grid' : A.batP[i] < -5 ? 'bat' : 'solar'; }); }
    else R.forEach((r, h) => { o.grid[h] = r.grid[i]; o.net[h] = -r.grid[i]; o.src[h] = r.uns[i] > 1 ? 'uns' : r.grid[i] > 2 ? 'grid' : r.batP[i] < -5 ? 'bat' : 'solar'; });
    o.soc = R.map(r => (mode === 'share' ? A : r).soc[i]); return o; };
  const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1], the = n => n === 'Your home' ? 'your home' : 'the ' + n.toLowerCase(), cap = s => s[0].toUpperCase() + s.slice(1);
  Village.story = function () { const o = Village.now; if (!o) return ''; const G = HOMES.map((h, i) => i).filter(i => o.src[i] === 'grid').map(i => the(HOMES[i].name));
    if (o.src.includes('uns')) return '<i style="background:var(--grid)"></i>Some buildings have no power. Their batteries are empty and the grid is down.';
    if (G.length === 6) return '<i style="background:var(--grid)"></i>The shared batteries are low, so the whole village is on grid power.';
    if (Village.mode === 'share') { const g = HOMES.map((h, i) => i).filter(i => o.net[i] > 25).sort((a, b) => o.net[b] - o.net[a]), w = sum(g.map(i => o.net[i])); return g.length ? `<i style="background:var(--solar)"></i>${cap(list(g.length > 3 ? g.slice(0, 2).map(i => the(HOMES[i].name)).concat(g.length - 2 + ' more') : g.map(i => the(HOMES[i].name))))} ${g.length > 1 ? 'give' : 'gives'} ${f(w)} W to the others.` : '<i style="background:var(--solar)"></i>Everyone runs on what their own roof gives.'; }
    return G.length ? `<i style="background:var(--grid)"></i>${cap(list(G))} ${G.length > 1 ? 'are' : 'is'} buying from the grid. The others still have their own power.` : '<i style="background:var(--solar)"></i>Every building runs on its own sun and battery.'; };

  function mark() { if (labels || !Stage.ok) return; labels = true; Stage.vill.B.forEach((b, i) => App.label(b.top, () => { const o = Village.now; if (!o) return `<b>${HOMES[i].name}</b>`; const n = o.net[i], dot = `<i style="background:var(--${{ solar: 'solar', bat: 'bat', grid: 'grid', uns: 'soft' }[o.src[i]]})"></i>`; if (innerWidth <= 820) return `<b>${dot}${f(o.use[i])} W</b>`; const s = Village.mode === 'share' && o.src[i] !== 'grid' && o.src[i] !== 'uns'; return `<b>${f(o.use[i])} W</b><span>${dot}${HOMES[i].name}${s && Math.abs(n) > 8 ? (n > 0 ? ', gives ' : ', takes ') + f(Math.abs(n)) + ' W' : ''}</span>`; }, { when: () => App.page === 'village', up: 26, color: 'var(--ac)' })); }
  Village.tick = i => { Village.now = Village.at(i); if (Stage.vill) Stage.vill.B && (Stage.vill.flows = Village.now); };
  Village.changed = () => { if (App.page === 'village' || App.page === 'home') work(App.page === 'home'); };
  Village.open = cover => { mark(); draw(); work(cover); again(); };
  const again = () => { if (App.page !== 'village' && App.page !== 'home') return; App.fresh = true; App.seek(App.pos); App.fresh = false; };
  Village.init = () => { $('#vMode').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; Village.mode = b.dataset.v; draw(); again(); }); };
})();
