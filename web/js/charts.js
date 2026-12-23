/* Drawing helpers. Viz: small SVG pictures used by the story pages. Graphs: interactive Plotly graphs for the engineering page.
   Colours mean the same thing everywhere: solar gold, battery green, home/AC blue, grid red. */
(function () {
  'use strict';
  const C = { solar: '#e39a00', bat: '#16936b', ac: '#3a6fd8', grid: '#d6453d', ink: '#0d2a26', soft: '#5a716c', line: '#d5e0dc', wx: '#8a5bb8' };
  const n1 = x => (+x).toFixed(1), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const path = (xs, ys, X, Y) => xs.map((x, i) => (i ? 'L' : 'M') + n1(X(x)) + ' ' + n1(Y(ys[i]))).join('');
  const thin = (a, k) => a.filter((_, i) => i % k === 0 || i === a.length - 1);
  const svg = (w, h, inner, label) => `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${label || 'chart'}">${inner}</svg>`;
  const IST = 19800, hh = ts => { const s = new Date((ts + IST) * 1000).toISOString(); return s.slice(11, 16); };
  const V = { C, hh };

  // the day at a glance, used as the time slider's track
  V.track = (run, w, h) => {
    const S = run.series, k = Math.max(1, Math.round(run.ts.length / 480)), t = thin(run.ts, k), pv = thin(S.pvP, k), ld = thin(S.load, k), gr = thin(S.grid, k), t0 = run.ts[0], t1 = run.ts[run.ts.length - 1];
    const m = Math.max(400, ...pv, ...ld) * 1.08, X = x => (x - t0) / (t1 - t0) * w, Y = y => h - y / m * (h - 3);
    const area = a => path(t, a, X, Y) + `L${w} ${h}L0 ${h}Z`;
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" width="100%" height="100%" aria-hidden="true"><path d="${area(pv)}" fill="${C.solar}" opacity=".88"/><path d="${area(gr)}" fill="${C.grid}" opacity=".9"/><path d="${path(t, ld, X, Y)}" fill="none" stroke="${C.ac}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
  };
  // one line or area with a dot at "now"
  V.day = (run, key, i, o) => {
    const w = o.w || 340, h = o.h || 150, S = run.series[key], k = Math.max(1, Math.round(S.length / 240)), t = thin(run.ts, k), y = thin(S, k), t0 = t[0], t1 = t[t.length - 1], b = 18, mx = o.max || Math.max(...y) * 1.1 || 1, mn = o.min || 0;
    const X = x => (x - t0) / (t1 - t0) * w, Y = v => h - b - (v - mn) / (mx - mn) * (h - b - 6); let g = '';
    for (const l of o.lines || []) g += `<line x1="0" x2="${w}" y1="${n1(Y(l[0]))}" y2="${n1(Y(l[0]))}" stroke="${C.soft}" stroke-dasharray="3 4"/><text x="2" y="${n1(Y(l[0]) - 5)}">${l[1]}</text>`;
    const days = (t1 - t0) / 86400 > 1.5; for (const q of days ? [] : [6, 12, 18]) g += `<text x="${n1(X(t0 + q * 3600))}" y="${h - 3}" text-anchor="middle">${q === 12 ? 'noon' : q === 6 ? '6 am' : '6 pm'}</text>`;
    return svg(w, h, `<path d="${path(t, y, X, Y)}L${w} ${h - b}L0 ${h - b}Z" fill="${o.color}" opacity=".16"/><path d="${path(t, y, X, Y)}" fill="none" stroke="${o.color}" stroke-width="2.2"/>${g}<line x1="${n1(X(run.ts[i]))}" x2="${n1(X(run.ts[i]))}" y1="4" y2="${h - b}" stroke="${C.ink}" opacity=".35"/><circle cx="${n1(X(run.ts[i]))}" cy="${n1(Y(run.series[key][i]))}" r="5.5" fill="${o.color}" stroke="#fff" stroke-width="2"/>`, o.label);
  };
  // the power hill that the MPPT climbs
  V.hill = (curve, v, p, mpp, w = 340, h = 170) => { const mV = curve.V[curve.V.length - 1] * 1.02 || 1, mP = Math.max(...curve.P) * 1.16 || 1, X = x => x / mV * w, Y = y => h - 20 - y / mP * (h - 30);
    return svg(w, h, `<path d="${path(curve.V, curve.P, X, Y)}L${n1(X(mV))} ${h - 20}L0 ${h - 20}Z" fill="${C.solar}" opacity=".16"/><path d="${path(curve.V, curve.P, X, Y)}" fill="none" stroke="${C.solar}" stroke-width="2.4"/><line x1="${n1(X(mpp.V))}" x2="${n1(X(mpp.V))}" y1="${n1(Y(mpp.P))}" y2="${h - 20}" stroke="${C.soft}" stroke-dasharray="3 4"/><text x="${n1(X(mpp.V))}" y="${n1(Y(mpp.P) - 9)}" text-anchor="middle">best point</text><circle id="hillDot" cx="${n1(X(v))}" cy="${n1(Y(p))}" r="7" fill="${C.ink}" stroke="#fff" stroke-width="2"/><text x="0" y="${h - 4}">0 V</text><text x="${w}" y="${h - 4}" text-anchor="end">${Math.round(mV)} V</text>`, 'Panel power against voltage'); };
  V.pwm = (D, ph, vin, vout, w = 340, h = 146) => { // on-off pulses in, steady level out
    const T = w / 4, y1 = 14, y0 = h - 24, Yo = y0 - (vout / vin) * (y0 - y1); let d = '', a = ''; for (let k = -1; k < 6; k++) { const x = k * T - ph * T; d += `${k === -1 ? 'M' : 'L'}${n1(x)} ${y0}L${n1(x)} ${y1}L${n1(x + D * T)} ${y1}L${n1(x + D * T)} ${y0}`; a += `<rect x="${n1(x)}" y="${y1}" width="${n1(D * T)}" height="${y0 - y1}" fill="${C.solar}" opacity=".18"/>`; }
    return svg(w, h, `${a}<path d="${d}" fill="none" stroke="${C.solar}" stroke-width="2"/><line x1="0" x2="${w}" y1="${n1(Yo)}" y2="${n1(Yo)}" stroke="${C.bat}" stroke-width="3"/><text x="2" y="${h - 6}">switch on ${Math.round(D * 100)}% of the time</text><text x="${w}" y="${h - 6}" text-anchor="end">average = ${vout.toFixed(1)} V</text>`, 'Pulses averaging to a lower voltage'); };
  V.sine = (ph, on, w = 340, h = 146) => { const xs = [], ys = [], m = h / 2 - 8; for (let i = 0; i <= 120; i++) { xs.push(i / 120 * w); ys.push(on ? Math.sin(i / 120 * 12.566 - ph) : 0); } return svg(w, h, `<line x1="0" x2="${w}" y1="${m}" y2="${m}" stroke="${C.line}"/><path d="${path(xs, ys, x => x, y => m - y * (m - 8))}" fill="none" stroke="${C.ac}" stroke-width="3"/><text x="0" y="${h - 4}">${on ? '230 V, 50 waves every second' : 'inverter is resting'}</text>`, 'Alternating current wave'); };

  // hourly energy split: which source served the home. Battery share = the part of the inverter's input the battery supplied.
  V.hours = run => { const S = run.series, h = run.params.sim.dtSec / 3600, out = []; for (let i = 0; i < run.ts.length; i++) { const k = Math.floor((run.ts[i] - run.ts[0]) / 3600); const o = out[k] || (out[k] = { ts: run.ts[0] + k * 3600, sun: 0, bat: 0, grid: 0, uns: 0, load: 0 }); const fb = S.invDC[i] > 0 ? clamp(-S.batP[i] / S.invDC[i], 0, 1) : 0; o.sun += S.invAC[i] * (1 - fb) * h; o.bat += S.invAC[i] * fb * h; o.grid += S.grid[i] * h; o.uns += S.unserved[i] * h; o.load += S.load[i] * h; } return out; };
  const SER = [['sun', 'From the sun', C.solar], ['bat', 'From the battery', C.bat], ['grid', 'From the grid', C.grid], ['uns', 'No power', '#9aa9a5']];
  V.SER = SER;
  V.stack = (run, w, h, now) => { let H = V.hours(run); const multi = H.length > 24; if (multi && H.length > 72) { const q = []; for (let i = 0; i < H.length; i += 3) { const o = { ts: H[i].ts, sun: 0, bat: 0, grid: 0, uns: 0, load: 0 }; H.slice(i, i + 3).forEach(x => { for (const k in x) if (k !== 'ts') o[k] += x[k]; }); q.push(o); } H = q; }
    const L = 44, B = 24, T = 8, mx = Math.max(...H.map(o => o.load)) * 1.08 || 1, step = mx > 900 ? 400 : mx > 400 ? 200 : 100, bw = (w - L) / H.length, Y = v => h - B - v / mx * (h - B - T); let g = '';
    for (let v = 0; v <= mx; v += step) g += `<line x1="${L}" x2="${w}" y1="${n1(Y(v))}" y2="${n1(Y(v))}" stroke="${C.line}"/><text x="${L - 7}" y="${n1(Y(v) + 4)}" text-anchor="end">${v}</text>`;
    H.forEach((o, i) => { let y = h - B; const x = L + i * bw + 1.5, ww = Math.max(2, bw - 3); const vis = SER.filter(s => o[s[0]] > .4); vis.forEach((s, j) => { const hh2 = o[s[0]] / mx * (h - B - T), top = j === vis.length - 1, r = top ? Math.min(4, ww / 2, hh2) : 0, a = y - hh2, b = y - (j ? 1.5 : 0); if (b - a > .3) g += `<path d="M${n1(x)} ${n1(b)}V${n1(a + r)}q0 ${-r} ${r} ${-r}H${n1(x + ww - r)}q${r} 0 ${r} ${r}V${n1(b)}Z" fill="${s[2]}"/>`; y -= hh2; }); const hr = (o.ts + IST) % 86400 / 3600; if (multi ? hr < .1 : i % (w < 480 ? 6 : 3) === 0) g += `<text x="${n1(x)}" y="${h - 6}">${multi ? new Date((o.ts + IST) * 1000).toUTCString().slice(5, 11) : hr === 0 ? 'midnight' : hr === 12 ? 'noon' : hr < 12 ? hr + ' am' : hr - 12 + ' pm'}</text>`; g += `<rect class="hit" data-i="${i}" x="${n1(L + i * bw)}" y="0" width="${n1(bw)}" height="${h - B}" fill="transparent"/>`; });
    return { html: svg(w, h, g, 'Energy used by the home each hour, by source, in watt-hours'), H, L, bw }; };
  V.legend = keys => `<ul class="legend">${SER.filter(s => keys.includes(s[0])).map(s => `<li><i style="background:${s[2]}"></i>${s[1]}</li>`).join('')}</ul>`;
  window.Viz = V;

  // ------------------------------------------------------------------ Plotly (loaded only when a graph is opened)
  let loading; const G = {}; window.Graphs = G;
  const DARK = { solar: '#d08c14', bat: '#2ba87f', ac: '#5b8df0', grid: '#e55a4e', wx: '#a883d8', ink: '#eef8f4', bar: '#6f938a', gx: '#ffffff17', gy: '#ffffff21', tip: '#06231f' }, LIGHT = Object.assign({}, C, { bar: '#b9c7c3', gx: '#edf2f0', gy: '#e4ebe8', tip: '#ffffff' }); const D = Object.assign({}, DARK); // checked for colour-blind separation on the dark page
  G.theme = light => Object.assign(D, light ? LIGHT : DARK);
  G.load = () => window.Plotly ? Promise.resolve() : loading || (loading = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/plotly-basic.min.js'; s.onload = ok; s.onerror = () => { loading = null; no(new Error('The graph library did not load.')); }; document.head.append(s); }));
  const lay = (y, extra) => Object.assign({ margin: { l: 62, r: 16, t: 10, b: 38 }, font: { family: 'Anek Latin, sans-serif', size: 14, color: D.ink }, paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)', hoverlabel: { bgcolor: D.tip, bordercolor: D.gy, font: { color: D.ink } }, hovermode: 'x unified', legend: innerWidth < 700 ? { orientation: 'h', y: -.16, x: 0, font: { size: 12 } } : { orientation: 'h', y: 1.12, x: 0 }, xaxis: { gridcolor: D.gx, zeroline: false }, yaxis: { title: { text: y }, gridcolor: D.gy, zeroline: false } }, extra);
  const L = (x, y, name, color, o = {}) => Object.assign({ x, y, name, type: 'scatter', mode: 'lines', line: { color, width: 2, dash: o.dash }, fill: o.fill, fillcolor: o.fill ? color + '2b' : undefined }, o.x);
  const two = (a, b, ya, yb) => ({ grid: { rows: 2, columns: 1, pattern: 'coupled', ygap: .16 }, yaxis: { title: { text: ya }, gridcolor: D.gy }, yaxis2: { title: { text: yb }, gridcolor: D.gy } });
  const Q = (t) => (t.yaxis = 'y2', t);
  G.list = {
    weather: ['Weather in', 'Input data from Open-Meteo. Everything in the other graphs is worked out from this.', (r, t, S) => [[L(t, S.gti, 'Sunlight on the panels', D.wx, { fill: 'tozeroy' }), Q(L(t, S.tamb, 'Air temperature', D.wx, { dash: 'dot' })), Q(L(t, S.tcell, 'Panel temperature (simulated)', D.grid))], lay('W/m²', two(0, 0, 'Sunlight, W/m²', '°C'))]],
    power: ['Power flow', 'Power through each part, minute by minute.', (r, t, S) => [[L(t, S.pvP, 'Solar', D.solar, { fill: 'tozeroy' }), L(t, S.load, 'Home use', D.ac), L(t, S.batP, 'Battery (+ charging)', D.bat), L(t, S.grid, 'Grid', D.grid)], lay('W')]],
    mppt: ['Panels and MPPT', 'Voltage and current that the tracker chose, and how close it came to the true best point.', (r, t, S) => [[L(t, S.pvV, 'Panel voltage', D.solar), Q(L(t, S.pvI, 'Panel current', D.ac))], lay('V', two(0, 0, 'V', 'A'))]],
    buck: ['Buck converter', 'Duty cycle and coil current.', (r, t, S) => [[L(t, S.duty, 'Duty cycle', D.solar), Q(L(t, S.iL, 'Coil current', D.bat))], lay('', two(0, 0, 'Duty cycle', 'A'))]],
    battery: ['Battery', 'Charge level and terminal voltage.', (r, t, S) => [[L(t, S.soc, 'Charge level', D.bat, { fill: 'tozeroy' }), Q(L(t, S.batV, 'Terminal voltage', D.ac))], lay('%', two(0, 0, 'Charge, %', 'V'))]],
    eff: ['Efficiency', 'Useful power out divided by power in, for each stage.', (r, t, S) => [[L(t, S.mpptEff, 'MPPT tracking', D.solar), L(t, S.buckEff, 'Buck converter', D.bat), L(t, S.invEff, 'Inverter', D.ac)], lay('%', { yaxis: { title: { text: '%' }, range: [60, 101], gridcolor: D.gy } })]],
    loss: ['Where the energy went', 'From the sunlight the panels are rated for, down to what the home received.', (r) => { const E = r.energy, k = x => +(x / 1000).toFixed(3); const s = [['Rated for this sunlight', k(E.nominal)], ['Dust', k(E.nominal - E.afterSoil)], ['Glass reflection', k(E.afterSoil - E.afterGlass)], ['Heat and low light', k(E.afterGlass - E.pvAvail - E.arrayLoss)], ['Wiring and mismatch', k(E.arrayLoss)], ['Battery full, not used', k(E.curtail)], ['MPPT tracking', k(E.mpptLoss)], ['Buck converter', k(E.buckLoss)], ['Battery', k(E.batLossR + E.batLossC)], ['Inverter', k(E.invLoss)], ...(Math.abs(E.dChem) < 5 ? [] : [[E.dChem < 0 ? 'Taken from the battery’s charge' : 'Left in the battery', k(Math.abs(E.dChem))]]), ['Delivered to the home', k(E.invOut)]].reverse(); return [[{ type: 'bar', orientation: 'h', y: s.map(a => a[0]), x: s.map(a => a[1]), text: s.map(a => a[1].toFixed(2) + ' kWh'), textposition: 'outside', cliponaxis: false, marker: { color: s.map(a => /Rated/.test(a[0]) ? D.solar : /Deliv/.test(a[0]) ? D.ac : /charge|Left/.test(a[0]) ? '#1fb97e' : D.bar) }, hoverinfo: 'y+text' }], lay('', { hovermode: 'closest', margin: { l: 190, r: 80, t: 10, b: 38 }, xaxis: { title: { text: 'kWh' }, gridcolor: D.gx }, yaxis: { automargin: true } })]; }]
  };
  G.draw = async (el, key, run) => { await G.load(); const S = run.series, t = run.ts.map(x => new Date((x + IST) * 1000).toISOString().slice(0, 19)); const [d, l] = G.list[key][2](run, t, S); d.forEach(gap); await Plotly.react(el, d, l, { responsive: true, displaylogo: false, modeBarButtonsToRemove: ['lasso2d', 'select2d'] }); };
  const gap = x => { if (x.name) x.name += '\u2003'; }; // room between the names in the legend
  G.plain = async (el, d, l) => { await G.load(); d.forEach(gap); await Plotly.react(el, d, lay('', l), { responsive: true, displayModeBar: false }); }; G.line = L; G.C = D;
})();
