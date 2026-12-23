/* GramGrid UI: routing, parameters, weather retrieval, runs, exports. */
(function () {
  'use strict';
  const GG = window.GGEngine, V = window.GGValidation, CH = window.GGCharts, SCH = window.GGSchematic;
  const $ = s => document.querySelector(s), $$ = s => Array.from(document.querySelectorAll(s));
  const state = { params: loadParams(), rows: [], range: null, run: null, tab: 'wx', schIdx: 0, playing: null, server: false, valRows: null };

  // ---------------------------------------------------------------- parameters
  const FIELDS = [
    ['Site & array', [
      ['site.lat', 'Latitude', '°', 0.0001], ['site.lon', 'Longitude', '°', 0.0001], ['site.tilt', 'Array tilt', '°', 1], ['site.azimuth', 'Azimuth (0 = south)', '°', 1],
      ['pv.Ns', 'Modules in series', '', 1], ['pv.Np', 'Parallel strings', '', 1], ['pv.soilingPct', 'Soiling loss', '%', 0.5]]],
    ['PV module datasheet', [
      ['pv.module.Pmp', 'P_max (STC)', 'W', 1], ['pv.module.Vmp', 'V_mp', 'V', 0.1], ['pv.module.Imp', 'I_mp', 'A', 0.01],
      ['pv.module.Voc', 'V_oc', 'V', 0.1], ['pv.module.Isc', 'I_sc', 'A', 0.01], ['pv.module.kIpct', 'Isc temp. coeff.', '%/°C', 0.01],
      ['pv.module.kVpct', 'Voc temp. coeff.', '%/°C', 0.01], ['pv.module.Ncells', 'Cells in series', '', 1], ['pv.module.NOCT', 'NOCT', '°C', 1]]],
    ['MPPT', [['mppt.dV', 'P&O voltage step', 'V', 0.1], ['mppt.iterPerStep', 'Perturbations per step', '', 1]]],
    ['Buck converter', [
      ['buck.fsw', 'Switching frequency', 'kHz', 1, 1e-3], ['buck.L', 'Inductance', 'µH', 10, 1e6], ['buck.RL', 'Inductor resistance', 'mΩ', 1, 1e3],
      ['buck.Rds', 'MOSFET R_ds(on)', 'mΩ', 1, 1e3], ['buck.tSw', 'Switching time (rise+fall)', 'ns', 5, 1e9], ['buck.Pfix', 'Fixed loss (gate, control)', 'W', 0.1],
      ['buck.Dmax', 'Max duty cycle', '', 0.01], ['buck.Cin', 'Input capacitor', 'µF', 10, 1e6], ['buck.Cout', 'Output capacitor', 'µF', 10, 1e6]]],
    ['Battery & charge controller', [
      ['battery.Ncell', 'Cells in series', '', 1], ['battery.Ah', 'Capacity', 'Ah', 1], ['battery.R', 'Pack resistance', 'mΩ', 1, 1e3],
      ['battery.etaC', 'Coulombic efficiency', '', 0.001], ['battery.socInit', 'Initial SOC', '%', 1], ['battery.socMin', 'Low-voltage disconnect SOC', '%', 1],
      ['battery.socReconnect', 'Reconnect SOC', '%', 1], ['battery.socMax', 'Max SOC', '%', 1], ['battery.VcvCell', 'CV set-point per cell', 'V', 0.01],
      ['battery.VminCell', 'Min voltage per cell', 'V', 0.01], ['battery.cRateCh', 'Max charge C-rate', 'C', 0.05], ['battery.cRateDis', 'Max discharge C-rate', 'C', 0.05]]],
    ['Inverter', [
      ['inverter.Prated', 'Rating', 'VA', 50], ['inverter.Vac', 'AC voltage', 'V', 1], ['inverter.PF', 'Load power factor', '', 0.01],
      ['inverter.P0', 'No-load loss', 'W', 0.5], ['inverter.k1', 'Linear loss coeff.', '', 0.001], ['inverter.k2', 'Quadratic loss coeff.', '', 0.001]]],
    ['AC load & grid', 'load'],
    ['Savings & CO₂ (your inputs)', [['econ.tariff', 'Grid tariff', '₹/kWh', 0.1], ['econ.co2', 'Grid CO₂ factor (CEA 2023-24: 0.727)', 'kg/kWh', 0.001],
      ['econ.capexRs', 'System cost (0 = skip payback)', '₹', 1000]]],
    ['Simulation', [['sim.dtSec', 'Time step', 's', 10]]]
  ];
  const get = (o, p) => p.split('.').reduce((a, k) => a[k], o);
  const setp = (o, p, v) => { const ks = p.split('.'); const last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; };
  function loadParams() { try { const s = JSON.parse(localStorage.getItem('gg-params')); if (s) return GG.deepMerge(GG.DEFAULTS, s); } catch (e) { /* ignore */ } return GG.deepMerge(GG.DEFAULTS, {}); }
  function saveParams() { localStorage.setItem('gg-params', JSON.stringify(state.params)); }

  function renderParams() {
    const P = state.params, el = $('#params');
    el.innerHTML = FIELDS.map(([title, fields], gi) => {
      let body;
      if (fields === 'load') {
        body = `<div class="load-grid">${P.load.profileW.map((w, h) => `<label>${String(h).padStart(2, '0')}h<input type="number" data-load="${h}" value="${w}" step="10" min="0"></label>`).join('')}</div>
          <label for="p-load-scale">Load scale</label><input type="number" id="p-load-scale" data-p="load.scale" data-s="1" value="${P.load.scale}" step="0.05">
          <label for="p-grid-av">Grid available</label><input type="checkbox" id="p-grid-av" data-pb="grid.available" ${P.grid.available ? 'checked' : ''}>
          <label class="full" for="p-grid-out">Grid outage hours (e.g. 18-21, 6)</label><input class="full" id="p-grid-out" type="text" data-pt="grid.outageHours" value="${P.grid.outageHours}" style="text-align:left">
          <p class="note">Hourly average demand in watts (user-defined profile, not measured data).</p>`;
      } else {
        body = fields.map(([p, l, u, step, sc]) => `<label for="p-${p.replace(/\./g, '-')}">${l}${u ? ` <span class="muted">(${u})</span>` : ''}</label><input type="number" id="p-${p.replace(/\./g, '-')}" data-p="${p}" data-s="${sc || 1}" step="${step}" value="${+(get(P, p) * (sc || 1)).toPrecision(6)}">`).join('');
      }
      return `<details ${gi < 1 ? 'open' : ''}><summary>${title}</summary><div class="pgrid">${body}</div></details>`;
    }).join('') + `<div class="p-actions"><button class="btn btn-ghost sm" id="p-reset">Reset defaults</button></div>`;
    el.querySelectorAll('[data-p]').forEach(i => i.addEventListener('change', () => { setp(state.params, i.dataset.p, parseFloat(i.value) / parseFloat(i.dataset.s)); onParams(i.dataset.p); }));
    el.querySelectorAll('[data-load]').forEach(i => i.addEventListener('change', () => { state.params.load.profileW[+i.dataset.load] = Math.max(0, parseFloat(i.value) || 0); onParams(); }));
    el.querySelectorAll('[data-pb]').forEach(i => i.addEventListener('change', () => { setp(state.params, i.dataset.pb, i.checked); onParams(); }));
    el.querySelectorAll('[data-pt]').forEach(i => i.addEventListener('change', () => { setp(state.params, i.dataset.pt, i.value); onParams(); }));
    $('#p-reset').addEventListener('click', () => { state.params = GG.deepMerge(GG.DEFAULTS, {}); saveParams(); renderParams(); onParams('site'); });
  }
  function onParams(path) {
    saveParams();
    if (path && path.startsWith('site.')) { state.rows = []; $('#btn-run').disabled = true; status('Site or array orientation changed: fetch the weather again for this location.', ''); }
    if (state.run) status('Parameters changed. Press Run simulation to recompute with the same weather.', '');
  }

  // ---------------------------------------------------------------- helpers
  function status(msg, cls) { const s = $('#wx-status'); s.textContent = msg; s.title = msg; s.className = 'status-line ' + (cls || ''); if (cls === 'ok' || cls === 'err') toast(msg, cls); }
  function toast(msg, cls) {
    const box = $('#toasts'); if (!box) return; const t = document.createElement('div'); t.className = 'toast ' + (cls || ''); t.textContent = msg; box.appendChild(t);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, cls === 'err' ? 7000 : 4200);
  }
  const api = async (url, opts) => { const r = await fetch(url, opts); const j = await r.json().catch(() => ({ error: 'Bad response from server' })); if (!r.ok || j.error) throw new Error(j.error || r.statusText); return j; };
  const siteQ = () => { const s = state.params.site; return `lat=${s.lat}&lon=${s.lon}&tilt=${s.tilt}&azimuth=${s.azimuth}`; };
  const istDate = (offsetDays) => new Date(Date.now() + 19800e3 + offsetDays * 864e5).toISOString().slice(0, 10);
  const fmt = (v, d) => v == null || !isFinite(v) ? '–' : v.toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });
  function download(name, text) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const csvCell = v => { if (v == null) return ''; const s = typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(6)) : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

  // animated number roll-up (formats exactly like the final text; skipped for reduced motion)
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function countUp(el, value, digits, suffix) {
    const final = fmt(value, digits) + suffix;
    if (reduceMotion() || !isFinite(value)) { el.textContent = final; return; }
    const t0 = performance.now(), dur = 900;
    const tick = now => { const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = p < 1 ? fmt(value * e, digits) + suffix : final; if (p < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------------- weather
  async function fetchWeather() {
    const start = $('#d-start').value, end = $('#d-end').value;
    if (!start || !end) return status('Choose both dates.', 'err');
    $('#btn-fetch').disabled = true; $('#btn-fetch').classList.add('busy'); status('Contacting Open-Meteo…', 'busy');
    try {
      const f = await api(`/api/weather/fetch?${siteQ()}&start=${start}&end=${end}`);
      status(`Stored ${f.rows} hourly rows from the Open-Meteo ${f.source} API in SQLite. Loading them…`);
      await loadWeather(start, end, f);
    } catch (e) {
      status('Could not fetch weather: ' + e.message + '. Trying rows already stored in SQLite…', 'err');
      try { await loadWeather(start, end); } catch (e2) { status('Could not fetch weather: ' + e.message, 'err'); }
    } finally { $('#btn-fetch').disabled = false; $('#btn-fetch').classList.remove('busy'); }
  }
  async function loadWeather(start, end, fetchInfo) {
    const j = await api(`/api/weather?${siteQ()}&start=${start}&end=${end}`);
    state.rows = j.rows; state.range = { start, end };
    const missing = j.expected_rows - j.rows.length;
    if (j.rows.length < 2) { $('#btn-run').disabled = true; throw new Error('no stored weather rows for this range'); }
    const daySum = j.rows.reduce((s, r) => s + (r.gti_wm2 || 0), 0) / 1000;
    status(`${j.rows.length} hourly weather rows loaded from SQLite (${start} to ${end})${missing > 0 ? `, ${missing} hour(s) missing and bridged by interpolation` : ''}. ` +
      `Tilted irradiation in range: ${fmt(daySum, 2)} kWh/m². Fetched ${j.rows[j.rows.length - 1].fetched_at} UTC.` + (fetchInfo ? '' : ' (stored copy)'), 'ok');
    $('#btn-run').disabled = false;
    renderWeatherRows();
  }

  // ---------------------------------------------------------------- run
  function runSim() {
    if (state.rows.length < 2) return status('Load weather first.', 'err');
    const weather = state.rows.map(r => ({ ts: r.ts_utc, gti: r.gti_wm2, temp_c: r.temp_c, wind_ms: r.wind_ms }));
    const t = performance.now();
    let run;
    try { run = GG.simulate(weather, state.params); } catch (e) { return status('Simulation error: ' + e.message, 'err'); }
    run.runtimeMs = performance.now() - t; run.range = Object.assign({}, state.range); run.createdAt = new Date().toISOString();
    run.weatherRows = state.rows.slice();
    state.run = run; state.schIdx = run.ts.reduce((b, _, i) => run.series.pvP[i] > run.series.pvP[b] ? i : b, 0);
    status(`Simulated ${run.ts.length} steps of ${state.params.sim.dtSec} s in ${run.runtimeMs.toFixed(0)} ms. Energy residual ${run.balance.residual.toExponential(2)} Wh.`, 'ok');
    renderResults(); renderHome(); setupSchematic(); setupLab(); renderReport();
    document.dispatchEvent(new CustomEvent('gg:run'));
    $('#sz-run').disabled = false;
    if (state.sizing && (state.sizing.range.start !== run.range.start || state.sizing.range.end !== run.range.end)) { state.sizing = null; $('#sz-chart').innerHTML = '<div class="empty-chart muted">New weather loaded. Press Run sizing sweep to compare designs on it.</div>'; }
    if (state.server) api('/api/runs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ start: run.range.start, end: run.range.end, params: run.params, kpi: run.kpi, balance: run.balance }) }).catch(() => { });
  }

  function renderResults() {
    const r = state.run, k = r.kpi;
    $('#results-empty').hidden = true; $('#results').hidden = false;
    const tiles = [
      [fmt(k.pvYieldKWh, 2) + ' kWh', 'PV energy harvested'], [fmt(k.specificYield / Math.max(1, daysIn(r)), 2) + ' kWh/kWp·d', 'Specific yield per day'],
      [fmt(k.mpptEff, 2) + ' %', 'MPPT tracking efficiency'], [fmt(k.buckEff, 2) + ' %', 'Buck converter efficiency'],
      [fmt(k.invEff, 2) + ' %', 'Inverter efficiency'], [fmt(k.solarFraction, 1) + ' %', 'Load met by solar + battery'],
      [fmt(k.gridKWh, 2) + ' kWh', 'Grid backup energy'], [fmt(k.socMin, 1) + '–' + fmt(k.socMax, 1) + ' %', 'Battery SOC range']];
    if (k.unservedKWh > 0) tiles.push([fmt(k.unservedKWh, 2) + ' kWh', 'Unserved (grid outage)']);
    $('#kpis').innerHTML = tiles.map(([v, l], i) => `<div class="kpi${/Unserved/.test(l) ? ' warn' : ''}" style="--i:${i}"><div class="v">${v}</div><div class="l">${l}</div></div>`).join('');
    $('#kpis').classList.remove('in'); void $('#kpis').offsetWidth; $('#kpis').classList.add('in');
    $('#run-meta').textContent = `Run ${r.range.start} to ${r.range.end}, ${r.ts.length} steps, residual ${r.balance.residual.toExponential(1)} Wh`;
    drawTab();
  }
  const daysIn = r => (r.input.t1 - r.input.t0) / 86400;
  function drawTab() {
    const r = state.run, el = $('#chart-area'); if (!r) return;
    $$('#chart-tabs button').forEach(b => { const on = b.dataset.tab === state.tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
    if (window.Plotly && el.querySelector('.js-plotly-plot')) el.querySelectorAll('.js-plotly-plot').forEach(p => Plotly.purge(p));
    if (!window.Plotly) { el.innerHTML = '<div class="empty-chart">Plotly could not be loaded (no vendor/plotly.min.js and no internet).</div>'; return; }
    el.classList.remove('swap'); void el.offsetWidth; el.classList.add('swap');
    ({ wx: () => CH.weather(el, r, r.weatherRows), pv: () => CH.pv(el, r), buck: () => CH.buck(el, r), bat: () => CH.battery(el, r), flow: () => CH.flow(el, r),
       eff: () => CH.efficiency(el, r), bal: () => CH.balance(el, r), loss: () => CH.losses(el, r), econ: () => renderEcon(el, r), iv: () => CH.iv(el, r, state.schIdx) })[state.tab]();
  }

  // ---------------------------------------------------------------- savings & CO2 (from simulated energy x the user's tariff / CO2 factor)
  function econOf(r) {
    const P = r.params.econ, E = r.energy, days = Math.max(1 / 24, daysIn(r)), served = E.invOut / 1e3;
    const out = { served, perDay: served / days, savings: served * P.tariff, co2: served * P.co2, days };
    out.savingsDay = out.savings / days; out.co2Year = out.co2 / days * 365 / 1000;
    out.payback = P.capexRs > 0 && out.savingsDay > 0 ? P.capexRs / (out.savingsDay * 365) : null;
    return out;
  }
  function renderEcon(el, r) {
    const P = r.params.econ, x = econOf(r);
    const tile = (v, l, s) => `<div class="kpi econ"><div class="v">${v}</div><div class="l">${l}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`;
    el.innerHTML = `<div class="chart-head"><h3>Savings and CO₂ avoided</h3><span class="tag tag-sim">Simulated</span></div>
      <p class="chart-sub">Energy the inverter delivered to the load (so the grid did not have to) over ${fmt(x.days, 2)} day(s), priced at your tariff of ₹${P.tariff}/kWh and the grid CO₂ factor of ${P.co2} kg/kWh. Change these under "Savings &amp; CO₂" in the parameters.</p>
      <div class="kpis econ-grid">
        ${tile(fmt(x.served, 2) + ' kWh', 'Supplied by the solar system', fmt(x.perDay, 2) + ' kWh per day')}
        ${tile('₹' + fmt(x.savings, 0), 'Grid bill avoided', '₹' + fmt(x.savingsDay, 1) + ' per day')}
        ${tile(fmt(x.co2, 2) + ' kg', 'CO₂ avoided', fmt(x.co2Year, 2) + ' t per year at this rate')}
        ${tile(x.payback == null ? '–' : fmt(x.payback, 1) + ' yr', 'Simple payback', x.payback == null ? 'Enter a system cost to see this' : 'if every day is like this run')}
      </div>
      <p class="small muted">Yearly figures extrapolate this run's average day; a December day in Sulur is not a yearly average. Grid CO₂ factor source: CEA CO₂ Baseline Database v20 (FY 2023-24 weighted average, 0.727 tCO₂/MWh).</p>`;
  }

  // ---------------------------------------------------------------- CSV
  function csvTimeSeries() {
    const r = state.run, S = r.series, P = r.params, L = CH.localISO;
    const meta = [
      `# GramGrid 1 kW solar microgrid simulation - ${P.site.name} (${P.site.lat}, ${P.site.lon}), array tilt ${P.site.tilt} deg, azimuth ${P.site.azimuth} deg`,
      `# Exported ${new Date().toISOString()} | date range ${r.range.start} to ${r.range.end} | time step ${P.sim.dtSec} s | local time Asia/Kolkata`,
      `# Columns prefixed WX_ are weather input (Open-Meteo, interpolated to the time step). Columns prefixed SIM_ are simulated outputs.`,
      `# Energy balance residual over run: ${r.balance.residual.toExponential(3)} Wh`,
      `# Parameters: ${JSON.stringify(P)}`];
    const cols = [['timestamp_local', i => L(r.ts[i])], ['WX_gti_wm2', i => S.gti[i]], ['WX_temp_air_c', i => S.tamb[i]],
      ['SIM_temp_cell_c', i => S.tcell[i]], ['SIM_pv_available_mpp_w', i => S.pvAvail[i]], ['SIM_pv_power_w', i => S.pvP[i]], ['SIM_pv_voltage_v', i => S.pvV[i]], ['SIM_pv_current_a', i => S.pvI[i]],
      ['SIM_mppt_tracking_eff_pct', i => S.mpptEff[i]], ['SIM_curtailed_w', i => S.curtail[i]], ['SIM_duty_cycle', i => S.duty[i]], ['SIM_inductor_current_a', i => S.iL[i]],
      ['SIM_inductor_ripple_pp_a', i => S.ripple[i]], ['SIM_buck_eff_pct', i => S.buckEff[i]], ['SIM_buck_loss_w', i => S.buckLoss[i]], ['SIM_dc_bus_v', i => S.busV[i]],
      ['SIM_battery_power_w', i => S.batP[i]], ['SIM_battery_current_a', i => S.batI[i]], ['SIM_battery_ocv_v', i => S.batOCV[i]], ['SIM_battery_soc_pct', i => S.soc[i]],
      ['SIM_battery_loss_w', i => S.batLoss[i]], ['SIM_inverter_dc_in_w', i => S.invDC[i]], ['SIM_inverter_ac_out_w', i => S.invAC[i]], ['SIM_inverter_eff_pct', i => S.invEff[i]],
      ['SIM_inverter_loss_w', i => S.invLoss[i]], ['SIM_inverter_ac_current_a', i => S.iac[i]], ['SIM_ac_load_w', i => S.load[i]], ['SIM_grid_w', i => S.grid[i]],
      ['SIM_unserved_w', i => S.unserved[i]], ['SIM_mode', i => S.mode[i]]];
    const lines = meta.concat([cols.map(c => c[0]).join(',')]);
    for (let i = 0; i < r.ts.length; i++) lines.push(cols.map(c => csvCell(c[1](i))).join(','));
    download(`gramgrid_timeseries_${r.range.start}_${r.range.end}.csv`, lines.join('\n'));
  }
  function csvBalance() {
    const r = state.run, E = r.energy, B = r.balance;
    const rows = [['quantity', 'kWh', 'type'], ['PV available at MPP', E.pvAvail / 1e3, 'SIM'], ['MPPT tracking loss', E.mpptLoss / 1e3, 'SIM'], ['PV curtailed', E.curtail / 1e3, 'SIM'],
      ['PV harvested', E.pv / 1e3, 'SIM input'], ['Grid to load', E.grid / 1e3, 'SIM input'], ['Unserved', E.unserved / 1e3, 'SIM input'], ['AC load', E.load / 1e3, 'SIM output'],
      ['Buck losses', E.buckLoss / 1e3, 'SIM loss'], ['Battery ohmic losses', E.batLossR / 1e3, 'SIM loss'], ['Battery coulombic losses', E.batLossC / 1e3, 'SIM loss'],
      ['Inverter losses', E.invLoss / 1e3, 'SIM loss'], ['Battery stored energy change', E.dChem / 1e3, 'SIM storage'], ['Battery charged (terminal)', E.batCharge / 1e3, 'SIM'],
      ['Battery discharged (terminal)', E.batDischarge / 1e3, 'SIM'], ['Residual', B.residual / 1e3, 'check'],
      ['WX irradiation on array (kWh/m2)', r.input.eData / 1e3, 'WX']];
    download(`gramgrid_energy_balance_${r.range.start}_${r.range.end}.csv`, rows.map(x => x.map(csvCell).join(',')).join('\n'));
  }
  function csvWeather() {
    const rows = (state.run ? state.run.weatherRows : state.rows);
    const head = ['ts_utc', 'ts_local_hour_ending', 'gti_wm2', 'ghi_wm2', 'dni_wm2', 'dhi_wm2', 'temp_c', 'wind_ms', 'cloud_pct', 'source_api', 'fetched_at_utc'];
    const lines = ['# Weather data from Open-Meteo (https://open-meteo.com, CC BY 4.0) as stored in SQLite. Radiation = mean of preceding hour.', head.join(',')];
    rows.forEach(r => lines.push([r.ts_utc, r.ts_local, r.gti_wm2, r.ghi_wm2, r.dni_wm2, r.dhi_wm2, r.temp_c, r.wind_ms, r.cloud_pct, r.source_api, r.fetched_at].map(csvCell).join(',')));
    download(`gramgrid_weather_${(state.range || {}).start}_${(state.range || {}).end}.csv`, lines.join('\n'));
  }

  // ---------------------------------------------------------------- home & report
  function renderHome() {
    const r = state.run; if (!r) return;
    const k = r.kpi, E = r.energy, set = (s, v) => { const n = document.querySelector(`#home-stats [data-k="${s}"]`); if (n) n.textContent = v; };
    $$('#home-stats .stat-v').forEach(n => { n.classList.remove('pop'); void n.offsetWidth; n.classList.add('pop'); });
    const cu = (s, v, d, u) => { const n = document.querySelector(`#home-stats [data-k="${s}"]`); if (n) countUp(n, v, d, u); };
    cu('pv', k.pvYieldKWh, 2, ' kWh'); cu('sf', k.solarFraction, 1, '%'); cu('eff', k.mpptEff, 2, '%'); set('res', r.balance.residual.toExponential(1) + ' Wh');
    $('#home-stats-note').textContent = `From your run of ${r.range.start} to ${r.range.end} (Open-Meteo weather for Sulur).`;
    $('#hero-when').textContent = `${r.range.start} → ${r.range.end}`;
    $('#hf-pv').textContent = fmt(E.pv / 1e3, 2) + ' kWh'; $('#hf-load').textContent = fmt(E.load / 1e3, 2) + ' kWh';
    $('#hf-bat').textContent = (E.dChem >= 0 ? '+' : '') + fmt(E.dChem / 1e3, 2) + ' kWh'; $('#hf-grid').textContent = fmt(E.grid / 1e3, 2) + ' kWh';
    $('.hf-line.grid').classList.toggle('idle', E.grid < 1);
    $('#hero-note').textContent = 'Energy totals for the whole run. Battery shows net stored energy change.';
    $('#hf-replay').disabled = false;
  }
  function showTotals() {
    const E = state.run.energy;
    $('#hf-pv').textContent = fmt(E.pv / 1e3, 2) + ' kWh'; $('#hf-load').textContent = fmt(E.load / 1e3, 2) + ' kWh';
    $('#hf-bat').textContent = (E.dChem >= 0 ? '+' : '') + fmt(E.dChem / 1e3, 2) + ' kWh'; $('#hf-grid').textContent = fmt(E.grid / 1e3, 2) + ' kWh';
    $$('.hf-line').forEach(l => l.classList.remove('idle')); $('.hf-line.grid').classList.toggle('idle', E.grid < 1);
    $('#hf-clock').hidden = true; $('#hf-sky').hidden = true; $('#hf-replay').textContent = 'Replay the day';
    $('#hero-note').textContent = 'Energy totals for the whole run. Battery shows net stored energy change.';
  }
  function replayDay() {
    const r = state.run; if (!r) return;
    if (state.replay) { clearInterval(state.replay); state.replay = null; return showTotals(); }
    const S = r.series, n = r.ts.length, stride = Math.max(1, Math.round(n / 300)); let i = 0;
    $('#hf-clock').hidden = false; $('#hf-sky').hidden = false; $('#hf-replay').textContent = 'Stop replay';
    $('#hero-note').textContent = 'Replaying the simulated day: instantaneous power at each moment (W).';
    const step = () => {
      const w = v => fmt(v, 0) + ' W';
      $('#hf-pv').textContent = w(S.pvP[i]); $('#hf-load').textContent = w(S.load[i]);
      $('#hf-bat').textContent = (S.batP[i] >= 0 ? '+' : '−') + w(Math.abs(S.batP[i])); $('#hf-grid').textContent = w(S.grid[i]);
      $('.hf-line.pv').classList.toggle('idle', S.pvP[i] < 1); $('.hf-line.bat').classList.toggle('idle', Math.abs(S.batP[i]) < 1);
      $('.hf-line.bat').classList.toggle('rev', S.batP[i] > 0); $('.hf-line.grid').classList.toggle('idle', S.grid[i] < 1); $('.hf-line.load').classList.toggle('idle', S.invAC[i] < 1);
      $('#hf-time').textContent = CH.localISO(r.ts[i]).slice(5, 16); $('#hf-soc').textContent = fmt(S.soc[i], 1) + '% SOC';
      $('#hf-socbar').style.transform = `scaleX(${S.soc[i] / 100})`;
      { const hh = ((r.ts[i] + 19800) % 86400) / 3600, f = Math.min(1, Math.max(0, (hh - 6) / 12)), x = 20 + 380 * f, y = 62 - 4 * 50 * f * (1 - f);
        const sun = $('#sky-sun'); sun.setAttribute('cx', x.toFixed(1)); sun.setAttribute('cy', y.toFixed(1)); sun.style.opacity = (0.25 + 0.75 * Math.min(1, S.gti[i] / 900)).toFixed(2);
        $('#sky-gti').textContent = `Weather: ${fmt(S.gti[i], 0)} W/m²`; }
      i += stride; if (i >= n) { clearInterval(state.replay); state.replay = null; showTotals(); }
    };
    step(); state.replay = setInterval(step, 50);
  }
  function renderReport() {
    const r = state.run, el = $('#report'); if (!r) return;
    const P = r.params, k = r.kpi, E = r.energy, B = r.balance, kw = v => fmt(v / 1e3, 3);
    const comp = V.componentTests(P), sys = V.runTests(r), all = comp.concat(sys), passN = all.filter(t => t.pass).length;
    el.innerHTML = `<p class="eyebrow">Simulation report</p><h2>1 kW solar microgrid, ${P.site.name}</h2>
      <p class="muted">Period ${r.range.start} to ${r.range.end}, generated ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST. <button class="btn btn-ghost sm" onclick="window.print()">Print / save as PDF</button></p>
      <h3>1. System configuration</h3><table>
      <tr><th>PV array</th><td>${P.pv.Ns} × ${P.pv.module.Pmp} Wp in series × ${P.pv.Np} string(s) = ${fmt(r.pvRatedW, 0)} Wp; tilt ${P.site.tilt}°, azimuth ${P.site.azimuth}° (south)</td></tr>
      <tr><th>Single-diode parameters</th><td>R<sub>s</sub> = ${fmt(r.pvParams.Rs, 4)} Ω, R<sub>sh</sub> = ${fmt(r.pvParams.Rsh, 1)} Ω, n = ${fmt(r.pvParams.n, 3)}, I<sub>0</sub> = ${r.pvParams.I0.toExponential(3)} A (per module)</td></tr>
      <tr><th>MPPT</th><td>Perturb &amp; observe, ΔV = ${P.mppt.dV} V, ${P.mppt.iterPerStep} perturbations per ${P.sim.dtSec} s step</td></tr>
      <tr><th>Buck converter</th><td>Synchronous, f<sub>sw</sub> = ${P.buck.fsw / 1e3} kHz, L = ${P.buck.L * 1e6} µH, R<sub>ds</sub> = ${P.buck.Rds * 1e3} mΩ, R<sub>L</sub> = ${P.buck.RL * 1e3} mΩ</td></tr>
      <tr><th>Battery</th><td>LiFePO4 ${P.battery.Ncell}S, ${P.battery.Ah} Ah (${fmt(P.battery.Ncell * 3.2 * P.battery.Ah / 1e3, 2)} kWh nominal), R = ${P.battery.R * 1e3} mΩ, SOC ${P.battery.socMin}–${P.battery.socMax}%</td></tr>
      <tr><th>Inverter</th><td>${P.inverter.Prated} VA, ${P.inverter.Vac} V ${P.inverter.f} Hz, PF ${P.inverter.PF}</td></tr>
      <tr><th>Load / grid</th><td>${fmt(E.load / 1e3, 2)} kWh demand over the run (user-defined profile × ${P.load.scale}); grid ${P.grid.available ? 'available' : 'unavailable'}${P.grid.outageHours ? ', outage hours ' + P.grid.outageHours : ''}</td></tr></table>
      <h3>2. Weather input (Open-Meteo, stored in SQLite)</h3>
      <p>${r.weatherRows.length} hourly rows; plane-of-array irradiation ${fmt(r.input.eData / 1e3, 3)} kWh/m²; air temperature ${fmt(r.weatherRows.reduce((a, x) => Math.min(a, x.temp_c), Infinity), 1)} to ${fmt(r.weatherRows.reduce((a, x) => Math.max(a, x.temp_c), -Infinity), 1)} °C. Source API: ${[...new Set(r.weatherRows.map(x => x.source_api))].join(', ')}.</p>
      <h3>3. Simulated results</h3><table>
      <tr><td>PV energy available at MPP</td><td class="n">${kw(E.pvAvail)} kWh</td></tr><tr><td>PV energy harvested</td><td class="n">${kw(E.pv)} kWh</td></tr>
      <tr><td>Curtailed (battery full or limited)</td><td class="n">${kw(E.curtail)} kWh</td></tr><tr><td>MPPT tracking efficiency</td><td class="n">${fmt(k.mpptEff, 2)} %</td></tr>
      <tr><td>Buck converter efficiency (energy-weighted)</td><td class="n">${fmt(k.buckEff, 2)} %</td></tr><tr><td>Inverter efficiency (energy-weighted)</td><td class="n">${fmt(k.invEff, 2)} %</td></tr>
      <tr><td>AC load served by inverter</td><td class="n">${kw(E.invOut)} kWh (${fmt(k.solarFraction, 1)} %)</td></tr><tr><td>Grid backup energy</td><td class="n">${kw(E.grid)} kWh</td></tr>
      <tr><td>Unserved energy</td><td class="n">${kw(E.unserved)} kWh</td></tr><tr><td>Battery SOC start → end (min–max)</td><td class="n">${fmt(r.battery.soc0, 1)} → ${fmt(r.battery.socEnd, 1)} % (${fmt(k.socMin, 1)}–${fmt(k.socMax, 1)})</td></tr></table>
      <h3>4. Energy balance</h3><table>
      <tr><td>Inputs: PV + grid + unserved</td><td class="n">${kw(B.inputs)} kWh</td></tr><tr><td>Output: AC load</td><td class="n">${kw(B.outputs)} kWh</td></tr>
      <tr><td>Losses: buck + battery + inverter</td><td class="n">${kw(B.losses)} kWh</td></tr><tr><td>Battery stored energy change</td><td class="n">${kw(B.storage)} kWh</td></tr>
      <tr><th>Residual</th><th class="n">${B.residual.toExponential(3)} Wh</th></tr></table>
      <h3>Savings and CO₂ (from your tariff and CO₂ inputs)</h3>${(() => { const x = econOf(r); return `<table><tr><td>Energy supplied by the solar system</td><td class="n">${fmt(x.served, 3)} kWh</td></tr><tr><td>Grid bill avoided at ₹${P.econ.tariff}/kWh</td><td class="n">₹${fmt(x.savings, 0)}</td></tr><tr><td>CO₂ avoided at ${P.econ.co2} kg/kWh</td><td class="n">${fmt(x.co2, 2)} kg</td></tr>${x.payback == null ? '' : `<tr><td>Simple payback (extrapolated)</td><td class="n">${fmt(x.payback, 1)} years</td></tr>`}</table>`; })()}
      <h3>5. Validation</h3><p>${passN} of ${all.length} checks passed.</p><table><tr><th>Check</th><th>Model</th><th>Reference</th><th>Result</th></tr>
      ${all.map(t => `<tr><td>${t.name}</td><td class="n">${typeof t.got === 'number' ? +t.got.toPrecision(6) : t.got} ${t.unit}</td><td class="n">${typeof t.ref === 'number' ? +t.ref.toPrecision(6) : t.ref}</td><td>${t.pass ? 'Pass' : 'FAIL'}</td></tr>`).join('')}</table>
      <p class="small muted">Weather data by Open-Meteo.com (CC BY 4.0). All other figures computed by the GramGrid engine; see the Method page for models and limitations.</p>`;
  }

  // ---------------------------------------------------------------- schematic
  function setupSchematic() {
    const el = $('#schematic'); SCH.mount(el);
    const r = state.run, sl = $('#sch-t');
    if (!r) return;
    sl.max = r.ts.length - 1; sl.value = state.schIdx;
    const upd = () => { state.schIdx = +sl.value; $('#sch-time').textContent = CH.localISO(r.ts[state.schIdx]); SCH.update(el, r, state.schIdx); };
    sl.oninput = upd; upd();
    $('#sch-note').textContent = 'Values are from your latest run at the selected minute. Arrow direction shows the sign of each power flow.';
    $('#sch-play').onclick = () => {
      if (state.playing) { clearInterval(state.playing); state.playing = null; $('#sch-play').textContent = '▶ Play day'; return; }
      $('#sch-play').textContent = '❚❚ Pause';
      const stride = Math.max(1, Math.round(r.ts.length / 400));
      state.playing = setInterval(() => { sl.value = (+sl.value + stride) % r.ts.length; upd(); }, 60);
    };
  }

  // ---------------------------------------------------------------- converter lab
  function setupLab() {
    const r = state.run, sel = $('#lab-time');
    if (!r) return;
    const opts = ['<option value="">Custom values</option>'];
    for (let i = 0; i < r.ts.length; i += Math.max(1, Math.round(900 / r.params.sim.dtSec))) if (r.series.pvP[i] > 50) opts.push(`<option value="${i}">${CH.localISO(r.ts[i])} · ${r.series.pvP[i].toFixed(0)} W</option>`);
    sel.innerHTML = opts.join('');
    sel.onchange = () => {
      if (sel.value === '') return; const i = +sel.value, S = r.series;
      $('#lab-g').value = S.gti[i].toFixed(0); $('#lab-t').value = S.tamb[i].toFixed(1); $('#lab-soc').value = S.soc[i].toFixed(1); $('#lab-inv').value = S.invDC[i].toFixed(0);
    };
  }
  function runLab() {
    const g = +$('#lab-g').value, t = +$('#lab-t').value, soc = +$('#lab-soc').value, inv = +$('#lab-inv').value;
    if (!(g > 0)) return;
    const res = GG.simulateBuckSwitching({ params: state.params, G: g, Tamb: t, soc, PinvDC: inv, periods: 1200, coldStart: $('#lab-cold').checked });
    const a = res.averaged, pct = (x, y) => (100 * (x - y) / y).toFixed(2) + ' %';
    $('#lab-summary').innerHTML = `<table class="bal-table">
      <tr><td>True MPP</td><td>${res.mpp.V.toFixed(2)} V · ${res.mpp.P.toFixed(1)} W</td></tr>
      <tr><td>PV voltage (mean, last 200 periods)</td><td>${res.avgVpv.toFixed(2)} V</td></tr>
      <tr><td>Duty cycle (PI loop)</td><td>${res.D.toFixed(4)} · averaged model ${a.D.toFixed(4)}</td></tr>
      <tr><td>Mean inductor current</td><td>${res.avgIL.toFixed(3)} A · averaged ${a.IL.toFixed(3)} A (${pct(res.avgIL, a.IL)})</td></tr>
      <tr><td>Ripple p-p</td><td>${res.rippleSim.toFixed(3)} A · formula ${res.rippleTheory.toFixed(3)} A</td></tr>
      <tr><td>Output voltage (mean)</td><td>${res.avgVo.toFixed(3)} V</td></tr>
      <tr><td>Input / output power</td><td>${res.pin.toFixed(1)} W / ${res.pout.toFixed(1)} W</td></tr></table>
      <p class="small muted">Switching loss and fixed loss are not part of the waveform model; the averaged comparison uses conduction losses only.</p>`;
    CH.switching($('#lab-chart'), res);
  }

  // ---------------------------------------------------------------- validation page
  function runValidation() {
    const comp = V.componentTests(state.params), sys = V.runTests(state.run), all = comp.concat(sys);
    state.valRows = all;
    const pass = all.filter(t => t.pass).length;
    $('#val-n').textContent = `${pass}/${all.length}`;
    $('#val-ring').style.strokeDashoffset = (314.16 * (1 - pass / all.length)).toFixed(1);
    $('#val-ring').style.stroke = pass === all.length ? 'var(--s-bat)' : 'var(--coral)';
    $('#val-summary p').innerHTML = (pass === all.length ? 'All checks passed.' : `${all.length - pass} check(s) failed.`) + (state.run ? '' : '<br>Run a simulation to add the whole-system checks.');
    const num = v => typeof v === 'number' ? (Math.abs(v) < 1e-3 && v !== 0 ? v.toExponential(2) : (+v.toPrecision(6)).toString()) : v;
    $('#val-table tbody').innerHTML = all.map(t => `<tr><td>${t.group}</td><td>${t.name}<div class="small muted">${t.note || ''}</div></td><td class="mono">${num(t.got)} ${t.unit}</td><td class="mono">${num(t.ref)}</td>
      <td class="mono">${t.errPct == null ? '–' : t.errPct.toFixed(3) + ' %'}</td><td>${t.tol}</td><td class="${t.pass ? 'pass' : 'fail'}">${t.pass ? '✓ Pass' : '✗ Fail'}</td></tr>`).join('');
    $('#val-csv').disabled = false;
  }
  function csvValidation() {
    const lines = ['group,check,model,reference,error_pct,tolerance,result'].concat(state.valRows.map(t => [t.group, t.name, t.got, t.ref, t.errPct, t.tol, t.pass ? 'pass' : 'fail'].map(csvCell).join(',')));
    download('gramgrid_validation.csv', lines.join('\n'));
  }

  // ---------------------------------------------------------------- weather data page
  async function renderWeatherPage() {
    if (!state.server) return;
    try {
      const j = await api('/api/weather/coverage');
      $('#wx-days tbody').innerHTML = j.days.length ? j.days.map(d => `<tr><td class="mono">${d.day}</td><td>${d.hours}</td><td>${d.source_api}</td><td class="mono small">${d.fetched_at}</td>
        <td><button class="btn btn-ghost sm" data-day="${d.day}">Load</button></td></tr>`).join('') : '<tr><td colspan="5" class="muted">Nothing stored yet. Use the simulator to fetch a date range.</td></tr>';
      $$('#wx-days [data-day]').forEach(b => b.onclick = async () => { $('#d-start').value = b.dataset.day; $('#d-end').value = b.dataset.day; location.hash = '#/simulate'; try { await loadWeather(b.dataset.day, b.dataset.day); } catch (e) { status(e.message, 'err'); } });
      $('#wx-log tbody').innerHTML = j.log.map(l => `<tr><td class="mono small">${l.fetched_at}</td><td class="mono small">${l.start_date} → ${l.end_date}</td><td>${l.rows}</td><td class="small">${l.status}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No fetches yet.</td></tr>';
    } catch (e) { $('#wx-days tbody').innerHTML = `<tr><td colspan="5">${e.message}</td></tr>`; }
    renderWeatherRows();
  }
  function renderWeatherRows() {
    const rows = state.rows; const n = (v, d) => v == null ? '–' : (+v).toFixed(d);
    $('#wx-rows-note').textContent = rows.length ? `(${rows.length} rows, ${state.range.start} → ${state.range.end})` : '(none loaded)';
    $('#wx-rows tbody').innerHTML = rows.map(r => `<tr><td>${r.ts_local.replace('T', ' ').slice(0, 16)}</td><td>${n(r.gti_wm2, 1)}</td><td>${n(r.ghi_wm2, 1)}</td><td>${n(r.dni_wm2, 1)}</td><td>${n(r.dhi_wm2, 1)}</td><td>${n(r.temp_c, 1)}</td><td>${n(r.wind_ms, 1)}</td><td>${n(r.cloud_pct, 0)}</td><td>${r.source_api}</td></tr>`).join('');
  }


  // ---------------------------------------------------------------- hero: live PV model demo
  function setupSunDemo() {
    const W = 440, H = 250, x0 = 44, x1 = 420, y0 = 228, y1 = 18;
    const grid = $('#sun-grid');
    grid.innerHTML = [0, 1, 2, 3, 4].map(k => `<line x1="${x0}" x2="${x1}" y1="${y0 - k * (y0 - y1) / 4}" y2="${y0 - k * (y0 - y1) / 4}"/>`).join('');
    $('#sun-rays').innerHTML = Array.from({ length: 8 }, (_, k) => { const a = k * Math.PI / 4; return `<line x1="${22 * Math.cos(a)}" y1="${22 * Math.sin(a)}" x2="${29 * Math.cos(a)}" y2="${29 * Math.sin(a)}"/>`; }).join('');
    const draw = () => {
      const P = state.params, pv = new GG.PVArray(P.pv);
      const G = +$('#sun-g').value, Ta = +$('#sun-t').value, Tc = pv.cellTemp(G, Ta);
      const s = pv.state(G, Tc), cv = pv.curve(s, 90), m = pv.mpp(s);
      const vMax = P.pv.module.Voc * P.pv.Ns * 1.08, pMax = P.pv.module.Pmp * P.pv.Ns * P.pv.Np * 1.15, iMax = P.pv.module.Isc * P.pv.Np * 1.25;
      const X = v => x0 + (x1 - x0) * v / vMax, Y = p => y0 - (y0 - y1) * p / pMax, YI = i => y0 - (y0 - y1) * i / iMax;
      let d = `M${X(0)} ${y0}`; cv.V.forEach((v, k) => d += ` L${X(v).toFixed(1)} ${Y(cv.P[k]).toFixed(1)}`); d += ` L${X(cv.V[cv.V.length - 1])} ${y0}Z`;
      $('#sun-pv').setAttribute('d', d);
      $('#sun-iv').setAttribute('d', cv.V.map((v, k) => (k ? 'L' : 'M') + X(v).toFixed(1) + ' ' + YI(cv.I[k]).toFixed(1)).join(' '));
      $('#sun-mpp').setAttribute('cx', X(m.V)); $('#sun-mpp').setAttribute('cy', Y(m.P));
      const l = $('#sun-mpp-v'); l.setAttribute('x1', X(m.V)); l.setAttribute('x2', X(m.V)); l.setAttribute('y1', Y(m.P)); l.setAttribute('y2', y0);
      $('#sun-voc').textContent = `Voc ${m.Voc.toFixed(0)} V`;
      const sc = 0.55 + 0.6 * G / 1100; $('#sun-icon').setAttribute('transform', `translate(395,${40 + (1 - G / 1100) * 30}) scale(${sc.toFixed(2)})`);
      $('#sun-g-o').textContent = G + ' W/m²'; $('#sun-t-o').textContent = Ta + ' °C';
      $('#sun-p').textContent = m.P.toFixed(0) + ' W'; $('#sun-v').textContent = m.V.toFixed(1) + ' V'; $('#sun-tc').textContent = Tc.toFixed(1) + ' °C';
      const bk = GG.buckAveraged(P.buck, m.V, m.P, 52); $('#sun-d').textContent = bk.on ? bk.D.toFixed(3) : 'off';
    };
    let raf = 0; const sched = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); };
    $('#sun-g').addEventListener('input', sched); $('#sun-t').addEventListener('input', sched);
    draw();
  }

  // ---------------------------------------------------------------- one-click live demo (real weather, nothing pre-recorded)
  async function runDemo() {
    const btn = this && this.tagName === 'BUTTON' ? this : $('#btn-demo'), note = $('#demo-note');
    if (!state.server) { note.textContent = 'The local server is not running, so weather cannot be fetched. Start run_gramgrid.bat first.'; return; }
    const day = istDate(-1);
    btn.disabled = true; btn.classList.add('busy'); note.textContent = `Fetching Open-Meteo weather for ${day}…`;
    $('#d-start').value = day; $('#d-end').value = day;
    try {
      let info = null;
      try { info = await api(`/api/weather/fetch?${siteQ()}&start=${day}&end=${day}`); } catch (e) { note.textContent = 'Fetch failed (' + e.message + '), trying rows already in SQLite…'; }
      await loadWeather(day, day, info);
      note.textContent = 'Weather loaded. Running the simulation…';
      runSim();
      if (!state.run) throw new Error('simulation did not run');
      note.textContent = `Done: ${state.run.ts.length} one-minute steps simulated for ${day}. Open the Simulator for every chart.`;
      if (location.hash && location.hash !== '#/home') location.hash = '#/home';
      setTimeout(() => { if (!state.replay) replayDay(); }, 600);
    } catch (e) { note.textContent = 'Demo could not run: ' + e.message; }
    finally { btn.disabled = false; btn.classList.remove('busy'); }
  }

  // ---------------------------------------------------------------- scroll reveal (content stays visible without JS / with reduced motion)
  function setupReveal() {
    if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    document.documentElement.classList.add('js-motion');
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
    $$('.reveal, .reveal-group').forEach(el => io.observe(el));
  }
  function setupTabKeys() {
    const tabs = $$('#chart-tabs button');
    $('#chart-tabs').addEventListener('keydown', e => {
      const i = tabs.indexOf(document.activeElement); if (i < 0) return;
      let j = null;
      if (e.key === 'ArrowRight') j = (i + 1) % tabs.length; else if (e.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') j = 0; else if (e.key === 'End') j = tabs.length - 1;
      if (j == null) return; e.preventDefault(); state.tab = tabs[j].dataset.tab; drawTab(); tabs[j].focus();
    });
  }

  // ---------------------------------------------------------------- sizing explorer (every cell = one full simulation)
  const SZ_AH = [25, 50, 75, 100, 150], SZ_NS = [2, 3, 4];
  const SZ_METRIC = {
    sf: { label: 'Load met by solar + battery %', get: r => r.kpi.solarFraction, d: 1, higher: true },
    grid: { label: 'Grid backup energy kWh', get: r => r.kpi.gridKWh, d: 2, higher: false },
    curt: { label: 'PV energy curtailed kWh', get: r => r.energy.curtail / 1e3, d: 2, higher: false },
    socEnd: { label: 'Battery SOC at end %', get: r => r.battery.socEnd, d: 1, higher: true }
  };
  async function runSizing() {
    const base = state.run; if (!base) return;
    const weather = base.weatherRows.map(r => ({ ts: r.ts_utc, gti: r.gti_wm2, temp_c: r.temp_c, wind_ms: r.wind_ms }));
    const btn = $('#sz-run'), bar = $('#sz-bar'), prog = $('#sz-progress');
    btn.disabled = true; btn.classList.add('busy'); prog.hidden = false;
    const total = SZ_AH.length * SZ_NS.length, out = []; let n = 0;
    for (const ns of SZ_NS) {
      const row = [];
      for (const ah of SZ_AH) {
        const p = GG.deepMerge(state.params, { battery: { Ah: ah }, pv: { Ns: ns } });
        try { row.push(GG.simulate(weather, p)); } catch (e) { row.push(null); }
        n++; bar.style.transform = `scaleX(${n / total})`;
        await new Promise(res => setTimeout(res, 0));   // keep the page responsive
      }
      out.push(row);
    }
    state.sizing = { out, range: Object.assign({}, base.range) };
    btn.disabled = false; btn.classList.remove('busy'); setTimeout(() => { prog.hidden = true; bar.style.transform = 'scaleX(0)'; }, 400);
    drawSizing();
  }
  function drawSizing() {
    const z = state.sizing; if (!z || !window.Plotly) return;
    const m = SZ_METRIC[$('#sz-metric').value], el = $('#sz-chart');
    const vals = z.out.map(row => row.map(r => r ? m.get(r) : null));
    const mod = state.params.pv.module.Pmp, np = state.params.pv.Np;
    const y = SZ_NS.map(ns => `${ns} × ${mod} Wp (${(ns * mod * np / 1000).toFixed(2)} kWp)`), x = SZ_AH.map(a => `${a} Ah`);
    el.innerHTML = `<div class="chart-head"><h3>${m.label}</h3><span class="tag tag-sim">Simulated</span></div>
      <p class="chart-sub">Weather ${z.range.start} to ${z.range.end}. Rows: modules in series. Columns: battery capacity (${state.params.battery.Ncell}S LiFePO4). Darker = more.</p><div class="plot"></div><div class="sz-best"></div>`;
    const flat = []; vals.forEach((row, i) => row.forEach((v, j) => { if (v != null) flat.push({ v, i, j }); }));
    Plotly.newPlot(el.querySelector('.plot'), [{
      type: 'heatmap', z: vals, x, y, colorscale: [[0, '#eef5f0'], [0.5, '#4f9a72'], [1, '#143f30']], xgap: 3, ygap: 3,
      text: vals.map(row => row.map(v => v == null ? '–' : fmt(v, m.d))), texttemplate: '%{text}', textfont: { family: 'JetBrains Mono, monospace', size: 13 },
      hovertemplate: '%{y}<br>%{x}<br>' + m.label + ': %{text}<extra>click to load</extra>', colorbar: { thickness: 10, outlinewidth: 0, tickfont: { size: 11 } }
    }], { paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)', font: { family: 'Inter, system-ui, sans-serif', size: 12, color: '#36413b' },
      margin: { l: 150, r: 10, t: 10, b: 40 }, xaxis: { title: { text: 'Battery capacity' } }, yaxis: { automargin: true } },
      { displaylogo: false, responsive: true });
    el.querySelector('.plot').on('plotly_click', ev => {
      const pt = ev.points[0], ns = SZ_NS[y.indexOf(pt.y)], ah = SZ_AH[x.indexOf(pt.x)];
      state.params.battery.Ah = ah; state.params.pv.Ns = ns; saveParams(); renderParams();
      location.hash = '#/simulate'; setTimeout(runSim, 50);
    });
    const best = flat.slice().sort((a, b) => m.higher ? b.v - a.v : a.v - b.v)[0];
    el.querySelector('.sz-best').innerHTML = best ? `<span class="pill">Best ${fmt(best.v, m.d)}, smallest design that reaches it: ${SZ_NS[best.i]} modules, ${SZ_AH[best.j]} Ah</span>
      <span class="pill">Current design: ${state.params.pv.Ns} modules, ${state.params.battery.Ah} Ah</span>` : '';
  }


  // ---------------------------------------------------------------- live digital twin (today, Open-Meteo model data -> simulation -> current minute)
  const live = { run: null, rows: null, timer: null, fetchedAt: 0 };
  async function liveFetch() {
    const day = istDate(0);
    $('#lv-status').textContent = `Fetching today's Open-Meteo data for Sulur (${day})…`;
    try { await api(`/api/weather/fetch?${siteQ()}&start=${day}&end=${day}`); } catch (e) { $('#lv-status').textContent = 'Fetch failed (' + e.message + '), using rows already stored…'; }
    const j = await api(`/api/weather?${siteQ()}&start=${day}&end=${day}`);
    if (j.rows.length < 2) throw new Error('no weather rows for today');
    live.rows = j.rows; live.fetchedAt = Date.now();
    live.run = GG.simulate(j.rows.map(r => ({ ts: r.ts_utc, gti: r.gti_wm2, temp_c: r.temp_c, wind_ms: r.wind_ms })), state.params);
    $('#lv-status').textContent = `Simulated today (${live.run.ts.length} minutes) from ${j.rows.length} hourly Open-Meteo rows fetched ${j.rows[j.rows.length - 1].fetched_at} UTC. Energy residual ${live.run.balance.residual.toExponential(1)} Wh.`;
    $('#lv-status').className = 'note-line ok';
  }
  function liveTick() {
    const r = live.run; if (!r) return;
    const now = Date.now() / 1000, S = r.series;
    let i = r.ts.findIndex(t => t > now) - 1; if (i < 0) i = now < r.ts[0] ? 0 : r.ts.length - 1;
    $('#lv-clock').textContent = new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }) + ' IST';
    const w = v => fmt(v, 0) + ' W';
    $('#lv-pv').textContent = w(S.pvP[i]); $('#lv-pvs').textContent = `${fmt(S.pvV[i], 1)} V · ${fmt(S.pvI[i], 2)} A · D = ${fmt(S.duty[i], 3)}`;
    $('#lv-soc').textContent = fmt(S.soc[i], 1) + '%';
    $('#lv-ring').style.strokeDashoffset = (314.16 * (1 - S.soc[i] / 100)).toFixed(1);
    $('#lv-bats').textContent = S.batP[i] > 0.5 ? `charging ${w(S.batP[i])}` : S.batP[i] < -0.5 ? `discharging ${w(-S.batP[i])}` : 'idle';
    $('#lv-load').textContent = w(S.load[i]); $('#lv-loads').textContent = `inverter ${w(S.invAC[i])} · η ${S.invEff[i] == null ? '–' : fmt(S.invEff[i], 1) + '%'}`;
    $('#lv-grid-v').textContent = w(S.grid[i]); $('#lv-mode').textContent = S.mode[i];
    $('#lv-gti').textContent = fmt(S.gti[i], 0) + ' W/m²'; $('#lv-temp').textContent = `${fmt(S.tamb[i], 1)} °C air · cell ${fmt(S.tcell[i], 1)} °C`;
    let epv = 0, eload = 0; for (let k = 0; k <= i; k++) { epv += S.pvP[k] * r.params.sim.dtSec / 3600; eload += S.load[k] * r.params.sim.dtSec / 3600; }
    $('#lv-epv').textContent = fmt(epv / 1000, 2) + ' kWh'; $('#lv-etoday').textContent = `PV harvested since midnight · load ${fmt(eload / 1000, 2)} kWh`;
    $$('.lv-card').forEach(c => { c.classList.remove('tick'); void c.offsetWidth; c.classList.add('tick'); });
    if (window.Plotly) {
      const x = r.ts.map(t => CH.localISO(t)), nowX = CH.localISO(r.ts[i]), el = $('#lv-chart');
      if (!el.querySelector('.plot')) el.innerHTML = '<div class="chart-head"><h3>Today, minute by minute</h3><span class="tag tag-sim">Simulated</span></div><p class="chart-sub">Left of the line: already happened (model analysis weather). Right of the line: forecast weather.</p><div class="plot"></div>';
      Plotly.react(el.querySelector('.plot'), [
        { x, y: S.pvAvail, name: 'PV available', type: 'scatter', mode: 'lines', line: { color: CH.C.pv, width: 1.2, dash: 'dot' }, hovertemplate: '%{y:.0f} W' },
        { x, y: S.pvP, name: 'PV harvested', type: 'scatter', mode: 'lines', fill: 'tozeroy', fillcolor: 'rgba(217,138,11,.14)', line: { color: CH.C.pv, width: 2 }, hovertemplate: '%{y:.0f} W' },
        { x, y: S.load, name: 'AC load', type: 'scatter', mode: 'lines', line: { color: CH.C.ink, width: 1.5, shape: 'hv' }, hovertemplate: '%{y:.0f} W' }],
        { paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)', font: { family: 'Inter, system-ui, sans-serif', size: 12, color: '#36413b' }, height: 320,
          margin: { l: 56, r: 16, t: 10, b: 36 }, hovermode: 'x unified', legend: { orientation: 'h', y: 1.12 },
          xaxis: { type: 'date', gridcolor: '#e9ece6' }, yaxis: { title: { text: 'W' }, gridcolor: '#e9ece6' },
          shapes: [{ type: 'rect', xref: 'x', yref: 'paper', x0: nowX, x1: x[x.length - 1], y0: 0, y1: 1, fillcolor: 'rgba(122,92,224,.06)', line: { width: 0 } },
                   { type: 'line', xref: 'x', yref: 'paper', x0: nowX, x1: nowX, y0: 0, y1: 1, line: { color: CH.C.wx, width: 2 } }],
          annotations: [{ x: nowX, y: 1, xref: 'x', yref: 'paper', text: 'now', showarrow: false, yanchor: 'bottom', font: { color: CH.C.wx } }] },
        { displaylogo: false, responsive: true });
    }
  }
  async function liveStart() {
    const btn = $('#lv-start');
    if (live.timer) { clearInterval(live.timer); live.timer = null; btn.textContent = 'Start live view'; return; }
    if (!state.server) { $('#lv-status').textContent = 'The local server is not running. Start run_gramgrid.bat first.'; return; }
    btn.disabled = true; btn.classList.add('busy');
    try { await liveFetch(); $('#lv-grid').hidden = false; $('#lv-chart').hidden = false; liveTick(); }
    catch (e) { $('#lv-status').textContent = 'Live view could not start: ' + e.message; $('#lv-status').className = 'note-line err'; return; }
    finally { btn.disabled = false; btn.classList.remove('busy'); }
    btn.textContent = 'Pause live view';
    live.timer = setInterval(async () => {
      if (Date.now() - live.fetchedAt > 30 * 60e3 || istDate(0) !== CH.localISO(live.run.ts[0]).slice(0, 10)) { try { await liveFetch(); } catch (e) { /* keep last good run */ } }
      liveTick();
    }, 60e3);
  }

  // ---------------------------------------------------------------- router
  const PAGES = {
    home: ['Overview', 'A 1 kW solar microgrid for Sulur, simulated from real weather'],
    live: ['Live digital twin', "Today's Sulur weather, simulated to the current minute"],
    simulate: ['Simulator', 'Every stage of the microgrid, minute by minute'],
    year: ['Year in Sulur', '365 days of real weather through your design'],
    scenarios: ['Scenarios', 'Outages, dust, more load: what changes?'],
    sizing: ['Sizing explorer', 'How big should the battery and array be?'],
    loads: ['Load planner', 'Build a village load from appliances'],
    schematic: ['Schematic', 'The circuit, with simulated values at any minute'],
    converter: ['Converter lab', 'The PWM buck converter, switch by switch'],
    validation: ['Validation', 'Does the model hold up?'],
    weather: ['Weather data', "What's stored in SQLite"],
    method: ['Method', 'Models, equations and assumptions'],
    report: ['Report', 'A printable summary of your latest run'],
    about: ['About us', 'The team behind GramGrid']
  };
  function moveIndicator(target) {
    const ind = $('.nav-ind'); if (!ind) return;
    if (!target) { const a = $('.nav-links a.on'); if (a) target = a.classList.contains('top-link') ? a : (a.closest('.dd') ? a.closest('.dd').querySelector('.dd-btn') : null); }
    if (!target || innerWidth <= 1020) { ind.style.opacity = 0; return; }
    const lr = $('#side').getBoundingClientRect(), tr = target.getBoundingClientRect(); ind.style.width = tr.width + 'px'; ind.style.transform = `translateX(${tr.left - lr.left}px)`; ind.style.opacity = 1;
  }
  function setSide(open) { const s = $('#side'); if (!s) return; s.classList.toggle('open', open); document.body.classList.toggle('menu-open', open); $('.nav-toggle').setAttribute('aria-expanded', open); }
  window.GGNav = { moveIndicator: t => moveIndicator(t), setSide: o => setSide(o) };
  function route() {
    let name = (location.hash.replace('#/', '') || 'home').split('?')[0];
    if (!PAGES[name]) name = 'home';
    const swap = () => {
      $$('.page').forEach(p => { const show = p.dataset.page === name; if (show && p.hidden) { p.classList.remove('enter'); void p.offsetWidth; p.classList.add('enter'); } p.hidden = !show; });
      $$('.nav-links a').forEach(a => { const on = a.dataset.route === name; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
      $$('.nav-links .dd').forEach(d => d.classList.toggle('on', !!d.querySelector('a.on')));
      document.body.classList.toggle('on-home', name === 'home');
      document.dispatchEvent(new Event('gg:closemenus'));
      $('#page-title').textContent = PAGES[name][0]; $('#page-sub').textContent = PAGES[name][1];
      document.title = PAGES[name][0] + ' · GramGrid';
      moveIndicator(); setSide(false);
      window.scrollTo(0, 0);
    };
    swap();
    if (name === 'weather') renderWeatherPage();
    if (name === 'simulate' && state.run) setTimeout(drawTab, 0);
    if (name === 'sizing' && state.sizing) setTimeout(drawSizing, 0);
    if (name === 'schematic' && !$('#schematic').firstChild) SCH.mount($('#schematic'));
    document.dispatchEvent(new CustomEvent('gg:route', { detail: name }));
  }

  // drawer with the full design parameters
  function openDrawer(open) {
    const d = $('#drawer');
    if (open) { d.hidden = false; d.classList.remove('closing'); $('#scrim').hidden = false; $('#btn-params').setAttribute('aria-expanded', 'true'); setTimeout(() => { const f = d.querySelector('summary'); if (f) f.focus(); }, 50); }
    else if (!d.hidden) { d.classList.add('closing'); $('#btn-params').setAttribute('aria-expanded', 'false'); setTimeout(() => { d.hidden = true; d.classList.remove('closing'); $('#scrim').hidden = true; }, 160); }
  }
  // generic tab lists (weather tables, year charts): arrow keys + aria
  function wireTabs(list, attr, onPick) {
    const tabs = $$(list + ' button');
    const pick = b => { tabs.forEach(t => { const on = t === b; t.classList.toggle('on', on); t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; }); onPick(b.dataset[attr]); };
    tabs.forEach(b => b.onclick = () => pick(b));
    $(list).addEventListener('keydown', e => { const i = tabs.indexOf(document.activeElement); if (i < 0) return; let j = null;
      if (e.key === 'ArrowRight') j = (i + 1) % tabs.length; else if (e.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length; if (j == null) return; e.preventDefault(); pick(tabs[j]); tabs[j].focus(); });
    return pick;
  }
  function setupMethod() {
    const nav = $('#method-nav'), arts = $$('#method-body article');
    nav.innerHTML = arts.map((a, i) => `<button type="button" class="${i ? '' : 'on'}" data-i="${i}">${a.dataset.m}</button>`).join('');
    nav.querySelectorAll('button').forEach(b => b.onclick = () => { nav.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); arts.forEach((a, i) => a.hidden = i !== +b.dataset.i); });
  }

  async function init() {
    $('#d-start').value = istDate(-1); $('#d-end').value = istDate(-1);
    $('#d-start').max = $('#d-end').max = istDate(15);
    renderParams(); SCH.mount($('#schematic')); setupSunDemo(); setupTabKeys(); setupMethod();
    wireTabs('#wx-tabs', 'wt', k => $$('.wx-panel').forEach(p => p.hidden = p.dataset.wp !== k));
    $('#btn-params').onclick = () => { document.dispatchEvent(new Event('gg:closemenus')); openDrawer($('#drawer').hidden); }; $('#drawer-close').onclick = () => openDrawer(false);
    $('#scrim').onclick = () => openDrawer(false);
    addEventListener('keydown', e => { if (e.key === 'Escape') { openDrawer(false); setSide(false); $$('details.menu[open]').forEach(d => d.open = false); } });
    addEventListener('resize', () => moveIndicator());
    document.addEventListener('click', e => { $$('details.menu[open]').forEach(d => { if (!d.contains(e.target)) d.open = false; }); });
    $$('.menu-pop button').forEach(b => b.addEventListener('click', () => b.closest('details').open = false));
    $$('[data-demo]').forEach(b => b.onclick = runDemo);
    $('#sz-run').onclick = runSizing; $('#lv-start').onclick = liveStart; $('#sz-metric').onchange = drawSizing;
    $('#btn-demo').onclick = runDemo;
    $('#btn-fetch').onclick = fetchWeather; $('#btn-run').onclick = runSim;
    $$('#chart-tabs button').forEach(b => b.onclick = () => { state.tab = b.dataset.tab; drawTab(); });
    $('#csv-ts').onclick = csvTimeSeries; $('#csv-bal').onclick = csvBalance; $('#csv-wx').onclick = csvWeather;
    $('#lab-run').onclick = runLab; $('#val-run').onclick = runValidation; $('#val-csv').onclick = csvValidation;
    $('#wx-refresh').onclick = renderWeatherPage; $('#hf-replay').onclick = replayDay;
    window.addEventListener('hashchange', route); route();
    try { await api('/api/health'); state.server = true; $('#srv-state').className = 'srv ok'; $('#srv-state span').textContent = 'Local server running'; if (location.hash.startsWith('#/weather')) renderWeatherPage(); document.dispatchEvent(new Event('gg:server')); }
    catch (e) {
      $('#srv-state').className = 'srv bad'; $('#srv-state span').textContent = 'Server offline'; const b = $('#server-banner'); b.hidden = false;
      b.textContent = 'The local server is not running, so weather cannot be fetched or stored. Start it with "python server.py" (or run_gramgrid.bat) and open http://127.0.0.1:8000.';
      $('#btn-fetch').disabled = true; $$('#btn-demo, [data-demo]').forEach(b => b.disabled = true);
      $('#demo-note').textContent = 'Start the local server (run_gramgrid.bat) to use the one-click demo.';
    }
  }
  window.GGApp = { state, api, siteQ, istDate, fmt, status, toast, loadWeather, runSim, saveParams, renderParams, download, csvCell, econOf, countUp, wireTabs, reduceMotion };
  init();
})();
