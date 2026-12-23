/* App shell: the current design, the current run, time, and page changes. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s), GG = window.GGEngine, IST = 19800, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const START = { modules: 3, Ah: 50, soc: 60, load: 1, dust: 2, grid: 'on', from: 18, to: 22, profile: null, adv: {} };
  const PAGES = ['home', 'model', 'explain', 'simulate', 'place', 'village', 'year', 'engineering', 'team'];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, framed = window.top !== window.self;
  const App = window.App = { P: JSON.parse(JSON.stringify(START)), START, start: Weather.last, days: 1, run: null, i: 0, pos: 0, playing: false, page: 'home', still: reduce, framed };
  App.esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  App.niceDay = (iso, long) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-IN', { weekday: long ? 'long' : 'short', day: 'numeric', month: long ? 'long' : 'short', year: 'numeric', timeZone: 'UTC' });

  // plain settings -> engine parameters
  App.params = P => { const o = { pv: { Ns: P.modules, soilingPct: P.dust }, battery: { Ah: P.Ah, socInit: P.soc }, load: { scale: P.load }, grid: { available: P.grid !== 'off', outageHours: P.grid === 'cut' ? P.from + '-' + P.to : '' } }; if (P.profile) o.load.profileW = P.profile;
    for (const k in P.adv) { const a = k.split('.'); let t = o; a.slice(0, -1).forEach(q => t = t[q] || (t[q] = {})); t[a[a.length - 1]] = P.adv[k]; } return o; };
  App.simulate = P => GG.simulate(App.wx.rows, App.params(P), App.wx.win);
  let pvC = null, pvK = ''; App.pv = (r, bare) => { const q = Object.assign({}, r.params.pv, bare ? { lossPct: 0 } : null), k = JSON.stringify(q); if (k !== pvK) { pvK = k; pvC = new GG.PVArray(q); } return pvC; };   // bare: the modules alone, without wiring and mismatch

  // run the current design on the current weather
  App.compute = function (keep) {
    const t = App.run ? App.run.ts[App.i] : null; let run;
    try { run = App.simulate(App.P); } catch (e) { App.toast(e.message, true); return false; }
    App.run = run; const rows = App.wx.rows; run.cloud = ts => { const r = rows[clamp(Math.floor((ts - rows[0].ts) / 3600) + 1, 0, rows.length - 1)], q = rows[clamp(Math.floor((ts - rows[0].ts) / 3600), 0, rows.length - 1)], f = ((ts - rows[0].ts) % 3600) / 3600; return (q.cloud || 0) * (1 - f) + (r.cloud || 0) * f; }; run.wind = ts => { const q = rows[clamp(Math.round((ts - rows[0].ts) / 3600), 0, rows.length - 1)]; return q.wind_ms || 0; };
    $('#time').max = run.ts.length - 1; $('#trackSvg').innerHTML = Viz.track(run, 1000, 56);
    Stage.setModules(run.params.pv.Ns); Stage.setBattery(run.params.battery.Ah);
    const j = keep && t != null ? run.ts.indexOf(t) : -1; App.seek(j >= 0 ? j : Math.min(App.i, run.ts.length - 1)); Pages.runChanged(); Village.changed(); if (App.page === 'explain') Tour.draw(true); return true;
  };
  App.loadDay = async function (iso, days = App.days, o = {}) {
    const n = App.loadN = (App.loadN || 0) + 1; if (o.fresh || iso > Weather.last || iso < Weather.first) App.toast('Getting real weather for ' + App.niceDay(iso) + '…', false, 20000);
    try { const wx = await Weather.get(iso, days, o.fresh); if (n !== App.loadN) return false; App.wx = wx; App.start = iso; App.days = days; $('#toast').classList.remove('on'); }
    catch (e) { if (n === App.loadN) App.toast(e.message + ' Showing ' + App.niceDay(App.start) + ' instead.', true); return false; }
    $('#dayTxt').textContent = App.niceDay(iso) + (days > 1 ? ' +' + (days - 1) : ''); App.compute(); if (Weather.server) saveRun(); return true;
  };
  // the whole app moves to another place, with its own design. null = back to Sulur
  let homeP = null;
  App.usePlace = async function (p) {
    App.loadN = (App.loadN || 0) + 1; if (Weather.id === 'sulur') homeP = App.P; const day = App.start; Weather.use(p); App.P = p ? JSON.parse(JSON.stringify(p.P)) : homeP; App.back = null; App.pause();
    // the same date in the new data if it is there, so places can be compared
    const near = Object.keys(Weather.daySum).filter(d => d.slice(5) === day.slice(5)); App.start = near[near.length - 1] || Weather.last; App.days = 1; App.wx = await Weather.get(App.start, 1);
    $('#dayTxt').textContent = App.niceDay(App.start); $('#chip').hidden = !p; $('#chipN').textContent = Weather.name; document.body.classList.toggle('away', !!p); return App.compute(); };
  function saveRun() { const r = App.run; fetch('/api/runs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ start: App.start, end: Weather.add(App.start, App.days - 1), params: r.params, kpi: r.kpi, balance: r.balance }) }).catch(() => {}); }

  // ---------------------------------------------------------------- time
  App.seek = function (pos) { const r = App.run; if (!r) return; App.pos = clamp(pos, 0, r.ts.length - 1); const i = App.i = Math.floor(App.pos), S = r.series, ts = r.ts[i] + (App.pos - i) * r.params.sim.dtSec;
    App.now = { ts, pv: S.pvP[i], load: S.load[i], inv: S.invAC[i], grid: S.grid[i], uns: S.unserved[i], batP: S.batP[i], soc: S.soc[i], G: S.gti[i], duty: S.duty[i], cloud: r.cloud(ts), wind: r.wind(ts), gridDown: !r.params.grid.available || (S.unserved[i] > 1), curt: S.curtail[i], temp: S.tamb[i] };
    if (App.page === 'village' || App.page === 'home') Village.tick(i); Stage.show(App.now); paint(ts); };
  let lastTxt = 0, lastI = -1;
  function paint(ts) { const r = App.run, i = App.i; $('#head').style.left = (App.pos / (r.ts.length - 1) * 100) + '%'; const inp = $('#time'); if (document.activeElement !== inp || App.playing) inp.value = i; inp.setAttribute('aria-valuetext', Viz.hh(ts)); $('#clock').textContent = Viz.hh(ts); App.sky();
    if (i === lastI && !App.fresh) return; lastI = i; const t = performance.now(); if (App.playing && t - lastTxt < 160) return; lastTxt = t; $('#now').innerHTML = App.page === 'village' && Village.story() || story(App.now); for (const l of labels) if (l.text) l.text(); if (App.page === 'explain' && !App.playing && !App.jump) Tour.draw(false); Pages.timeChanged(); }
  App.sky = () => { const night = Stage.ok ? (Bench.active ? true : Stage.dark) : false; const v = night ? 'night' : 'day'; if (document.body.dataset.sky !== v) document.body.dataset.sky = v; };
  const w = v => Math.round(v).toLocaleString('en-IN') + ' W', dot = c => `<i style="background:var(--${c})"></i>`;
  function story(n) { // one plain sentence about this moment
    const sun = n.pv > 5, ch = n.batP > 5, dis = n.batP < -5, day = SunPos(n.ts).elevation > 0; let s;
    if (n.load > 1 && n.uns > 1) s = `${dot('grid')}No power. The battery is empty and the grid is down.`;
    else if (n.grid > 5 && n.inv > 5) s = `${dot('ac')}The battery is almost empty, so the grid fills the gap of ${w(n.grid)}.`;
    else if (n.grid > 5) s = `${dot('grid')}The battery is resting at ${Math.round(n.soc)}%, so the home is on grid power${ch ? ' while the sun recharges it' : ''}.`;
    else if (sun && n.curt > 20) s = `${dot('solar')}The battery is full. The sun runs the home, and ${w(n.curt)} of sunshine goes unused.`;
    else if (sun && ch) s = `${dot('solar')}The panels make ${w(n.pv)}. That runs the home and charges the battery.`;
    else if (sun && dis) s = `${dot('solar')}The sun is weak, so the panels and the battery share the work.`;
    else if (dis) s = `${dot('bat')}${day ? 'There is too little sun' : 'The sun is down'}. The battery runs the home with ${w(n.load)}.`; else s = `${dot('ac')}The home is using ${w(n.load)}.`; return s; }
  App.story = story;
  App.play = () => { App.playing = true; setPlay(); }; App.pause = () => { App.playing = false; setPlay(); };
  function setPlay() { $('#play').setAttribute('aria-label', App.playing ? 'Pause' : 'Play the day'); $('#playI').setAttribute('d', App.playing ? 'M7 5h4v14H7zM14 5h4v14h-4z' : 'M8 4.5 19 12 8 19.5z'); if (!App.playing && App.run) { lastI = -1; paint(App.now.ts); } }
  let prev = 0; function loop(t) { requestAnimationFrame(loop); const dt = Math.min(.1, (t - prev) / 1000); prev = t; if (document.hidden || !App.run) return; App.sky();
    if (App.playing) { const n = App.run.ts.length; const night = App.page === 'home' && App.now && SunPos(App.now.ts).elevation < -7 ? 7 : 1; /* the opening page hurries through the night, so the sun keeps coming round */ let p = App.pos + dt * night * (n / (38 * Math.sqrt(App.days))); if (p >= n - 1) p = 0; App.seek(p); }
    if (App.page === 'explain') Tour.tick(dt); if (App.page === 'engineering') Pages.tick && Pages.tick(dt); }

  // ---------------------------------------------------------------- labels in the 3D view
  const labels = []; App.label = function (at, text, o) { const el = document.createElement('div'); el.className = 'lab'; if (o.up) el.style.setProperty('--up', o.up + 'px'); if (o.color) el.style.setProperty('--c', o.color); const b = document.createElement(o.click ? 'button' : 'div'); if (o.click) { b.type = 'button'; b.onclick = o.click; } el.append(b); Stage.labelBox.append(el);
    const l = { el, at, bench: o.bench, when: o.when }; if (typeof text === 'function') { l.text = () => { const h = text(App.now); if (h !== l.was) { b.innerHTML = l.was = h; } }; } else b.textContent = text; Stage.labels.push(l); labels.push(l); return l; };
  function modelLabels() { if (!Stage.ok) return; const A = Stage.anchors, on = () => App.page === 'model' || (App.page === 'simulate' && (innerWidth > 1300 || innerWidth <= 1080)), step = id => () => { Tour.k = Tour.steps.findIndex(s => s.id === id); App.go('explain'); }, L = (at, name, c, up, id, f) => App.label(at, n => `<b>${f(n)}</b><span>${name}</span>`, { when: on, up, color: `var(--${c})`, click: step(id) });
    L(A.panels, 'Panels', 'solar', 52, 'panel', n => w(n.pv)); L(A.battery, 'Battery', 'bat', 20, 'battery', n => Math.round(n.soc) + '%'); L(A.home, 'Home', 'ac', 18, 'home', n => w(n.load)); L(A.grid, 'Grid', 'grid', 34, 'grid', n => w(n.grid)); }

  // ---------------------------------------------------------------- pages
  App.shift = p => { const W = innerWidth; if (p === 'simulate' && W <= 1080) return [0, -.03]; if (W <= 820) return p === 'home' ? [-.05, .17] : p === 'model' ? [0, .04] : p === 'team' ? [.02, -.06] : [0, 0]; if (p === 'home') return [W < 1200 ? .13 : .115, .155]; if (p === 'model') return W < 1200 ? [.07, .05] : [.05, .035]; if (p === 'explain' || p === 'village') return [-Math.min(.2, 240 / W), 0]; if (p === 'team') return [.2, -.19]; return [W > 1300 ? -.03 : -.03, .045]; };
  // step back when the space beside the card is narrow, so all six buildings stay in view
  App.zoom = () => App.page === 'home' ? (innerWidth <= 820 ? 1.18 : innerWidth < 1200 ? 1.12 : 1) : App.page === 'village' && innerWidth > 820 ? clamp(1.14 / ((innerWidth - Math.min(432, innerWidth * .4) - 40) / innerHeight), 1, 1.7) : 1;
  function movePill() { const a = $('#nav a[aria-current=page]'), i = $('#pill'); i.style.opacity = a ? 1 : 0; if (!a || !a.offsetWidth) return; i.style.width = a.offsetWidth + 'px'; i.style.transform = `translateX(${a.offsetLeft}px)`; }
  // white and dark pages cross-fade; between the 3D pages the camera itself makes the move
  const flat = p => p === 'year' || p === 'engineering' || p === 'place';
  function change() { const to = location.hash.slice(1); if (document.startViewTransition && !reduce && (flat(App.page) || flat(to))) document.startViewTransition(route); else route(); }
  App.go = p => { if (location.hash.slice(1) === p) route(); else location.hash = p; };
  function route() { let p = location.hash.slice(1); if (!PAGES.includes(p)) p = 'home'; const first = !App.routed; App.routed = true; App.page = p; document.body.dataset.page = p; document.body.classList.remove('menu'); $('#menuBtn').setAttribute('aria-expanded', 'false');
    document.querySelectorAll('#nav a').forEach(a => a.getAttribute('href') === '#' + p ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    document.body.classList.toggle('solid', flat(p)); movePill(); scrollTo(0, 0);
    const dock = $('#dock'); clearTimeout(Tour.tm); if (p !== 'explain') Tour.auto(false); Bench.close(); Stage.paused = flat(p); dock.hidden = p === 'home' || p === 'year' || p === 'place' || p === 'team'; Stage.village(p === 'village' || p === 'home', first); Stage.interactive = ['home', 'model', 'explain', 'simulate', 'village'].includes(p);
    if (p === 'simulate' && innerWidth <= 1080) $('#p-simulate').append(dock); else if (p !== 'engineering') document.body.append(dock); Stage.attach($('#full'));
    if (p === 'explain') { Tour.go(Tour.k, first); } else if (p === 'home') { if (first && !reduce && !window.GG_TEST) { Stage.fly('arrive', { shift: [0, .02], now: true }); Stage.fly('cover', { shift: App.shift('home'), zoom: App.zoom(), dur: 4.6 }); } else Stage.fly('cover', { shift: App.shift('home'), zoom: App.zoom(), now: first, dur: 2.4 }); if (!reduce && !App.stayed) App.play(); } else if (p === 'model') { Stage.fly('home', { shift: App.shift('model'), now: first, dur: 2.4 }); if (!reduce && !App.stayed) App.play(); } else if (p === 'simulate') Stage.fly('sim', { shift: App.shift('simulate'), now: first }); else if (p === 'village') Stage.fly('village', { shift: App.shift('village'), zoom: App.zoom(), now: first, dur: 2.6 }); else if (p === 'team') { App.pause(); App.seek(Tour.atHour(App.run, 18.1)); Stage.fly('team', { shift: App.shift('team'), now: first }); }
    Pages.open(p); Place.open(p === 'place'); if (p === 'village' || p === 'home') Village.open(p === 'home'); App.sky(); if (!first) $('#main').focus({ preventScroll: true }); }

  // ---------------------------------------------------------------- small things
  let tt; App.toast = (m, err, ms) => { const t = $('#toast'); t.textContent = m; t.classList.toggle('err', !!err); t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), ms || (err ? 7000 : 3200)); };
  App.save = (name, text) => { if (framed) { $('#csvTxt').value = text; $('#csvH').textContent = name; $('#csvDlg').showModal(); return; } const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); App.toast(name + ' downloaded'); };
  App.tip = (html, e) => { const t = $('#tip'); if (!html) { t.hidden = true; return; } t.innerHTML = html; t.hidden = false; const r = t.getBoundingClientRect(); t.style.left = clamp(e.clientX + 16, 8, innerWidth - r.width - 8) + 'px'; t.style.top = clamp(e.clientY - r.height - 12, 8, innerHeight - r.height - 8) + 'px'; };

  function dayDialog() { const d = $('#dayDlg'), t = Weather.today(); $('#date').value = App.start; const own = Weather.site.fixed; $('#date').min = own ? Weather.first : '2022-01-01'; $('#date').max = own ? Weather.last : Weather.add(t, 14); $('#dayNote').textContent = `The ${own ? 'data for ' + Weather.name + ' has' : 'app carries'} every day from ${App.niceDay(Weather.first)} to ${App.niceDay(Weather.last)}. ` + (own ? '' : framed ? 'Other dates need the version on your computer.' : 'Other dates come from Open-Meteo over the internet.');
    const P = [[Weather.last, own ? 'Last day' : 'Latest stored day'], [Weather.sunniest, 'Sunniest day'], [Weather.cloudiest, 'Cloudiest day']]; if (!framed && !own) P.push([t, 'Today, live']);
    $('#picks').innerHTML = P.map(p => `<button type="button" data-d="${p[0]}">${p[1]}<small>${App.niceDay(p[0])}</small></button>`).join(''); d.showModal(); }
  async function pick(iso) { if (!iso) return; $('#dayDlg').close(); const live = iso === Weather.today(); if (await App.loadDay(iso)) { if (live) { App.pause(); App.stayed = true; App.seek(Tour.atHour(App.run, ((Weather.now() + IST) % 86400) / 3600)); App.toast('This is ' + Weather.name + ' right now, from the Open-Meteo forecast'); } if (App.page === 'explain') Tour.go(Tour.k); } }

  function init() {
    Stage.init(); Tour.init(); Pages.init(); Village.init(); Place.init(); modelLabels(); const fr = Stage.ondrag = () => {}; void fr;
    $('#play').onclick = () => { App.stayed = App.playing; App.playing ? App.pause() : App.play(); }; $('#time').addEventListener('input', e => { App.pause(); App.stayed = true; App.seek(+e.target.value); });
    $('#dayBtn').onclick = dayDialog; $('#picks').onclick = e => { const b = e.target.closest('button'); if (b) pick(b.dataset.d); }; $('#dateGo').onclick = () => { const v = $('#date').value; if (!v) return $('#date').focus(); pick(v); };
    $('#menuBtn').onclick = () => { const on = document.body.classList.toggle('menu'); $('#menuBtn').setAttribute('aria-expanded', on); }; $('#nav').addEventListener('click', e => { if (e.target.closest('a') && e.target.getAttribute('href') === location.hash) document.body.classList.remove('menu'); });
    $('#chip').onclick = async () => { await App.usePlace(null); App.toast('Back to Sulur'); Place.reset(); route(); };
    $('#auto').onclick = () => Tour.auto(!Tour.playing);
    $('#present').onclick = () => { const d = document; (d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen ? d.documentElement.requestFullscreen() : Promise.reject()).catch(() => App.toast('Full screen is not available here. Press F11 instead.')); }; document.addEventListener('fullscreenchange', () => { $('#present').textContent = document.fullscreenElement ? 'Leave full screen' : 'Full screen'; });
    addEventListener('keydown', e => { if (e.key === 'Escape') document.body.classList.remove('menu'); if (e.key === ' ' && e.target === document.body || e.key === ' ' && e.target.id === 'main') { e.preventDefault(); $('#play').click(); } });
    $('#csvCopy').onclick = async () => { const t = $('#csvTxt'); t.select(); try { await navigator.clipboard.writeText(t.value); App.toast('Copied'); } catch (e) { App.toast('Press Ctrl+C to copy the selected text'); } };
    document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));
    // the name panels lean towards the pointer, and light up where it is
    $('#crew').addEventListener('pointermove', e => { const li = e.target.closest('li'); if (!li || reduce || e.pointerType === 'touch') return; const r = li.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height, s = li.style; s.setProperty('--mx', x * 100 + '%'); s.setProperty('--my', y * 100 + '%'); s.setProperty('--ry', ((x - .5) * 10).toFixed(1) + 'deg'); s.setProperty('--rx', ((.5 - y) * 6).toFixed(1) + 'deg'); });
    $('#crew').addEventListener('pointerout', e => { const li = e.target.closest('li'); if (li && !li.contains(e.relatedTarget)) { li.style.removeProperty('--rx'); li.style.removeProperty('--ry'); } });
    addEventListener('hashchange', change); document.fonts && document.fonts.ready.then(movePill); let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { movePill(); if (Stage.shot) Stage.fly(Stage.shot, { shift: App.shift(App.page), zoom: App.zoom(), now: true }); Pages.resized(); }, 150); });
    if (/[?&]t=/.test(location.search)) App.stayed = true;
    // start with the latest stored day at sunrise; everything else follows from here
    Weather.get(App.start, 1).then(wx => { App.wx = wx; $('#dayTxt').textContent = App.niceDay(App.start); App.compute(); App.seek(Tour.atHour(App.run, 6.55)); route(); requestAnimationFrame(loop); });
  }
  App.route = route; init();
})();
