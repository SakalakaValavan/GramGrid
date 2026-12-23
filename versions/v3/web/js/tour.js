/* "Explain" page: nine short steps that follow the power from the sun to the home.
   Each step has something simple to say, one moving picture, live numbers, and a deeper answer if someone asks. */
(function () {
  'use strict';
  const { C } = window.Viz, V = window.Viz, W = v => Math.round(v).toLocaleString('en-IN') + ' W', f = (v, d = 1) => (+v).toFixed(d), argmax = (a, ok = () => true) => { let b = -1; a.forEach((x, i) => { if (ok(i) && (b < 0 || x > a[b])) b = i; }); return Math.max(0, b); };
  const atHour = (r, h) => { let b = 0, bd = 1e12; r.ts.forEach((t, i) => { const d = Math.abs(((t + 19800) % 86400) / 3600 - h); if (d < bd) { bd = d; b = i; } }); return b; };
  let phase = 0, climb = null;
  const T = [
    { id: 'sun', short: 'Sunlight', at: r => atHour(r, 9.5), shot: 'sun', title: 'It starts with real sunlight',
      say: () => Weather.site.kind === 'monthly' ? `The app takes the average sunlight you gave for ${Weather.name} in each month and works out a typical day from it, hour by hour.` : `The app takes the real ${Weather.site.kind === 'hourly' ? 'readings' : 'weather'} for ${Weather.name}: sunlight${Weather.site.kind === 'hourly' ? ' and temperature' : ', temperature and wind'} for every hour of that day. Nothing here is a made-up sunny day.`,
      pic: (r, i) => V.day(r, 'gti', i, { color: C.solar, label: 'Sunlight through the day', h: 165 }), cap: 'Sunlight on the panels through the day',
      facts: (r, i) => [[Math.round(r.series.gti[i]) + ' W', 'on every square metre'], [f(r.series.tamb[i], 0) + ' °C', 'air temperature']],
      ask: '<p>The hourly values come from Open-Meteo for 11.03° N, 77.13° E. They are from a weather model that uses satellite and ground observations, not from a sensor on a roof. They give sunlight on a surface tilted 11° to the south, the same tilt as the panels.</p><p>The model runs in one-minute steps, so hourly values are placed at the middle of their hour and joined with straight lines. One of the checks confirms this keeps the day’s energy the same.</p>' },
    { id: 'panel', short: 'Panels', at: r => atHour(r, 10.75), shot: 'panels', bench: 'panel', title: 'The panels turn light into electricity',
      say: 'Light passes through the glass and knocks electrons loose inside the blue silicon cells. The silver lines collect them. That flow of electrons is electric current.',
      pic: (r, i) => gauge(r.series.pvP[i], r.pvRatedW, C.solar), cap: 'Power now, compared with the panels’ rating',
      facts: (r, i) => [[W(r.series.pvP[i]), 'from ' + r.params.pv.Ns * r.params.pv.Np + ' panels'], [f(r.series.tcell[i], 0) + ' °C', 'panel temperature']],
      ask: '<p>Each cell follows the single-diode equation:</p><p class="eq">I = I<sub>ph</sub> − I<sub>0</sub>[e<sup>(V+IR<sub>s</sub>)/a</sup> − 1] − (V+IR<sub>s</sub>)/R<sub>sh</sub></p><p>The unknown values are solved from the datasheet of a 335 W module, so the curve passes exactly through its rated points. Hot panels make less: about 0.31% less voltage for every extra degree.</p>' },
    { id: 'mppt', short: 'MPPT', at: r => atHour(r, 10), shot: 'converter', title: 'The controller hunts for the best point',
      say: 'A panel gives its most power at one exact voltage, and that point moves with the weather. The controller nudges the voltage, checks if power went up, and keeps going that way. It is like climbing a hill in fog.',
      pic: (r, i) => { const s = pvAt(r, i); climb = s && { s, V: s.mpp.Voc * .82, dir: -1, P: 0 }; return s ? V.hill(s.curve, s.mpp.Voc * .82, 0, s.mpp) : '<p class="quiet">No sun at this time. Move the time slider to the day.</p>'; }, live: hillStep, cap: 'Panel power at each voltage. The dot is the controller searching.',
      facts: (r, i) => [[f(r.series.pvV[i], 0) + ' V', 'chosen voltage'], [r.kpi.mpptEff == null ? '–' : f(r.kpi.mpptEff, 2) + '%', 'of the best possible, over the day']],
      ask: '<p>MPPT means maximum power point tracking. The method is perturb and observe: change the voltage by 0.5 V, measure power, and reverse direction if power fell.</p><p>When the battery is full the controller moves away from the best point on purpose, so the panels only make what the home needs.</p>' },
    { id: 'buck', short: 'Converter', at: r => atHour(r, 10), shot: 'converter', bench: 'buck', title: 'The converter steps the voltage down',
      say: 'The panels give a high voltage and the battery needs a lower one. A switch turns on and off 20,000 times a second, and the copper coil smooths the pulses into a steady lower voltage.',
      pic: (r, i) => r.series.duty[i] ? V.pwm(r.series.duty[i], 0, r.series.pvV[i], r.series.busV[i]) : '<p class="quiet">The converter is off, because there is no sun at this time.</p>', live: (el, r, i, dt) => { if (r.series.duty[i]) { phase = (phase + dt * .55) % 1; el.innerHTML = V.pwm(r.series.duty[i], phase, r.series.pvV[i], r.series.busV[i]); } }, cap: 'Gold: pulses from the switch. Green: the smooth result.',
      facts: (r, i) => [[f(r.series.pvV[i], 0) + ' V → ' + f(r.series.busV[i], 0) + ' V', 'in and out'], [r.series.buckEff[i] ? f(r.series.buckEff[i], 1) + '%' : '–', 'of the power gets through']],
      ask: '<p class="eq">V<sub>out</sub> ≈ D × V<sub>in</sub></p><p>D is the duty cycle, the share of time the switch is on. This is a synchronous buck converter with a 250 µH coil. The model includes heat lost in the switches and coil, switching loss, and a small fixed loss. The Converter lab on the Engineering page shows the waveforms.</p>' },
    { id: 'battery', short: 'Battery', at: r => argmax(r.series.batP), shot: 'battery', bench: 'battery', title: 'The battery saves the sun for later',
      say: 'Whatever the home does not use goes into the battery. After sunset the battery gives it back. It never goes below 20% or above 95%, because that keeps the cells healthy.',
      pic: (r, i) => V.day(r, 'soc', i, { color: C.bat, min: 0, max: 108, h: 175, lines: [[r.params.battery.socMax, 'full, ' + r.params.battery.socMax + '%'], [r.params.battery.socMin, 'stops here, ' + r.params.battery.socMin + '%']], label: 'Battery charge through the day' }), cap: 'Battery charge through the day',
      facts: (r, i) => [[Math.round(r.series.soc[i]) + '%', r.series.batP[i] > 3 ? 'and charging' : r.series.batP[i] < -3 ? 'and supplying the home' : 'and resting'], [f(r.params.battery.Ah * r.params.battery.Ncell * 3.2 / 1000, 2) + ' kWh', 'when completely full']],
      ask: '<p>It has 16 lithium iron phosphate (LiFePO4) cells in series, 51.2 V in all.</p><p class="eq">V = E(SOC) + I × R</p><p>E comes from a charge and voltage table for this cell type, and R is 0.05 Ω. Charging is limited by current first, then by voltage (CC/CV). At 20% the low-voltage cut-off opens and it reconnects at 30%.</p>' },
    { id: 'inverter', short: 'Inverter', at: r => atHour(r, 18.5), shot: 'inverter', bench: 'inverter', title: 'The inverter makes household power',
      say: 'Batteries and panels give direct current, which flows one way. Fans and fridges need alternating current. The inverter flips the direction 100 times a second to make a smooth 230 V wave.',
      pic: (r, i) => V.sine(0, r.series.invAC[i] > .5), live: (el, r, i, dt) => { phase += dt * 3; el.innerHTML = V.sine(phase, r.series.invAC[i] > .5); }, cap: 'The voltage wave at the socket, slowed down',
      facts: (r, i) => [[W(r.series.invAC[i]), 'to the home now'], [r.kpi.invEff == null ? '–' : f(r.kpi.invEff, 1) + '%', 'efficiency over the day']],
      ask: '<p>Four switches in an H-bridge chop the 51 V DC into pulses, a filter smooths them, and the voltage is raised to 230 V at 50 Hz.</p><p class="eq">P<sub>loss</sub> = P<sub>0</sub> + k<sub>1</sub>P + k<sub>2</sub>P²/P<sub>rated</sub></p><p>The model works with average power, so it does not simulate each switching pulse of the inverter.</p>' },
    { id: 'home', short: 'Home', at: r => atHour(r, 19.5), shot: 'room', title: 'The home uses what it needs',
      say: 'Use is low at night, rises for the morning, and peaks after 6 pm when the lights, fan and TV are on. The sun has set by then, and that is why the battery matters.',
      pic: (r) => V.stack(r, 350, 200).html + V.legend(['sun', 'bat', 'grid']), cap: 'Energy used each hour, and where it came from',
      facts: (r, i) => [[W(r.series.load[i]), 'being used now'], [f(r.kpi.loadKWh / (r.ts.length * r.params.sim.dtSec / 86400), 1) + ' kWh', 'used in a day']],
      ask: '<p>The hourly use is an assumed pattern for one home, not a meter reading. You can change it with real appliances on the Simulate page.</p>' },
    { id: 'grid', short: 'Grid', at: r => { const g = r.series.grid; const k = g.findIndex(x => x > 5); return k < 0 ? atHour(r, 22) : Math.min(k + 25, g.length - 1); }, shot: 'grid', title: 'The grid is only the backup',
      say: r => r.kpi.gridKWh > .005 ? 'When the battery reaches 20% the switchboard moves the home over to the TNEB line. The lights stay on, and the battery waits for the morning sun.' : 'If the battery reached 20%, the switchboard would move the home over to the TNEB line. On this day that was not needed.',
      pic: (r, i) => V.day(r, 'grid', i, { color: C.grid, h: 160, max: Math.max(300, ...r.series.grid) * 1.1, label: 'Grid power through the day' }), cap: 'Power taken from the grid through the day',
      facts: (r) => [[f(r.kpi.gridKWh, 2) + ' kWh', 'bought from the grid'], [f(Math.max(0, r.kpi.loadKWh - r.kpi.gridKWh - r.kpi.unservedKWh), 2) + ' kWh', 'not bought, thanks to solar']],
      ask: '<p>A transfer switch picks one source at a time for each part of the load. The model sends no power back to the grid, so spare solar on a full battery is not used. A real home could sell it with net metering.</p>' },
    { id: 'day', short: 'Result', at: r => atHour(r, 16.6), shot: 'wide', title: r => `The sun ran ${Math.round(r.kpi.solarFraction)}% of this home`,
      say: r => `On this day the panels made ${f(r.kpi.pvYieldKWh, 2)} kWh and the home used ${f(r.kpi.loadKWh, 2)} kWh. The energy going in and out matches to the last fraction of a watt-hour, so the model is not hiding anything.`,
      pic: r => bars(r), cap: 'What the sun offered and where it went',
      facts: (r) => [['₹' + Math.round(r.energy.invOut / 1000 * r.params.econ.tariff), 'saved, at ₹' + r.params.econ.tariff + ' a unit'], [f(r.energy.invOut / 1000 * r.params.econ.co2, 1) + ' kg', 'less CO₂ from power stations']],
      ask: '<p>Energy balance for the whole run:</p><p class="eq">solar + grid = home + losses + change in battery</p><p>The leftover is less than a millionth of a watt-hour. The Checks tab on the Engineering page compares 26 results with datasheets, formulas or a second method.</p><p>One good day looks better than a whole year, because the day starts with a 60% charged battery. The Year page shows the fair long-term figure.</p>', end: true }
  ];
  function gauge(v, max, col) { const p = Math.min(1, v / max); return `<div class="gauge"><div style="width:${(p * 100).toFixed(1)}%;background:${col}"></div></div><div class="gauge-n"><span>${W(v)}</span><span>${W(max)} rated</span></div>`; }
  function bars(r) { const E = r.energy, tot = E.pvAvail || 1, loss = E.mpptLoss + E.buckLoss + E.batLossR + E.batLossC + E.invLoss, L = [['The sun offered', E.pvAvail, C.solar], ['Reached the home', E.invOut, C.ac], ['Lost as heat', loss, '#93a5a0'], ['Not used, battery full', E.curtail, '#c8d3d0']]; return `<div class="hbars">${L.map(a => `<div><span>${a[0]}</span><b>${f(a[1] / 1000, 2)} kWh</b><i style="width:${(Math.min(1, a[1] / tot) * 100).toFixed(1)}%;background:${a[2]}"></i></div>`).join('')}</div>`; }
  function pvAt(r, i) { const G = r.series.gti[i] * (1 - r.params.pv.soilingPct / 100) * (1 - r.params.pv.reflectPct / 100); if (G < 5) return null; const pv = App.pv(r), s = pv.state(G, r.series.tcell[i]); return { pv, s, mpp: pv.mpp(s), curve: pv.curve(s, 90) }; }
  let acc = 0; function hillStep(el, r, i, dt) { // the dot runs the same perturb-and-observe rule as the engine, slowed down
    if (!climb) return; acc += dt; if (acc < .07) return; acc = 0; const { s } = climb, p = climb.V * s.pv.current(climb.V, s.s); if (p < climb.P) climb.dir = -climb.dir; climb.P = p; const far = Math.abs(climb.V - s.mpp.V) > 6; climb.V += climb.dir * (far ? 1.1 : .9);
    const d = el.querySelector('#hillDot'); if (d) { const mV = s.curve.V[90] * 1.02, mP = Math.max(...s.curve.P) * 1.16; d.setAttribute('cx', (climb.V / mV * 340).toFixed(1)); d.setAttribute('cy', (150 - p / mP * 140).toFixed(1)); }
  }
  // text pinned to the close-up models
  const LAB = { panel: [['glass', 'Tough glass'], ['cells', 'Silicon cells, where light becomes current'], ['back', 'Backing sheet']], buck: [['in', 'From the panels'], ['q1', 'Main switch'], ['q2', 'Second switch'], ['L', 'Copper coil'], ['C', 'Capacitor'], ['out', 'To the battery', 78]], battery: [['bms', 'Battery protection board'], ['cell', 'One cell, 3.2 V'], ['bar', 'Copper links']], inverter: [['pwm', 'Chopped DC'], ['sine', 'Smooth AC'], ['sw', 'Four switches'], ['fil', 'Filter']] };
  const val = (x, r) => typeof x === 'function' ? x(r) : x;
  const Tour = window.Tour = { steps: T, k: 0, bars, atHour };
  const $ = s => document.querySelector(s);
  Tour.init = () => {
    $('#tourRail').innerHTML = T.map((s, i) => `<button type="button" data-k="${i}" aria-label="Step ${i + 1}: ${s.short}"><i></i><span>${s.short}</span></button>`).join('');
    $('#tourRail').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { Tour.auto(false); Tour.go(+b.dataset.k); } });
    $('#tPrev').onclick = () => { Tour.auto(false); Tour.go(Tour.k - 1); }; $('#tNext').onclick = () => { Tour.auto(false); T[Tour.k].end ? App.go('village') : Tour.go(Tour.k + 1); };
    $('#tIn').onclick = () => { Tour.inside = !Tour.inside; view(); };
    addEventListener('keydown', e => { if (App.page !== 'explain' || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.target.closest('dialog')) return; if (/^(Arrow(Left|Right)|Page(Up|Down))$/.test(e.key)) Tour.auto(false); if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); if (!T[Tour.k].end) Tour.go(Tour.k + 1); } if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); Tour.go(Tour.k - 1); } });
    if (Stage.ok) for (const b in LAB) LAB[b].forEach(([k, t, up]) => App.label(Bench.at[b][k], t, { bench: b, up, when: () => true }));
  };
  // hands-free: each step stays long enough to read it aloud
  let autoT = 0; const line = () => { const n = val(T[Tour.k].say, App.run).split(' ').length; autoT = setTimeout(() => { if (T[Tour.k].end) return Tour.auto(false); Tour.go(Tour.k + 1); line(); }, Math.max(8000, 2500 + n * 300)); };
  Tour.auto = v => { clearTimeout(autoT); if (Tour.playing === v) return; Tour.playing = v; const b = $('#auto'); b.textContent = v ? 'Stop' : 'Play all steps'; b.setAttribute('aria-pressed', !!v); if (v) { if (T[Tour.k].end) Tour.go(0); line(); } };
  function view() { const s = T[Tour.k]; clearTimeout(Tour.tm); $('#tIn').hidden = !s.bench || !Stage.ok; $('#tIn').textContent = Tour.inside ? 'Back to the house' : 'Look inside'; if (s.bench && Tour.inside) Bench.open(s.bench); else Bench.close(); App.sky(); }
  Tour.go = (k, now) => {
    k = Math.max(0, Math.min(T.length - 1, k)); Tour.k = k; const s = T[k], r = App.run; if (!r) return; App.pause(); App.seek(s.at(r));
    $('#tourRail').querySelectorAll('button').forEach((b, i) => { b.classList.toggle('done', i < k); b.setAttribute('aria-current', i === k ? 'step' : 'false'); });
    Bench.close(); Tour.inside = false; Stage.fly(s.shot, { shift: App.shift('explain'), now });
    view(); if (s.bench && Stage.ok) Tour.tm = setTimeout(() => { if (App.page === 'explain' && T[Tour.k] === s) { $('.stage-view').classList.add('dive'); setTimeout(() => $('.stage-view').classList.remove('dive'), 700); setTimeout(() => { if (T[Tour.k] === s && App.page === 'explain') { Tour.inside = true; view(); } }, 260); } }, 1750);
    Tour.draw(true); $('#tCard').scrollTop = 0; $('#tPrev').disabled = k === 0; $('#tNext').textContent = s.end ? 'Now a whole village' : 'Next: ' + T[k + 1].short.toLowerCase().replace('mppt', 'MPPT');
  };
  Tour.draw = full => { const s = T[Tour.k], r = App.run, i = App.i; if (!r) return;
    if (full) { $('#tTitle').textContent = val(s.title, r); $('#tSay').textContent = val(s.say, r); $('#tCap').textContent = s.cap; $('#tAsk').innerHTML = s.ask; const b = $('#tCard .body'); b.classList.remove('in'); void b.offsetWidth; b.classList.add('in'); $('#tMore').open = false; }
    $('#tPic').innerHTML = s.pic(r, i); $('#tFacts').innerHTML = s.facts(r, i).map(a => `<div><b>${a[0]}</b><span>${a[1]}</span></div>`).join(''); };
  Tour.tick = dt => { const s = T[Tour.k]; if (s.live && !App.still) s.live($('#tPic'), App.run, App.i, dt); };
})();
