/* GramGrid extra pages: Year in Sulur, Scenarios and Load planner.
   Every figure is either Open-Meteo weather or a simulation result from engine.js. */
(function () {
  'use strict';
  const A = window.GGApp, GG = window.GGEngine, $ = s => document.querySelector(s), $$ = s => Array.from(document.querySelectorAll(s));
  const fmt = A.fmt, TZ = 19800;
  const FONT = { family: 'Inter, system-ui, sans-serif', size: 12, color: '#36413b' };
  const COL = { pv: '#d98a0b', bat: '#00936a', grid: '#2f6fd0', loss: '#d4553c', wx: '#7a5ce0', ink: '#17201b', line: '#e9ece6', muted: '#5f6a64' };
  const CFG = { displaylogo: false, responsive: true, modeBarButtonsToRemove: ['lasso2d', 'select2d', 'autoScale2d'] };
  const base = (extra) => Object.assign({ paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)', font: FONT, margin: { l: 56, r: 16, t: 10, b: 40 },
    hoverlabel: { bgcolor: '#fff', bordercolor: '#e3e6df', font: { family: 'JetBrains Mono, monospace', size: 11, color: COL.ink } },
    legend: { orientation: 'h', y: 1.12, x: 0 } }, extra);
  const ax = (t, e) => Object.assign({ title: { text: t, font: { size: 11, color: COL.muted } }, gridcolor: COL.line, zeroline: false }, e);
  const wx = r => ({ ts: r.ts_utc, gti: r.gti_wm2, temp_c: r.temp_c, wind_ms: r.wind_ms });
  const sleep = () => new Promise(res => setTimeout(res, 0));
  const kpiTiles = (el, tiles) => { el.innerHTML = tiles.map(([v, l, s], i) => `<div class="kpi" style="--i:${i}"><div class="v">${v}</div><div class="l">${l}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`).join('');
    el.classList.remove('in'); void el.offsetWidth; el.classList.add('in'); };
  const head = (title, tag, sub) => `<div class="chart-head"><h3>${title}</h3>${tag}</div>${sub ? `<p class="chart-sub">${sub}</p>` : ''}<div class="plot"></div>`;
  const SIM = '<span class="tag tag-sim">Simulated</span>', WX = '<span class="tag tag-wx">Weather data</span>';
  const prog = (id, frac, text) => { const p = $('#' + id + '-progress'); p.hidden = false; $('#' + id + '-bar').style.transform = `scaleX(${frac})`; const e = $('#' + id + '-step'); if (e) e.textContent = text || ''; };
  const progDone = id => setTimeout(() => { $('#' + id + '-progress').hidden = true; $('#' + id + '-bar').style.transform = 'scaleX(0)'; }, 500);
  const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

  // ======================================================================= YEAR IN SULUR
  const Y = { res: null, tab: 'month', range: null };
  async function runYear() {
    const btn = $('#yr-run');
    if (!A.state.server) { A.status('The local server is not running, so weather cannot be fetched.', 'err'); return; }
    const end = A.istDate(-1), start = addDays(end, -364);
    btn.disabled = true; btn.classList.add('busy');
    try {
      const chunks = []; for (let d = start; d <= end; d = addDays(d, 31)) chunks.push([d, addDays(d, 30) < end ? addDays(d, 30) : end]);
      for (let i = 0; i < chunks.length; i++) {
        const [a, b] = chunks[i];
        prog('yr', i / (chunks.length + 2), `Weather ${i + 1} of ${chunks.length}: ${a} to ${b}`);
        const have = await A.api(`/api/weather?${A.siteQ()}&start=${a}&end=${b}`);
        if (have.rows.length < have.expected_rows) {
          try { await A.api(`/api/weather/fetch?${A.siteQ()}&start=${a}&end=${b}`); }
          catch (e) { await new Promise(r => setTimeout(r, 1200)); await A.api(`/api/weather/fetch?${A.siteQ()}&start=${a}&end=${b}`); }
        }
      }
      prog('yr', chunks.length / (chunks.length + 2), 'Loading 8,760 hourly rows from SQLite…');
      const j = await A.api(`/api/weather?${A.siteQ()}&start=${start}&end=${end}`);
      if (j.rows.length < 24 * 300) throw new Error(`only ${j.rows.length} hourly rows are stored for this year`);
      prog('yr', (chunks.length + 1) / (chunks.length + 2), `Simulating ${j.rows.length} hours in a background thread…`);
      const params = GG.deepMerge(A.state.params, { sim: { dtSec: 300 } });
      const res = await inWorker({ weather: j.rows.map(wx), params, tzOff: TZ });
      res.rows = j.rows.length; res.missing = j.expected_rows - j.rows.length; res.params = params; res.start = start; res.end = end;
      res.sources = [...new Set(j.rows.map(r => r.source_api))].join(' + ');
      Y.res = res; prog('yr', 1, 'Done'); progDone('yr');
      renderYear();
      A.status(`Year simulated: ${res.steps.toLocaleString('en-IN')} five-minute steps in ${(res.ms / 1000).toFixed(1)} s, residual ${res.residual.toExponential(1)} Wh.`, 'ok');
    } catch (e) { $('#yr-progress').hidden = true; A.status('Year view could not run: ' + e.message, 'err'); }
    finally { btn.disabled = false; btn.classList.remove('busy'); }
  }
  function inWorker(msg) {
    return new Promise((resolve, reject) => {
      let w; try { w = new Worker('js/year.worker.js'); } catch (e) { w = null; }
      if (!w) { reject(new Error('this browser cannot start a background thread (Web Worker)')); return; }
      w.onmessage = ev => { w.terminate(); ev.data.ok ? resolve(ev.data) : reject(new Error(ev.data.error)); };
      w.onerror = ev => { w.terminate(); reject(new Error(ev.message || 'worker error')); };
      w.postMessage(msg);
    });
  }
  function yearMonths(days) {
    const m = new Map();
    days.forEach(d => { const k = d.d.slice(0, 7); let o = m.get(k); if (!o) { o = { k, pv: 0, load: 0, inv: 0, grid: 0, uns: 0, curt: 0, irr: 0, n: 0 }; m.set(k, o); }
      ['pv', 'load', 'inv', 'grid', 'uns', 'curt', 'irr'].forEach(f => o[f] += d[f]); o.n++; });
    return Array.from(m.values());
  }
  function renderYear() {
    const r = Y.res; if (!r) return;
    $('#yr-empty').hidden = true; $('#yr-out').hidden = false;
    const k = r.kpi, E = r.energy, P = A.state.params.econ, served = E.invOut / 1e3;
    kpiTiles($('#yr-kpis'), [
      [fmt(k.pvYieldKWh, 0) + ' kWh', 'PV harvested in the year', fmt(k.pvYieldKWh / (r.pvRatedW / 1000), 0) + ' kWh per kWp'],
      [fmt(k.solarFraction, 1) + ' %', 'Load met by solar + battery', fmt(served, 0) + ' of ' + fmt(k.loadKWh, 0) + ' kWh'],
      [fmt(k.gridKWh, 0) + ' kWh', 'Grid backup', fmt(k.unservedKWh, 1) + ' kWh unserved'],
      [fmt(E.curtail / 1e3, 0) + ' kWh', 'Curtailed (battery full)', fmt(100 * E.curtail / Math.max(1, E.pvAvail), 1) + ' % of available'],
      ['₹' + fmt(served * P.tariff, 0), 'Grid bill avoided', 'at ₹' + P.tariff + '/kWh'],
      [fmt(served * P.co2 / 1000, 2) + ' t', 'CO₂ avoided', P.co2 + ' kg/kWh (CEA)'],
    ]);
    const full = r.days.filter(d => d.steps >= 0.95 * 86400 / r.dt);
    const met = d => d.load > 0 ? 100 * d.inv / d.load : 0;
    const best = full.reduce((a, d) => d.pv > a.pv ? d : a, full[0]), worst = full.reduce((a, d) => d.pv < a.pv ? d : a, full[0]);
    const allSolar = full.filter(d => met(d) >= 99.95).length;
    $('#yr-pills').innerHTML = `<span class="pill">Best day ${best.d}: ${fmt(best.pv / 1e3, 2)} kWh PV</span><span class="pill warn">Dullest day ${worst.d}: ${fmt(worst.pv / 1e3, 2)} kWh PV</span>
      <span class="pill">Days with no grid use: ${allSolar} of ${full.length}</span><span class="pill">${fmt(r.rows, 0)} hourly rows (${r.sources})${r.missing > 0 ? `, ${r.missing} missing hours bridged` : ''} · ${r.start} → ${r.end} · 5-min steps · residual ${r.residual.toExponential(1)} Wh</span>`;
    drawYear();
  }
  function drawYear() {
    const r = Y.res, el = $('#yr-chart'); if (!r || !window.Plotly) return;
    el.querySelectorAll('.js-plotly-plot').forEach(p => Plotly.purge(p));
    el.classList.remove('swap'); void el.offsetWidth; el.classList.add('swap');
    const met = d => d.load > 0 ? 100 * d.inv / d.load : 0;
    if (Y.tab === 'month') {
      const M = yearMonths(r.days).filter(m => m.n >= 20);
      const lab = M.map(m => new Date(m.k + '-01T00:00:00Z').toLocaleString('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' }));
      el.innerHTML = head('Where each month\'s load came from', SIM, 'Bars stack to the month\'s AC load. Labels: share met by solar + battery. Months with fewer than 20 simulated days are left out.');
      const traces = [
        { x: lab, y: M.map(m => m.inv / 1e3), name: 'Solar + battery', type: 'bar', marker: { color: COL.bat }, text: M.map(m => fmt(100 * m.inv / m.load, 0) + '%'), textposition: 'inside', insidetextanchor: 'end', textfont: { color: '#fff', size: 11 }, hovertemplate: '%{y:.1f} kWh<extra>Solar + battery</extra>' },
        { x: lab, y: M.map(m => m.grid / 1e3), name: 'Grid backup', type: 'bar', marker: { color: COL.grid }, hovertemplate: '%{y:.1f} kWh<extra>Grid</extra>' }];
      if (M.some(m => m.uns > 1)) traces.push({ x: lab, y: M.map(m => m.uns / 1e3), name: 'Unserved', type: 'bar', marker: { color: COL.loss }, hovertemplate: '%{y:.1f} kWh<extra>Unserved</extra>' });
      Plotly.newPlot(el.querySelector('.plot'), traces, base({ barmode: 'stack', bargap: .28, xaxis: ax(''), yaxis: ax('kWh per month') }), CFG);
    } else if (Y.tab === 'cal') {
      const days = r.days.filter(d => d.steps >= 0.95 * 86400 / r.dt);
      const first = days[0].d, dow0 = (new Date(first + 'T00:00:00Z').getUTCDay() + 6) % 7;
      const nW = Math.ceil((days.length + dow0) / 7), z = Array.from({ length: 7 }, () => Array(nW).fill(null)), txt = Array.from({ length: 7 }, () => Array(nW).fill(''));
      const xs = Array.from({ length: nW }, (_, w) => addDays(first, w * 7 - dow0));
      days.forEach((d, i) => { const k = i + dow0, w = Math.floor(k / 7), dw = k % 7; z[dw][w] = d.pv / 1e3; txt[dw][w] = `${d.d}<br>PV ${fmt(d.pv / 1e3, 2)} kWh · load met ${fmt(met(d), 0)}%<br>irradiation ${fmt(d.irr / 1e3, 2)} kWh/m²`; });
      el.innerHTML = head('Every day of the year: PV energy harvested', SIM, 'Each square is one day (columns are weeks, rows Mon–Sun). Click a day to open it in the Simulator at full one-minute detail.');
      const plot = el.querySelector('.plot');
      Plotly.newPlot(plot, [{ type: 'heatmap', z, x: xs, y: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], text: txt, hovertemplate: '%{text}<extra></extra>', xgap: 2, ygap: 2,
        colorscale: [[0, '#fdf1d6'], [0.5, '#f1b33c'], [1, '#b86e00']],
        colorbar: { thickness: 10, outlinewidth: 0, ticksuffix: ' kWh', tickfont: { size: 10 } } }],
        base({ margin: { l: 40, r: 10, t: 6, b: 34 }, xaxis: { type: 'date', tickformat: '%b', dtick: 'M1', showgrid: false }, yaxis: { autorange: 'reversed', showgrid: false } }), CFG);
      plot.on('plotly_click', ev => { const t = ev.points[0].text; const m = t && t.match(/^(\d{4}-\d{2}-\d{2})/); if (m) openDay(m[1]); });
    } else {
      const days = r.days.filter(d => d.steps >= 0.95 * 86400 / r.dt);
      el.innerHTML = head('Sunshine in, energy harvested', WX + SIM, 'Each dot is a day: tilted irradiation from Open-Meteo (x) against simulated PV harvest (y). Dots flatten out on the right when the battery is already full and the controller curtails.');
      Plotly.newPlot(el.querySelector('.plot'), [{ type: 'scatter', mode: 'markers', x: days.map(d => d.irr / 1e3), y: days.map(d => d.pv / 1e3), text: days.map(d => d.d),
        marker: { size: 8, color: days.map(d => d.curt / 1e3), colorscale: [[0, '#cfe6d9'], [1, '#d98a0b']], line: { color: '#fff', width: 1 }, colorbar: { title: { text: 'curtailed<br>kWh', font: { size: 10 } }, thickness: 10, outlinewidth: 0 } },
        hovertemplate: '%{text}<br>%{x:.2f} kWh/m² → %{y:.2f} kWh<extra></extra>' }],
        base({ xaxis: ax('Irradiation on the array (kWh/m² per day, weather data)'), yaxis: ax('PV harvested (kWh per day, simulated)') }), CFG);
    }
  }
  async function openDay(day) {
    $('#d-start').value = day; $('#d-end').value = day; location.hash = '#/simulate';
    try { await A.loadWeather(day, day); A.runSim(); } catch (e) { A.status(e.message, 'err'); }
  }
  function yearCsv() {
    const r = Y.res; if (!r) return;
    const lines = [`# GramGrid year view, ${r.start} to ${r.end}, Sulur. WX_ = Open-Meteo weather summed per local day; SIM_ = simulated (5-minute steps). Residual ${r.residual.toExponential(3)} Wh.`,
      'date,WX_irradiation_kwh_m2,WX_temp_max_c,SIM_pv_available_kwh,SIM_pv_harvested_kwh,SIM_curtailed_kwh,SIM_load_kwh,SIM_solar_served_kwh,SIM_grid_kwh,SIM_unserved_kwh,SIM_soc_min_pct,SIM_soc_max_pct'];
    r.days.forEach(d => lines.push([d.d, d.irr / 1e3, d.tmax, d.avail / 1e3, d.pv / 1e3, d.curt / 1e3, d.load / 1e3, d.inv / 1e3, d.grid / 1e3, d.uns / 1e3, d.socMin, d.socMax].map(A.csvCell).join(',')));
    A.download(`gramgrid_year_${r.start}_${r.end}.csv`, lines.join('\n'));
  }

  // ======================================================================= SCENARIOS
  const SC = { res: null };
  function scenarioList(P) {
    return [
      { id: 'base', name: 'Your design', note: `${P.pv.Ns} × ${P.pv.module.Pmp} Wp, ${P.battery.Ah} Ah, load × ${P.load.scale}`, over: {} },
      { id: 'eve', name: 'Evening grid outage', note: 'No grid from 18:00 to 22:00', over: { grid: { outageHours: '18-22' } } },
      { id: 'off', name: 'Grid down all day', note: 'Fully off-grid for the whole period', over: { grid: { available: false } } },
      { id: 'dust', name: 'Dusty panels', note: `Soiling ${Math.max(8, P.pv.soilingPct * 4)} % instead of ${P.pv.soilingPct} %`, over: { pv: { soilingPct: Math.max(8, P.pv.soilingPct * 4) } } },
      { id: 'load', name: 'Village load +50 %', note: `Load scale ${+(P.load.scale * 1.5).toFixed(2)}`, over: { load: { scale: P.load.scale * 1.5 } } },
      { id: 'halfbat', name: 'Half the battery', note: `${P.battery.Ah / 2} Ah instead of ${P.battery.Ah} Ah`, over: { battery: { Ah: P.battery.Ah / 2 } } },
      { id: 'more', name: 'One more module', note: `${P.pv.Ns + 1} modules in series`, over: { pv: { Ns: P.pv.Ns + 1 } } },
      { id: 'bigbat', name: 'Double the battery', note: `${P.battery.Ah * 2} Ah instead of ${P.battery.Ah} Ah`, over: { battery: { Ah: P.battery.Ah * 2 } } },
    ];
  }
  async function runScenarios() {
    const run = A.state.run; if (!run) return;
    const btn = $('#sc-run'); btn.disabled = true; btn.classList.add('busy');
    const weather = run.weatherRows.map(wx), list = scenarioList(A.state.params), out = [];
    for (let i = 0; i < list.length; i++) {
      prog('sc', i / list.length, `Simulating “${list[i].name}” (${i + 1} of ${list.length})`); await sleep();
      try { out.push(Object.assign({}, list[i], { r: GG.simulate(weather, GG.deepMerge(A.state.params, list[i].over)) })); } catch (e) { out.push(Object.assign({}, list[i], { err: e.message })); }
    }
    prog('sc', 1, 'Done'); progDone('sc');
    SC.res = { out, range: Object.assign({}, run.range) };
    btn.disabled = false; btn.classList.remove('busy');
    renderScenarios();
  }
  function renderScenarios() {
    const z = SC.res; if (!z) return;
    $('#sc-empty').hidden = true; $('#sc-out').hidden = false;
    const b = z.out[0].r.kpi;
    $('#sc-grid').innerHTML = z.out.map((s, i) => {
      if (s.err) return `<div class="scen" style="--i:${i}"><h4>${s.name}</h4><p>${s.note}</p><p class="fail">${s.err}</p></div>`;
      const k = s.r.kpi, d = k.solarFraction - b.solarFraction;
      const delta = s.id === 'base' ? '' : `<span class="delta ${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '+' : '−'}${fmt(Math.abs(d), 1)} pts</span>`;
      const uns = k.unservedKWh > 0.0005 ? ` class="fail"` : '';
      return `<div class="scen${s.id === 'base' ? ' base' : ''}" style="--i:${i}"><h4>${s.name}</h4><p>${s.note}</p>
        <div><span class="big">${fmt(k.solarFraction, 1)} %</span>${delta}<span class="muted small"> load met by solar</span></div>
        <div class="meter"><span style="width:${Math.max(0, Math.min(100, k.solarFraction))}%"></span></div>
        <div class="row"><span>Grid</span><b>${fmt(k.gridKWh, 2)} kWh</b></div>
        <div class="row"><span>Unserved</span><b${uns}>${fmt(k.unservedKWh, 2)} kWh</b></div>
        <div class="row"><span>PV harvested · curtailed</span><b>${fmt(k.pvYieldKWh, 2)} · ${fmt(s.r.energy.curtail / 1e3, 2)}</b></div></div>`;
    }).join('');
    if (!window.Plotly) return;
    const el = $('#sc-chart'); el.querySelectorAll('.js-plotly-plot').forEach(p => Plotly.purge(p));
    const ok = z.out.filter(s => s.r), names = ok.map(s => s.name);
    el.innerHTML = head('Where the load came from in each scenario', SIM, `Weather ${z.range.start} to ${z.range.end}. Bars stack to each scenario's AC load (kWh).`);
    const tr = [
      { y: names, x: ok.map(s => s.r.energy.invOut / 1e3), name: 'Solar + battery', type: 'bar', orientation: 'h', marker: { color: COL.bat }, hovertemplate: '%{x:.2f} kWh<extra>Solar + battery</extra>' },
      { y: names, x: ok.map(s => s.r.energy.grid / 1e3), name: 'Grid', type: 'bar', orientation: 'h', marker: { color: COL.grid }, hovertemplate: '%{x:.2f} kWh<extra>Grid</extra>' },
      { y: names, x: ok.map(s => s.r.energy.unserved / 1e3), name: 'Unserved', type: 'bar', orientation: 'h', marker: { color: COL.loss }, hovertemplate: '%{x:.2f} kWh<extra>Unserved</extra>' }];
    Plotly.newPlot(el.querySelector('.plot'), tr, base({ barmode: 'stack', bargap: .3, margin: { l: 150, r: 16, t: 10, b: 40 }, xaxis: ax('kWh'), yaxis: { autorange: 'reversed', automargin: true } }), CFG);
  }
  function scenarioReady() {
    const has = !!A.state.run; $('#sc-run').disabled = !has;
    if (!has) return;
    if (!SC.res) { $('#sc-empty h3').textContent = 'Ready to compare'; $('#sc-empty p').textContent = `Weather ${A.state.run.range.start} to ${A.state.run.range.end} is loaded. Press Run all scenarios.`; }
    else if (SC.res.range.start !== A.state.run.range.start || SC.res.range.end !== A.state.run.range.end) { SC.res = null; $('#sc-out').hidden = true; $('#sc-empty').hidden = false; scenarioReady(); }
  }

  // ======================================================================= LOAD PLANNER
  const LD_DEFAULT = [
    { n: 'LED bulb', w: 9, q: 4, m: 60, h: [5, 18, 19, 20, 21, 22] },
    { n: 'Ceiling fan', w: 70, q: 2, m: 60, h: [13, 14, 15, 21, 22, 23] },
    { n: 'Television', w: 60, q: 1, m: 60, h: [19, 20, 21] },
    { n: 'Refrigerator', w: 150, q: 1, m: 20, h: Array.from({ length: 24 }, (_, i) => i) },
    { n: 'Mixer grinder', w: 500, q: 1, m: 10, h: [7, 19] },
    { n: 'Water pump 0.5 HP', w: 370, q: 1, m: 30, h: [6] },
    { n: 'Phone charger', w: 10, q: 3, m: 60, h: [21, 22] },
    { n: 'Wi-Fi router', w: 10, q: 1, m: 60, h: Array.from({ length: 24 }, (_, i) => i) },
  ];
  const LD_COL = ['#d98a0b', '#2f6fd0', '#7a5ce0', '#00936a', '#d4553c', '#4f9a72', '#b08a1e', '#5f6a64', '#1e5a45', '#c2569b'];
  let LD = load();
  function load() { try { const s = JSON.parse(localStorage.getItem('gg-loads')); if (Array.isArray(s) && s.length) return s; } catch (e) { /* ignore */ } return JSON.parse(JSON.stringify(LD_DEFAULT)); }
  const saveLD = () => localStorage.setItem('gg-loads', JSON.stringify(LD));
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function profileOf(a) { const p = Array(24).fill(0); a.h.forEach(h => p[h] += a.w * a.q * a.m / 60); return p; }
  function renderLoadTable() {
    const mins = [60, 45, 30, 20, 15, 10, 5];
    $('#ld-table tbody').innerHTML = LD.map((a, i) => `<tr data-i="${i}">
      <td><input type="text" value="${esc(a.n)}" data-f="n" aria-label="Appliance name"></td>
      <td><input type="number" value="${a.w}" min="0" step="1" data-f="w" aria-label="Watts"></td>
      <td><input type="number" value="${a.q}" min="0" step="1" data-f="q" aria-label="Quantity"></td>
      <td><select data-f="m" aria-label="Minutes used per active hour">${mins.map(m => `<option value="${m}" ${m === a.m ? 'selected' : ''}>${m === 60 ? 'all hour' : m + ' min'}</option>`).join('')}</select></td>
      <td><div class="hours" role="group" aria-label="Hours on">${Array.from({ length: 24 }, (_, h) => `<button type="button" class="${a.h.includes(h) ? 'on' : ''}" data-h="${h}" aria-pressed="${a.h.includes(h)}" title="${String(h).padStart(2, '0')}:00–${String((h + 1) % 24).padStart(2, '0')}:00">${h}</button>`).join('')}</div></td>
      <td><button type="button" class="del" aria-label="Remove ${esc(a.n)}">×</button></td></tr>`).join('');
    $$('#ld-table tbody tr').forEach(tr => {
      const a = LD[+tr.dataset.i];
      tr.querySelectorAll('[data-f]').forEach(inp => inp.addEventListener('change', () => { const f = inp.dataset.f; a[f] = f === 'n' ? inp.value : Math.max(0, +inp.value || 0); saveLD(); renderLoadOut(); }));
      tr.querySelectorAll('[data-h]').forEach(b => b.addEventListener('click', () => { const h = +b.dataset.h, k = a.h.indexOf(h); if (k >= 0) a.h.splice(k, 1); else a.h.push(h); b.classList.toggle('on', k < 0); b.setAttribute('aria-pressed', k < 0); saveLD(); renderLoadOut(); }));
      tr.querySelector('.del').addEventListener('click', () => { LD.splice(+tr.dataset.i, 1); saveLD(); renderLoadTable(); renderLoadOut(); });
    });
  }
  function totalProfile() { const t = Array(24).fill(0); LD.forEach(a => profileOf(a).forEach((v, h) => t[h] += v)); return t; }
  function renderLoadOut() {
    const t = totalProfile(), kwh = t.reduce((s, v) => s + v, 0) / 1000, peak = Math.max(...t), ph = t.indexOf(peak), P = A.state.params, lim = P.inverter.Prated * P.inverter.PF;
    const night = t.filter((_, h) => h >= 18 || h < 6).reduce((s, v) => s + v, 0) / 1000;
    kpiTiles($('#ld-kpis'), [[fmt(kwh, 2) + ' kWh', 'Energy per day', fmt(kwh * 30, 0) + ' kWh a month'],
      [fmt(peak, 0) + ' W', 'Highest hourly average', `${String(ph).padStart(2, '0')}:00 · inverter limit ${fmt(lim, 0)} W`],
      [fmt(100 * night / Math.max(kwh, 1e-9), 0) + ' %', 'Used after dark (18–06 h)', fmt(night, 2) + ' kWh from the battery or grid']]);
    if (peak > lim) $('#ld-kpis .kpi:nth-child(2)').classList.add('warn');
    if (!window.Plotly) return;
    const el = $('#ld-chart'); el.querySelectorAll('.js-plotly-plot').forEach(p => Plotly.purge(p));
    el.innerHTML = head('Hourly load you built', '<span class="tag tag-sim">Your input</span>', 'Stacked by appliance (hourly average W). The line is the profile currently in your design.');
    const hrs = Array.from({ length: 24 }, (_, h) => h);
    const tr = LD.map((a, i) => ({ x: hrs, y: profileOf(a), name: a.n, type: 'bar', marker: { color: LD_COL[i % LD_COL.length] }, hovertemplate: '%{y:.0f} W<extra>' + esc(a.n) + '</extra>' }));
    tr.push({ x: hrs, y: P.load.profileW.map(v => v * P.load.scale), name: 'Design now', type: 'scatter', mode: 'lines', line: { color: COL.ink, width: 2, shape: 'hvh', dash: 'dot' }, hovertemplate: '%{y:.0f} W<extra>Design now</extra>' });
    Plotly.newPlot(el.querySelector('.plot'), tr, base({ barmode: 'stack', bargap: .15, showlegend: false, margin: { l: 50, r: 10, t: 6, b: 34 }, xaxis: ax('Hour of day', { dtick: 3 }), yaxis: ax('W') }), CFG);
  }
  function applyLoad() {
    const t = totalProfile();
    A.state.params.load.profileW = t.map(v => Math.round(v)); A.state.params.load.scale = 1; A.saveParams(); A.renderParams(); renderLoadOut();
    A.status(`Load profile applied: ${fmt(t.reduce((s, v) => s + v, 0) / 1000, 2)} kWh a day. ${A.state.rows.length ? 'Press Run to simulate it.' : 'Fetch weather and run to simulate it.'}`, 'ok');
  }

  // ======================================================================= wiring
  A.wireTabs('#yr-tabs', 'yt', k => { Y.tab = k; drawYear(); });
  $('#yr-run').onclick = runYear; $('#yr-csv').onclick = yearCsv;
  $('#sc-run').onclick = runScenarios;
  $('#ld-add').onclick = () => { LD.push({ n: 'New appliance', w: 50, q: 1, m: 60, h: [19, 20] }); saveLD(); renderLoadTable(); renderLoadOut(); const ins = $$('#ld-table input[type=text]'); ins[ins.length - 1].select(); };
  $('#ld-reset').onclick = () => { LD = JSON.parse(JSON.stringify(LD_DEFAULT)); saveLD(); renderLoadTable(); renderLoadOut(); };
  $('#ld-apply').onclick = applyLoad;
  document.addEventListener('gg:run', scenarioReady);
  document.addEventListener('gg:route', e => {
    if (e.detail === 'loads') { if (!$('#ld-table tbody').children.length) renderLoadTable(); setTimeout(renderLoadOut, 0); }
    if (e.detail === 'year' && Y.res) setTimeout(drawYear, 0);
    if (e.detail === 'scenarios') { scenarioReady(); if (SC.res) setTimeout(renderScenarios, 0); }
  });
  if ((location.hash || '').startsWith('#/loads')) { renderLoadTable(); renderLoadOut(); }
})();
