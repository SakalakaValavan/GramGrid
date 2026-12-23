/* Plotly charts for GramGrid. Every trace is drawn from a simulation run or stored weather rows. */
(function () {
  'use strict';
  const C = { pv: '#d98a0b', bat: '#00936a', grid: '#2f6fd0', loss: '#d4553c', wx: '#7a5ce0', ink: '#18211c', muted: '#5d6862', line: '#e9ece6' };
  const FONT = { family: 'Inter, system-ui, sans-serif', size: 12, color: '#36413b' };
  const CFG = { displaylogo: false, responsive: true, modeBarButtonsToRemove: ['lasso2d', 'select2d', 'autoScale2d'],
                toImageButtonOptions: { format: 'png', scale: 2 } };

  const localISO = (ts, off) => new Date((ts + (off == null ? 19800 : off)) * 1000).toISOString().slice(0, 19).replace('T', ' ');

  function axis(title, extra) {
    return Object.assign({ title: { text: title, font: { size: 11, color: C.muted } }, gridcolor: C.line, zeroline: false,
      linecolor: '#cfc5b3', tickfont: { size: 11, color: C.muted }, automargin: true }, extra || {});
  }
  // stacked small multiples sharing one time axis (never two y-scales on one plot)
  function stacked(n, titles, gap) {
    const g = gap || 0.06, h = (1 - g * (n - 1)) / n, L = {};
    for (let i = 0; i < n; i++) {
      const top = 1 - i * (h + g);
      L['yaxis' + (i ? i + 1 : '')] = axis(titles[i], { domain: [top - h, top] });
    }
    L.xaxis = axis('', { type: 'date', anchor: 'y' + (n > 1 ? n : ''), showspikes: true, spikemode: 'across', spikecolor: '#9aa39d', spikethickness: 1 });
    return L;
  }
  function base(extra) {
    return Object.assign({ paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)', font: FONT, margin: { l: 64, r: 18, t: 10, b: 40 },
      hovermode: 'x unified', hoverlabel: { bgcolor: '#ffffff', bordercolor: '#e3e6e0', font: { family: 'JetBrains Mono, monospace', size: 11, color: C.ink } },
      legend: { orientation: 'h', y: 1.08, x: 0, font: { size: 11 } } }, extra || {});
  }
  const line = (x, y, name, color, o) => Object.assign({ x, y, name, type: 'scatter', mode: 'lines', line: { color, width: 2 },
    hovertemplate: '%{y:.2f}' }, o || {});

  function header(el, title, tag, sub) {
    el.innerHTML = `<div class="chart-head"><h3>${title}</h3>${tag === 'wx' ? '<span class="tag tag-wx">Weather data from Open-Meteo</span>' :
      tag === 'mix' ? '<span class="tag tag-wx">Weather data</span><span class="tag tag-sim">Simulated</span>' : '<span class="tag tag-sim">Simulated</span>'}</div>` +
      (sub ? `<p class="chart-sub">${sub}</p>` : '');
    const d = document.createElement('div'); d.className = 'plot tall'; el.appendChild(d); return d;
  }

  const Charts = {
    C, localISO,
    weather(el, run, rows) {
      const x = run.ts.map(t => localISO(t)), S = run.series;
      const rx = rows.map(r => localISO(r.ts_utc - 1800)), d = header(el, 'Weather input', 'wx',
        'Dots: hourly Open-Meteo values (preceding-hour means, placed at mid-hour). Line: the interpolated series the model actually used.');
      const L = stacked(3, ['Tilted irradiance W/m²', 'Air temperature °C', 'Wind m/s']);
      Plotly.newPlot(d, [
        { x: rx, y: rows.map(r => r.gti_wm2), name: 'GTI (hourly data)', mode: 'markers', type: 'scatter', marker: { color: C.wx, size: 8, line: { color: '#ffffff', width: 2 } }, hovertemplate: '%{y:.0f}' },
        line(x, S.gti, 'GTI used by model', C.wx, { line: { color: C.wx, width: 1.5, dash: 'dot' }, hovertemplate: '%{y:.0f}' }),
        { x: rows.map(r => localISO(r.ts_utc)), y: rows.map(r => r.ghi_wm2), name: 'GHI (hourly data)', mode: 'markers', type: 'scatter', marker: { color: '#a99be6', size: 6, symbol: 'diamond' }, hovertemplate: '%{y:.0f}', visible: 'legendonly' },
        { x: rows.map(r => localISO(r.ts_utc)), y: rows.map(r => r.temp_c), name: 'Temperature', mode: 'lines+markers', type: 'scatter', yaxis: 'y2', line: { color: C.wx, width: 2, dash: 'dash' }, marker: { size: 6 }, hovertemplate: '%{y:.1f}' },
        { x: rows.map(r => localISO(r.ts_utc)), y: rows.map(r => r.wind_ms), name: 'Wind', mode: 'lines+markers', type: 'scatter', yaxis: 'y3', line: { color: '#9a87e8', width: 2, dash: 'dash' }, marker: { size: 5 }, hovertemplate: '%{y:.1f}' }
      ], Object.assign(base(), L), CFG);
    },
    pv(el, run) {
      const x = run.ts.map(t => localISO(t)), S = run.series;
      const d = header(el, 'PV array and MPPT', 'sim', 'Available = true maximum power of the curve at that minute. Harvested = what the P&O tracker actually drew. The gap during the afternoon is curtailment when the battery is full.');
      const L = stacked(3, ['Power W', 'PV voltage V', 'PV current A']);
      Plotly.newPlot(d, [
        line(x, S.pvAvail, 'Available at MPP', C.pv, { line: { color: C.pv, width: 1.5, dash: 'dot' }, hovertemplate: '%{y:.1f} W' }),
        line(x, S.pvP, 'Harvested', C.pv, { fill: 'tozeroy', fillcolor: 'rgba(217,138,11,.14)', hovertemplate: '%{y:.1f} W' }),
        line(x, S.curtail, 'Curtailed', C.loss, { line: { color: C.loss, width: 1.5 }, hovertemplate: '%{y:.1f} W' }),
        line(x, S.pvV, 'V_pv', C.ink, { yaxis: 'y2', hovertemplate: '%{y:.2f} V' }),
        line(x, S.pvI, 'I_pv', C.ink, { yaxis: 'y3', line: { color: '#55605a', width: 2 }, hovertemplate: '%{y:.2f} A' })
      ], Object.assign(base(), L), CFG);
    },
    buck(el, run) {
      const x = run.ts.map(t => localISO(t)), S = run.series;
      const d = header(el, 'Synchronous PWM buck converter', 'sim', 'Duty cycle from volt-second balance with conduction drops; mean inductor current and peak-to-peak ripple from the averaged model.');
      const L = stacked(3, ['Duty cycle D', 'Inductor current A', 'Converter loss W']);
      const dd = S.duty.map(v => v > 0 ? v : null);
      Plotly.newPlot(d, [
        line(x, dd, 'Duty cycle', C.bat, { hovertemplate: '%{y:.4f}' }),
        line(x, S.iL.map(v => v > 0 ? v : null), 'Mean I_L', C.ink, { yaxis: 'y2', hovertemplate: '%{y:.2f} A' }),
        line(x, S.ripple.map(v => v > 0 ? v : null), 'Ripple ΔI_L (p-p)', '#7d877f', { yaxis: 'y2', line: { color: '#7d877f', width: 1.5, dash: 'dot' }, hovertemplate: '%{y:.2f} A' }),
        line(x, S.buckLoss, 'Loss', C.loss, { yaxis: 'y3', hovertemplate: '%{y:.2f} W' })
      ], Object.assign(base(), L), CFG);
    },
    battery(el, run) {
      const x = run.ts.map(t => localISO(t)), S = run.series, b = run.params.battery;
      const d = header(el, 'Battery and charge controller', 'sim', `LiFePO4 ${b.Ncell}S ${b.Ah} Ah. Positive current/power = charging. SOC limits ${b.socMin}% (disconnect) to ${b.socMax}%.`);
      const L = stacked(3, ['State of charge %', 'Terminal voltage V', 'Current A']);
      Plotly.newPlot(d, [
        line(x, S.soc, 'SOC', C.bat, { fill: 'tozeroy', fillcolor: 'rgba(0,147,106,.10)', hovertemplate: '%{y:.2f} %' }),
        line(x, S.batV, 'V terminal (= DC bus)', C.ink, { yaxis: 'y2', hovertemplate: '%{y:.2f} V' }),
        line(x, S.batOCV, 'Open-circuit voltage', '#7d877f', { yaxis: 'y2', line: { color: '#7d877f', width: 1.5, dash: 'dot' }, hovertemplate: '%{y:.2f} V' }),
        line(x, S.batI, 'Current', C.bat, { yaxis: 'y3', hovertemplate: '%{y:.2f} A' })
      ], Object.assign(base(), L, { shapes: [
        { type: 'line', xref: 'paper', x0: 0, x1: 1, yref: 'y', y0: b.socMin, y1: b.socMin, line: { color: C.loss, width: 1, dash: 'dash' } },
        { type: 'line', xref: 'paper', x0: 0, x1: 1, yref: 'y', y0: b.socMax, y1: b.socMax, line: { color: C.muted, width: 1, dash: 'dash' } }] }), CFG);
    },
    flow(el, run) {
      const x = run.ts.map(t => localISO(t)), S = run.series;
      const d = header(el, 'Power flow', 'sim', 'Top: who supplies the AC load (stacked). Bottom: DC bus, buck output into the bus and battery terminal power (+ charge / − discharge).');
      const L = stacked(2, ['AC power W', 'DC power W'], 0.1);
      const buckOut = S.pvP.map((p, i) => p - S.buckLoss[i]);
      Plotly.newPlot(d, [
        line(x, S.invAC, 'From inverter', C.bat, { stackgroup: 'ac', line: { color: C.bat, width: 0.5 }, fillcolor: 'rgba(0,147,106,.55)', hovertemplate: '%{y:.0f} W' }),
        line(x, S.grid, 'From grid', C.grid, { stackgroup: 'ac', line: { color: C.grid, width: 0.5 }, fillcolor: 'rgba(47,111,208,.5)', hovertemplate: '%{y:.0f} W' }),
        line(x, S.unserved, 'Unserved', C.loss, { stackgroup: 'ac', line: { color: C.loss, width: 0.5 }, fillcolor: 'rgba(212,85,60,.55)', hovertemplate: '%{y:.0f} W' }),
        line(x, S.load, 'AC load demand', C.ink, { line: { color: C.ink, width: 1.5, dash: 'dot' }, hovertemplate: '%{y:.0f} W' }),
        line(x, buckOut, 'Buck output', C.pv, { yaxis: 'y2', hovertemplate: '%{y:.0f} W' }),
        line(x, S.batP, 'Battery terminal', C.bat, { yaxis: 'y2', hovertemplate: '%{y:.0f} W' }),
        line(x, S.invDC, 'Inverter DC input', C.ink, { yaxis: 'y2', line: { color: C.ink, width: 1.5 }, hovertemplate: '%{y:.0f} W' })
      ], Object.assign(base(), L), CFG);
    },
    efficiency(el, run) {
      const x = run.ts.map(t => localISO(t)), S = run.series;
      const d = header(el, 'Conversion efficiency', 'sim', 'Instantaneous efficiencies; blank where the stage is idle. MPPT tracking is omitted while curtailing (that is deliberate, not a tracking loss).');
      const L = stacked(1, ['Efficiency %']);
      Plotly.newPlot(d, [
        line(x, S.mpptEff, 'MPPT tracking', C.pv, { hovertemplate: '%{y:.2f} %' }),
        line(x, S.buckEff, 'Buck converter', C.bat, { hovertemplate: '%{y:.2f} %' }),
        line(x, S.invEff, 'Inverter', C.grid, { hovertemplate: '%{y:.2f} %' })
      ], Object.assign(base(), L, { yaxis: axis('Efficiency %', { range: [80, 100.5] }) }), CFG);
    },
    balance(el, run) {
      const E = run.energy, B = run.balance, k = v => v / 1000;
      el.innerHTML = `<div class="chart-head"><h3>Energy balance for the run</h3><span class="tag tag-sim">Simulated</span></div>
        <p class="chart-sub">Flows in kWh. Battery net = stored chemical energy change (negative = drawn down).</p><div class="plot"></div><div class="bal"></div>`;
      const d = el.querySelector('.plot');
      // sources on the left, sinks on the right; battery split into its discharge (source) and charge (sink) terminal energy
      const labels = ['PV harvested', 'Battery discharge', 'Grid', 'DC bus', 'Inverter', 'AC load', 'Battery charge', 'Conversion losses', 'Unserved'];
      const src = [], dst = [], val = [], col = [];
      const add = (a, b, v, c) => { if (v > 1e-6) { src.push(a); dst.push(b); val.push(+k(v).toFixed(4)); col.push(c); } };
      add(0, 3, E.buckOut, 'rgba(217,138,11,.45)'); add(0, 7, E.buckLoss, 'rgba(212,85,60,.35)');
      add(1, 3, E.batDischarge, 'rgba(0,147,106,.40)'); add(3, 6, E.batCharge, 'rgba(0,147,106,.40)');
      add(3, 4, E.invIn, 'rgba(24,33,28,.22)'); add(4, 5, E.invOut, 'rgba(0,147,106,.45)'); add(4, 7, E.invLoss, 'rgba(212,85,60,.35)');
      add(2, 5, E.grid, 'rgba(47,111,208,.45)'); add(8, 5, E.unserved, 'rgba(212,85,60,.55)');
      Plotly.newPlot(d, [{ type: 'sankey', arrangement: 'snap', valueformat: '.3f', valuesuffix: ' kWh',
        node: { label: labels, pad: 18, thickness: 16, color: [C.pv, C.bat, C.grid, '#1e5a45', C.ink, '#55605a', C.bat, C.loss, C.loss], line: { width: 0 } },
        link: { source: src, target: dst, value: val, color: col } }], base({ margin: { l: 10, r: 10, t: 10, b: 10 } }), CFG);
      el.querySelector('.chart-sub').textContent = 'Terminal energy flows in kWh. Battery internal losses and the stored-energy change are in the table below.';
      const row = (l, v, cls) => `<tr class="${cls || ''}"><td>${l}</td><td>${v.toFixed(4)} kWh</td></tr>`;
      el.querySelector('.bal').innerHTML = `<table class="bal-table">
        ${row('PV energy available at MPP', k(E.pvAvail))}
        ${row('  – lost to MPPT tracking', k(E.mpptLoss))}${row('  – curtailed (battery full / limit)', k(E.curtail))}
        ${row('PV energy harvested (input 1)', k(E.pv))}${row('Grid energy to load (input 2)', k(E.grid))}${row('Unserved demand (input 3, if grid off)', k(E.unserved))}
        ${row('AC load served (output)', k(E.load))}
        ${row('Buck converter losses', k(E.buckLoss))}${row('Battery losses (I²R + coulombic)', k(E.batLossR + E.batLossC))}${row('Inverter losses', k(E.invLoss))}
        ${row('Battery stored energy change', k(E.dChem))}
        <tr class="tot"><td>Residual: inputs − output − losses − storage</td><td>${B.residual.toExponential(2)} Wh</td></tr></table>`;
    },
    losses(el, run) {
      // Loss diagram in the spirit of PVsyst / Sandia waterfall analyses, built only from this run's energy accounts.
      const E = run.energy, k = v => v / 1000;
      const steps = [
        ['Rated array × irradiance', k(E.nominal), 'absolute'],
        ['Soiling', -k(E.nominal - E.afterSoil), 'relative'],
        ['Temperature & low light', -k(E.afterSoil - E.pvAvail), 'relative'],
        ['MPPT tracking', -k(E.mpptLoss), 'relative'],
        ['Curtailed (battery full)', -k(E.curtail), 'relative'],
        ['PV harvested', k(E.pv), 'total'],
        ['Buck converter', -k(E.buckLoss), 'relative'],
        ['Battery losses', -k(E.batLossR + E.batLossC), 'relative'],
        [E.dChem >= 0 ? 'Stored in battery' : 'Drawn from battery', -k(E.dChem), 'relative'],
        ['Inverter', -k(E.invLoss), 'relative'],
        ['AC delivered by the system', k(E.invOut), 'total']];
      const d = header(el, 'Where the energy goes', 'sim', 'Loss diagram for the run, in kWh. Starts from the array rating times the irradiation on the array and ends at the AC energy the inverter delivered. Every bar is an energy account from the simulation; the chain closes exactly.');
      d.classList.remove('tall'); d.style.height = '440px';
      Plotly.newPlot(d, [{ type: 'waterfall', orientation: 'v', x: steps.map(s => s[0]), y: steps.map(s => s[1]), measure: steps.map(s => s[2]),
        text: steps.map(s => (s[1] >= 0 && s[2] === 'relative' ? '+' : '') + s[1].toFixed(3)), textposition: 'outside', textfont: { family: 'JetBrains Mono, monospace', size: 11 },
        connector: { line: { color: '#cfc5b3', width: 1, dash: 'dot' } },
        increasing: { marker: { color: C.bat } }, decreasing: { marker: { color: C.loss } }, totals: { marker: { color: C.pv } },
        hovertemplate: '%{x}: %{y:.3f} kWh<extra></extra>' }],
        Object.assign(base({ hovermode: 'closest', showlegend: false, margin: { l: 64, r: 18, t: 20, b: 110 } }), { yaxis: axis('kWh'), xaxis: axis('', { tickangle: -30 }) }), CFG);
      const closure = E.invOut - (E.pv - E.buckLoss - E.batLossR - E.batLossC - E.dChem - E.invLoss);
      const p = document.createElement('p'); p.className = 'chart-sub'; p.textContent = `Closure check: delivered − (harvested − all losses − storage) = ${closure.toExponential(2)} Wh.`; el.appendChild(p);
    },
    iv(el, run, idx) {
      const P = run.params, pv = new GGEngine.PVArray(P.pv), S = run.series;
      const G = S.gti[idx] * (1 - P.pv.soilingPct / 100), Tc = S.tcell[idx];
      el.innerHTML = `<div class="chart-head"><h3>I–V and P–V curves</h3><span class="tag tag-sim">Simulated</span></div>
        <p class="chart-sub">At <b>${localISO(run.ts[idx])}</b>: ${G.toFixed(0)} W/m² on cells, cell temperature ${Tc.toFixed(1)} °C. Drag the slider to move through the run.</p>
        <input type="range" min="0" max="${run.ts.length - 1}" value="${idx}" class="iv-slider" style="width:100%;accent-color:#1e5a45"><div class="plot tall"></div>`;
      const d = el.querySelector('.plot');
      if (G < 1) { d.innerHTML = '<div class="empty-chart muted">No irradiance at this moment (night), so the array produces no current.</div>'; }
      else {
        const s = pv.state(G, Tc), cv = pv.curve(s, 160), m = pv.mpp(s);
        const L = { xaxis: axis('Array voltage V', { anchor: 'y2' }), yaxis: axis('Current A', { domain: [0.55, 1] }), yaxis2: axis('Power W', { domain: [0, 0.45] }) };
        Plotly.newPlot(d, [
          { x: cv.V, y: cv.I, name: 'I–V', type: 'scatter', mode: 'lines', line: { color: C.ink, width: 2 }, hovertemplate: '%{x:.1f} V, %{y:.2f} A' },
          { x: cv.V, y: cv.P, name: 'P–V', type: 'scatter', mode: 'lines', yaxis: 'y2', line: { color: C.pv, width: 2 }, hovertemplate: '%{x:.1f} V, %{y:.1f} W' },
          { x: [m.V], y: [m.P], name: 'True MPP', yaxis: 'y2', mode: 'markers', type: 'scatter', marker: { size: 12, color: '#ffffff', line: { color: C.pv, width: 3 } }, hovertemplate: 'MPP %{x:.1f} V, %{y:.1f} W' },
          { x: [S.pvV[idx]], y: [S.pvP[idx]], name: 'Operating point', yaxis: 'y2', mode: 'markers', type: 'scatter', marker: { size: 9, color: C.bat }, hovertemplate: 'Op %{x:.1f} V, %{y:.1f} W' }
        ], Object.assign(base({ hovermode: 'closest' }), L), CFG);
      }
      el.querySelector('.iv-slider').addEventListener('input', e => Charts.iv(el, run, +e.target.value));
    },
    switching(el, r) {
      el.innerHTML = `<div class="chart-head"><h3>Switching waveforms (last 6 periods)</h3><span class="tag tag-sim">Simulated</span></div><div class="plot tall" style="height:520px"></div>`;
      const d = el.querySelector('.plot'), w = r.wave;
      const L = stacked(4, ['Gate', 'Inductor current A', 'PV voltage V', 'Output voltage V'], 0.05);
      L.xaxis = axis('Time ms', { anchor: 'y4' });
      Plotly.newPlot(d, [
        line(w.t, w.gate, 'Q1 gate (PWM)', C.pv, { line: { color: C.pv, width: 1.5, shape: 'hv' }, hovertemplate: '%{y}' }),
        line(w.t, w.iL, 'i_L', C.bat, { yaxis: 'y2', hovertemplate: '%{y:.3f} A' }),
        line(w.t, w.vpv, 'v_pv', C.ink, { yaxis: 'y3', hovertemplate: '%{y:.3f} V' }),
        line(w.t, w.vo, 'v_out', C.grid, { yaxis: 'y4', hovertemplate: '%{y:.3f} V' })
      ], Object.assign(base(), L, { yaxis: axis('Gate', { domain: L.yaxis.domain, range: [-0.15, 1.15], tickvals: [0, 1] }) }), CFG);
    }
  };
  window.GGCharts = Charts;
})();
