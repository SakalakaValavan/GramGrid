/* GramGrid landing: hero cards, energy flowchart, feature slider, option picker, "where next" strips.
   Numbers shown here are either design parameters or results of the latest simulation run. */
(function () {
  'use strict';
  const A = window.GGApp, $ = s => document.querySelector(s), $$ = s => Array.from(document.querySelectorAll(s));
  const fmt = A.fmt, NS = 'http://www.w3.org/2000/svg';
  const kwh = wh => fmt(wh / 1000, 2) + ' kWh';
  const icon = id => `<svg aria-hidden="true"><use href="#i-${id}"/></svg>`;

  // ------------------------------------------------------------ hero facts + glass card
  function heroFacts() {
    const P = A.state.params;
    $('#fc-array').textContent = fmt(P.pv.Ns * P.pv.Np * P.pv.module.Pmp, 0) + ' Wp';
    $('#fc-bat').textContent = fmt(P.battery.Ncell * 3.2 * P.battery.Ah / 1000, 2) + ' kWh';
  }
  function heroRun() {
    const r = A.state.run; if (!r) return;
    const k = r.kpi;
    $('#hg-l').textContent = `PV harvested · ${r.range.start === r.range.end ? r.range.start : r.range.start + ' → ' + r.range.end}`;
    A.countUp($('#hg-v'), k.pvYieldKWh, 2, ' kWh');
    $('#hg-s').textContent = `Load met by solar ${fmt(k.solarFraction, 1)} % · grid ${fmt(k.gridKWh, 2)} kWh`;
    const S = r.series.pvP, n = S.length, step = Math.max(1, Math.floor(n / 120)), max = Math.max(1, ...S.filter((_, i) => i % step === 0));
    let d = 'M0 50'; for (let i = 0; i < n; i += step) d += ` L${(200 * i / (n - 1)).toFixed(1)} ${(50 - 46 * S[i] / max).toFixed(1)}`; d += ' L200 50Z';
    $('#hg-spark').setAttribute('d', d);
    $('#hg-row').innerHTML = '<span class="tag tag-sim">Simulated</span><span class="gc-s"> PV power through the day</span>';
  }

  // ------------------------------------------------------------ flowchart (zig-zag nodes, curved connectors)
  const W = 140, H = 84;
  const NODES = {
    wx: { x: 10, y: 40, t: 'Weather', c: '#7a5ce0', ic: 'cloud' }, pv: { x: 190, y: 170, t: 'PV array', c: '#d98a0b', ic: 'sim' },
    buck: { x: 370, y: 40, t: 'MPPT + buck', c: '#d98a0b', ic: 'lab' }, bus: { x: 550, y: 170, t: '48 V DC bus', c: '#17201b', ic: 'sch' },
    bat: { x: 550, y: 296, t: 'Battery', c: '#00936a', ic: 'size' }, inv: { x: 730, y: 40, t: 'Inverter', c: '#1e5a45', ic: 'sch' },
    load: { x: 910, y: 170, t: 'AC load', c: '#17201b', ic: 'home' }, grid: { x: 910, y: 296, t: 'Grid backup', c: '#2f6fd0', ic: 'live' } };
  const LINKS = [['wx', 'pv', '#7a5ce0'], ['pv', 'buck', '#d98a0b'], ['buck', 'bus', '#d98a0b'], ['bus', 'bat', '#00936a', 'v'], ['bus', 'inv', '#1e5a45'], ['inv', 'load', '#17201b'], ['grid', 'load', '#2f6fd0', 'v']];
  function linkPath(a, b, v) {
    const A1 = NODES[a], B1 = NODES[b];
    if (v) { const x = A1.x + W / 2; return A1.y < B1.y ? `M${x} ${A1.y + H} C ${x} ${A1.y + H + 20}, ${x} ${B1.y - 20}, ${x} ${B1.y}` : `M${x} ${A1.y} C ${x} ${A1.y - 20}, ${x} ${B1.y + H + 20}, ${x} ${B1.y + H}`; }
    const x1 = A1.x + W, y1 = A1.y + H / 2, x2 = B1.x, y2 = B1.y + H / 2, dx = (x2 - x1) * .6;
    return `M${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
  }
  function drawFlow() {
    const svg = $('#flowchart'); if (!svg) return;
    const r = A.state.run, P = A.state.params, E = r && r.energy;
    svg.setAttribute('viewBox', '0 0 1060 392');
    const sub = {
      wx: 'Open-Meteo → SQLite', pv: `${P.pv.Ns} × ${P.pv.module.Pmp} Wp`, buck: `P&O · ${P.buck.fsw / 1000} kHz`, bus: 'battery sets voltage',
      bat: `LiFePO4 ${P.battery.Ncell}S ${P.battery.Ah} Ah`, inv: `${P.inverter.Prated} VA · ${P.inverter.Vac} V`, load: 'village profile', grid: P.grid.available ? 'transfer switch' : 'switched off' };
    const lab = E ? { 'wx-pv': fmt(r.input.eData / 1000, 2) + ' kWh/m²', 'pv-buck': kwh(E.pv), 'buck-bus': kwh(E.buckOut), 'bus-bat': `in ${fmt(E.batCharge / 1000, 2)} · out ${fmt(E.batDischarge / 1000, 2)}`,
      'bus-inv': kwh(E.invIn), 'inv-load': kwh(E.invOut), 'grid-load': kwh(E.grid) } : {};
    const loss = E ? { pv: `curtailed ${fmt(E.curtail / 1000, 2)}`, buck: `loss ${fmt(E.buckLoss / 1000, 3)}`, bat: `loss ${fmt((E.batLossR + E.batLossC) / 1000, 3)}`, inv: `loss ${fmt(E.invLoss / 1000, 3)}` } : {};
    let h = '';
    LINKS.forEach(([a, b, c, v]) => {
      const d = linkPath(a, b, v), key = a + '-' + b, val = E ? ({ 'wx-pv': 1, 'pv-buck': E.pv, 'buck-bus': E.buckOut, 'bus-bat': E.batCharge + E.batDischarge, 'bus-inv': E.invIn, 'inv-load': E.invOut, 'grid-load': E.grid })[key] : 0;
      h += `<path class="fx-link" d="${d}" stroke="${c}" stroke-opacity=".25"/>`;
      if (val > 0.5) h += `<path class="fx-flow" d="${d}" stroke="${c}"/>`;
    });
    Object.entries(NODES).forEach(([k, n], i) => {
      h += `<g class="fx-node" style="animation-delay:${i * 70}ms" transform="translate(${n.x},${n.y})"><rect class="box" width="${W}" height="${H}" rx="16"/>
        <rect x="12" y="14" width="26" height="26" rx="8" fill="${n.c}" fill-opacity=".12"/><svg x="16" y="18" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${n.c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><use href="#i-${n.ic}"/></svg>
        <text class="t" x="46" y="32">${n.t}</text><text class="s" x="14" y="58">${sub[k]}</text>
        ${loss[k] ? `<g class="fx-loss"><text x="14" y="75">${loss[k]} kWh</text></g>` : ''}</g>`;
    });
    // labels last so they sit on top of the connectors
    const tmp = document.createElementNS(NS, 'path'); svg.innerHTML = h;
    LINKS.forEach(([a, b]) => {
      const key = a + '-' + b; if (!lab[key]) return;
      tmp.setAttribute('d', linkPath(a, b, LINKS.find(l => l[0] === a && l[1] === b)[3])); svg.appendChild(tmp);
      const L = tmp.getTotalLength(), p = tmp.getPointAtLength(L / 2); svg.removeChild(tmp);
      const w = lab[key].length * 6.8 + 16;
      const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'fx-lab'); g.setAttribute('transform', `translate(${(p.x - w / 2).toFixed(1)},${(p.y - 11).toFixed(1)})`);
      g.innerHTML = `<rect width="${w}" height="22" rx="11"/><text x="${w / 2}" y="15" text-anchor="middle">${lab[key]}</text>`; svg.appendChild(g);
    });
    $('#fc-sub').textContent = r ? `Energy over your run of ${r.range.start}${r.range.end !== r.range.start ? ' to ' + r.range.end : ''} (simulated, Open-Meteo weather). Red figures are losses.` :
      'Every box is one stage of the model. After a run, each connector shows how much energy moved along it.';
  }

  // ------------------------------------------------------------ feature slider (artwork is decorative, no data)
  const SLIDES = [
    { k: 'Live twin', t: 'Sulur, right now', p: "Today's weather, simulated to the current minute and refreshed every 60 seconds.", go: 'live', ic: 'live', g: ['#2f6fd0', '#7a5ce0'] },
    { k: 'Year in Sulur', t: '365 days of real weather', p: 'Summer, monsoon and winter through the same 1 kW system: monthly energy, a day-by-day calendar and the year\'s savings.', go: 'year', ic: 'year', g: ['#d98a0b', '#d4553c'] },
    { k: 'Scenarios', t: 'What if the grid fails?', p: 'Evening outages, dusty panels, more load or a bigger battery, compared side by side.', go: 'scenarios', ic: 'scen', g: ['#1e5a45', '#4f9a72'] },
    { k: 'Sizing', t: 'Find the right battery', p: 'Fifteen full simulations in one heatmap. Click a cell to load that design.', go: 'sizing', ic: 'size', g: ['#00936a', '#2f6fd0'] },
    { k: 'Load planner', t: 'Build a village load', p: 'Lights, fans, a fridge and a pump, hour by hour, then run it through the microgrid.', go: 'loads', ic: 'load', g: ['#7a5ce0', '#c2569b'] },
    { k: 'Converter lab', t: 'Switch by switch', p: 'The PWM buck converter solved at 400 points per switching period and checked against the averaged model.', go: 'converter', ic: 'lab', g: ['#143f30', '#d98a0b'] }];
  const SL = { i: 0, timer: null };
  function art(s) {
    return `<svg viewBox="0 0 240 200"><circle cx="120" cy="100" r="78" fill="rgba(255,255,255,.12)"/><circle cx="120" cy="100" r="54" fill="rgba(255,255,255,.18)"/>
      <circle cx="120" cy="100" r="92" fill="none" stroke="rgba(255,255,255,.35)" stroke-dasharray="3 7"><animateTransform attributeName="transform" type="rotate" from="0 120 100" to="360 120 100" dur="30s" repeatCount="indefinite"/></circle>
      <g><circle cx="120" cy="8" r="6" fill="#ffd36b"/><animateTransform attributeName="transform" type="rotate" from="0 120 100" to="360 120 100" dur="12s" repeatCount="indefinite"/></g>
      <svg x="88" y="68" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><use href="#i-${s.ic}"/></svg></svg>`;
  }
  function buildSlider() {
    $('#slides').innerHTML = SLIDES.map((s, i) => `<article class="slide" data-i="${i}" style="background:linear-gradient(120deg, ${s.g[0]}, ${s.g[1]})" aria-roledescription="slide" aria-label="${i + 1} of ${SLIDES.length}: ${s.k}">
      <div class="sl-txt"><span class="sl-k">${s.k}</span><h3>${s.t}</h3><p>${s.p}</p><a class="btn sm" href="#/${s.go}">Open ${s.k}</a></div><div class="sl-art">${art(s)}</div></article>`).join('');
    $('#sl-dots').innerHTML = SLIDES.map((s, i) => `<button type="button" role="tab" aria-label="${s.k}"></button>`).join('');
    $$('#sl-dots button').forEach((b, i) => b.onclick = () => go(i, true));
    $$('.slide').forEach(el => el.addEventListener('click', e => { const i = +el.dataset.i; if (i !== SL.i) { e.preventDefault(); go(i, true); } }));
    $('.sl-btn.prev').onclick = () => go(SL.i - 1, true); $('.sl-btn.next').onclick = () => go(SL.i + 1, true);
    const box = $('#slider'); let x0 = null;
    box.addEventListener('pointerdown', e => { x0 = e.clientX; }); box.addEventListener('pointerup', e => { if (x0 != null && Math.abs(e.clientX - x0) > 50) go(SL.i + (e.clientX < x0 ? 1 : -1), true); x0 = null; });
    box.addEventListener('mouseenter', stop); box.addEventListener('mouseleave', start); box.addEventListener('focusin', stop); box.addEventListener('focusout', start);
    box.addEventListener('keydown', e => { if (e.key === 'ArrowRight') go(SL.i + 1, true); if (e.key === 'ArrowLeft') go(SL.i - 1, true); });
    go(0); start();
  }
  function go(i, user) {
    const n = SLIDES.length; SL.i = (i + n) % n;
    $$('.slide').forEach((el, k) => { const d = (k - SL.i + n) % n; el.className = 'slide ' + (d === 0 ? 'on' : d === 1 ? 'next' : d === n - 1 ? 'prev' : 'away'); el.setAttribute('aria-hidden', d !== 0); el.querySelector('a').tabIndex = d === 0 ? 0 : -1; });
    $$('#sl-dots button').forEach((b, k) => { b.classList.toggle('on', k === SL.i); b.setAttribute('aria-selected', k === SL.i); });
    if (user) { stop(); start(); }
  }
  function start() { if (A.reduceMotion() || SL.timer) return; SL.timer = setInterval(() => { if (!document.hidden && !$('[data-page=home]').hidden) go(SL.i + 1); }, 5000); }
  function stop() { clearInterval(SL.timer); SL.timer = null; }

  // ------------------------------------------------------------ option picker
  const OPTS = [['live', 'See Sulur right now', 'The live digital twin'], ['simulate', 'Run a real day', 'Pick dates and simulate every minute'], ['year', 'Plan for a whole year', '365 days of real weather'],
    ['scenarios', 'Test outages and dust', 'What-if comparisons'], ['sizing', 'Size the battery and panels', 'Heatmap of 15 designs'], ['validation', 'Check the engineering', '25 automatic checks']];
  const ICON = { live: 'live', simulate: 'sim', year: 'year', scenarios: 'scen', sizing: 'size', validation: 'val', loads: 'load', schematic: 'sch', converter: 'lab', method: 'book', report: 'doc', about: 'team', weather: 'db', home: 'home' };
  function buildPicker() {
    let pick = null;
    $('#pick-opts').innerHTML = OPTS.map(([r, t, s]) => `<button type="button" class="opt" role="radio" aria-checked="false" data-r="${r}">${icon(ICON[r])}<span>${t}<small>${s}</small></span></button>`).join('');
    const opts = $$('#pick-opts .opt');
    opts.forEach((b, i) => {
      b.tabIndex = i ? -1 : 0;
      b.onclick = () => { pick = b.dataset.r; opts.forEach(o => { o.setAttribute('aria-checked', o === b); o.tabIndex = o === b ? 0 : -1; }); $('#pick-go').disabled = false; };
      b.ondblclick = () => { location.hash = '#/' + b.dataset.r; };
      b.onkeydown = e => { const j = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : null; if (j == null) return; e.preventDefault(); const t = opts[(j + opts.length) % opts.length]; t.focus(); t.click(); };
    });
    $('#pick-go').onclick = () => { if (pick) location.hash = '#/' + pick; };
  }

  // ------------------------------------------------------------ "where next?" on every page
  const NEXT = { live: ['simulate', 'year', 'scenarios'], simulate: ['scenarios', 'sizing', 'report'], year: ['scenarios', 'sizing', 'loads'], scenarios: ['sizing', 'loads', 'year'],
    sizing: ['simulate', 'scenarios', 'loads'], loads: ['simulate', 'scenarios', 'year'], schematic: ['converter', 'simulate', 'validation'], converter: ['validation', 'schematic', 'method'],
    validation: ['method', 'report', 'converter'], weather: ['simulate', 'year', 'method'], method: ['validation', 'simulate', 'about'], report: ['simulate', 'validation', 'about'], about: ['home', 'simulate', 'method'] };
  const LABEL = { live: 'Live twin', simulate: 'Simulator', year: 'Year in Sulur', scenarios: 'Scenarios', sizing: 'Sizing', loads: 'Load planner', schematic: 'Schematic', converter: 'Converter lab',
    validation: 'Validation', weather: 'Weather data', method: 'Method', report: 'Report', about: 'About us', home: 'Overview' };
  function buildNext() {
    Object.entries(NEXT).forEach(([page, list]) => {
      const sec = document.querySelector(`.page[data-page="${page}"]`); if (!sec) return;
      const nav = document.createElement('nav'); nav.className = 'next'; nav.setAttribute('aria-label', 'Where next');
      nav.innerHTML = '<b>Where next?</b>' + list.map(r => `<a href="#/${r}">${icon(ICON[r])}${LABEL[r]}</a>`).join('');
      sec.appendChild(nav);
    });
  }

  // ------------------------------------------------------------ home workbench tabs (flow / replay / sun)
  function bench() {
    const tabs = $$('#bench-tabs [role=tab]'), ind = $('#bench-tabs .seg-ind'); if (!tabs.length) return;
    const place = b => { if (!ind || !b.offsetWidth) return; ind.style.width = b.offsetWidth + 'px'; ind.style.transform = `translateX(${b.offsetLeft}px)`; };
    const pick = (b, focus) => {
      tabs.forEach(t => { const on = t === b; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; });
      $$('.bench-panel').forEach(p => { const show = p.dataset.bp === b.dataset.b; if (show && p.hidden) { p.classList.remove('enter'); void p.offsetWidth; p.classList.add('enter'); } p.hidden = !show; });
      place(b); if (focus) b.focus();
    };
    tabs.forEach((b, i) => {
      b.onclick = () => pick(b);
      b.onkeydown = e => { const j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : null; if (j == null) return; e.preventDefault(); pick(tabs[(j + tabs.length) % tabs.length], true); };
    });
    const again = () => place(tabs.find(t => t.getAttribute('aria-selected') === 'true'));
    addEventListener('resize', again);
    document.addEventListener('gg:route', e => { if (e.detail === 'home') setTimeout(again, 30); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(again);
    setTimeout(again, 50);
  }

  heroFacts(); drawFlow(); if ($("#slider")) buildSlider(); if ($("#pick-opts")) buildPicker(); buildNext(); bench();
  document.addEventListener('gg:run', () => { heroFacts(); heroRun(); drawFlow(); });
  document.addEventListener('gg:route', e => { if (e.detail === 'home') drawFlow(); });
  if (A.state.run) heroRun();
})();
