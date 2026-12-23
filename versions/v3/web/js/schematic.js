/* Labelled circuit schematic (SVG) with live values from a simulation step. */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const f = (v, d, u) => (v == null || !isFinite(v)) ? '–' : v.toFixed(d) + (u ? ' ' + u : '');

  function svg() {
    return `
<svg viewBox="0 30 1180 540" role="img" aria-label="Microgrid circuit schematic">
  <defs>
    <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="var(--ink)"/></marker>
  </defs>

  <!-- ===== PV ARRAY ===== -->
  <g transform="translate(30,70)">
    <rect class="sch-box" x="0" y="0" width="150" height="210" rx="12"/>
    ${[0, 1, 2].map(i => `<g transform="translate(25,${18 + i * 62})"><rect class="sch-comp" width="100" height="44" rx="4"/>
      ${[1, 2, 3, 4].map(k => `<line x1="${k * 20}" y1="0" x2="${k * 20}" y2="44" stroke="var(--ink)" stroke-width="1"/>`).join('')}
      <line x1="0" y1="22" x2="100" y2="22" stroke="var(--ink)" stroke-width="1"/></g>`).join('')}
    <text class="sch-label" x="75" y="232" text-anchor="middle">PV array</text>
    <text class="sch-sub" x="75" y="247" text-anchor="middle" id="sv-pvcfg">3 × 335 Wp in series</text>
  </g>
  <text class="sch-val pv" x="105" y="40" text-anchor="middle" id="sv-g">G = –</text>
  <text class="sch-val pv" x="105" y="56" text-anchor="middle" id="sv-tc">T_cell = –</text>

  <!-- PV + / - rails -->
  <path class="sch-wire" d="M180 110 H 250"/>
  <path class="sch-wire" d="M180 250 H 250"/>
  <text class="sch-sub" x="188" y="104">+</text><text class="sch-sub" x="188" y="266">−</text>
  <!-- Cin -->
  <g transform="translate(250,110)"><path class="sch-wire" d="M0 0 V 60 M-14 60 H14 M-14 70 H14 M0 70 V140"/><text class="sch-sub" x="-8" y="88" text-anchor="end">${subs('C_in')}</text></g>
  <text class="sch-val pv" x="190" y="290" id="sv-vpv">V = –</text>
  <text class="sch-val pv" x="190" y="306" id="sv-ipv">I = –</text>
  <text class="sch-val pv" x="190" y="322" id="sv-ppv">P = –</text>

  <!-- ===== BUCK ===== -->
  <rect class="sch-box" x="300" y="60" width="300" height="308" rx="14" style="fill:#ffb01f12"/>
  <text class="sch-label" x="450" y="82" text-anchor="middle">Synchronous PWM buck · 20 kHz</text>
  <path class="sch-wire" d="M250 110 H 340"/>
  <!-- Q1 high side -->
  <g transform="translate(340,110)">
    <path class="sch-wire" d="M0 0 H 20 M20 -14 V14 M26 -14 V14 M26 -8 H 46 V -0 H 60 M26 8 H46 V0"/>
    <text class="sch-sub" x="36" y="28">Q1</text>
  </g>
  <path class="sch-wire" d="M400 110 H 430"/>
  <circle cx="430" cy="110" r="3" fill="var(--ink)"/>
  <!-- Q2 low side -->
  <g transform="translate(430,110)">
    <path class="sch-wire" d="M0 0 V 50 M-14 50 H 14 M-14 56 H14 M-8 56 V 76 H 8 V 56 M0 76 V140"/>
    <text class="sch-sub" x="16" y="70">Q2</text>
  </g>
  <!-- inductor -->
  <path class="sch-wire" d="M430 110 H 450 q 8 -16 16 0 q 8 -16 16 0 q 8 -16 16 0 q 8 -16 16 0 H 560"/>
  <text class="sch-sub" x="458" y="132">L 250 µH</text>
  <text class="sch-val" x="458" y="152" id="sv-il">i_L = –</text><text class="sch-val" x="458" y="170" id="sv-rip">ΔI = –</text>
  <!-- Cout -->
  <g transform="translate(560,110)"><path class="sch-wire" d="M0 0 V 60 M-14 60 H14 M-14 70 H14 M0 70 V140"/><text class="sch-sub" x="-18" y="88" text-anchor="end">${subs('C_out')}</text></g>
  <path class="sch-wire" d="M250 250 H 640"/>
  <path class="sch-wire" d="M560 110 H 640"/>
  <!-- MPPT controller -->
  <rect class="sch-ctrl" x="320" y="262" width="220" height="80" rx="10"/>
  <text class="sch-label" x="430" y="282" text-anchor="middle">MPPT + charge controller</text>
  <text class="sch-sub" x="430" y="297" text-anchor="middle">P&amp;O, CC/CV, LVD</text>
  <text class="sch-val" x="430" y="316" text-anchor="middle" id="sv-duty">D = –</text>
  <text class="sch-val" x="430" y="333" text-anchor="middle" id="sv-mode">–</text>
  <path class="sch-gate" d="M370 262 V 132"/><path class="sch-gate" d="M470 262 V 186"/>
  <text class="sch-val" x="430" y="359" text-anchor="middle" id="sv-beff">η_buck = –</text>

  <!-- ===== DC BUS ===== -->
  <rect x="640" y="96" width="14" height="168" rx="5" fill="#ffb01f"/>
  <text class="sch-label" x="647" y="68" text-anchor="middle">48 V DC bus</text>
  <text class="sch-val" x="647" y="86" text-anchor="middle" id="sv-vbus">V_bus = –</text>

  <!-- ===== BATTERY ===== -->
  <path class="sch-wire" d="M654 200 H 700 V 360"/>
  <g transform="translate(660,360)">
    <rect class="sch-box" x="0" y="0" width="190" height="150" rx="12"/>
    ${[0, 1, 2, 3].map(i => `<g transform="translate(${30 + i * 36},40)"><line x1="0" y1="0" x2="0" y2="40" stroke="var(--ink)" stroke-width="3"/><line x1="10" y1="10" x2="10" y2="30" stroke="var(--ink)" stroke-width="5"/></g>`).join('')}
    <text class="sch-label" x="95" y="110" text-anchor="middle">LiFePO4 battery</text>
    <text class="sch-sub" x="95" y="126" text-anchor="middle" id="sv-batcfg">16S · 50 Ah · 51.2 V</text>
  </g>
  <text class="sch-val bat" x="860" y="390" id="sv-soc">SOC = –</text>
  <text class="sch-val bat" x="860" y="408" id="sv-ibat">I = –</text>
  <text class="sch-val bat" x="860" y="426" id="sv-pbat">P = –</text>
  <text class="sch-sub" x="860" y="444" id="sv-bdir"></text>

  <!-- ===== INVERTER ===== -->
  <path class="sch-wire" d="M654 130 H 740"/>
  <g transform="translate(740,70)">
    <rect class="sch-box" x="0" y="0" width="170" height="130" rx="12"/>
    <path d="M30 95 L140 30" stroke="var(--ink)" stroke-width="1.5"/>
    <text x="42" y="48" class="sch-label" style="font-size:20px">=</text>
    <path d="M100 92 q 10 -14 20 0 q 10 14 20 0" fill="none" stroke="var(--ink)" stroke-width="2"/>
    <text class="sch-label" x="85" y="150" text-anchor="middle">Inverter · H-bridge + LC</text>
    <text class="sch-sub" x="85" y="165" text-anchor="middle" id="sv-invcfg">1 kVA · 230 V · 50 Hz</text>
  </g>
  <text class="sch-val" x="750" y="258" id="sv-inv">P_ac = –</text>
  <text class="sch-val" x="750" y="274" id="sv-ieff">η_inv = –</text>

  <!-- ===== ATS, LOAD, GRID ===== -->
  <path class="sch-wire" d="M910 130 H 975"/>
  <g transform="translate(975,110)">
    <circle cx="0" cy="20" r="4" fill="var(--ink)"/><circle cx="0" cy="80" r="4" fill="var(--ink)"/><circle cx="50" cy="50" r="4" fill="var(--ink)"/>
    <line id="sv-ats" class="sch-ats" x1="50" y1="50" x2="2" y2="22" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/>
    <text class="sch-sub" x="-10" y="-6">Transfer switch</text>
  </g>
  <path class="sch-wire" d="M975 190 H 960 V 470 H 1010"/>
  <g transform="translate(1010,440)">
    <circle class="sch-comp" cx="40" cy="30" r="30"/><text x="40" y="36" text-anchor="middle" class="sch-label">~</text>
    <text class="sch-label" x="90" y="26">Grid</text><text class="sch-sub" x="90" y="42">backup</text>
  </g>
  <text class="sch-val grid" x="1010" y="525" id="sv-grid">P = –</text>
  <path class="sch-wire" d="M1025 160 H 1060"/>
  <g transform="translate(1060,110)">
    <rect class="sch-comp" x="0" y="20" width="90" height="80" rx="10"/>
    <text class="sch-label" x="45" y="56" text-anchor="middle">AC load</text>
    <text class="sch-sub" x="45" y="74" text-anchor="middle">one home</text>
  </g>
  <text class="sch-val" x="1060" y="232" id="sv-load">P = –</text>
  <text class="sch-val" x="1060" y="248" id="sv-iac">I = –</text>

  <!-- animated power-flow overlays -->
  <path class="sch-flow" id="fl-pv" stroke="#ffc247" color="#ffc247" d="M180 110 H 340"/>
  <path class="sch-flow" id="fl-buck" stroke="#ffc247" color="#ffc247" d="M430 110 H 640"/>
  <path class="sch-flow" id="fl-bat" stroke="#3fd39c" color="#3fd39c" d="M654 200 H 700 V 360"/>
  <path class="sch-flow" id="fl-inv" stroke="#7fa8ff" color="#7fa8ff" d="M654 130 H 740"/>
  <path class="sch-flow" id="fl-load" stroke="#7fa8ff" color="#7fa8ff" d="M910 130 H 975"/>
  <path class="sch-flow" id="fl-grid" stroke="#ff7d70" color="#ff7d70" d="M1010 470 H 960 V 190 H 975"/>
</svg>`;
  }

  // P_ac becomes P with a small lowered "ac"
  function subs(t) { return String(t).replace(/_([A-Za-z]+)/g, '<tspan dy="4" font-size="75%">$1</tspan><tspan dy="-4">\u200b</tspan>'); }

  const Schematic = {
    mount(el) { el.innerHTML = svg(); },
    update(el, run, i) {
      const S = run.series, P = run.params, q = id => el.querySelector('#' + id);
      if (!q('sv-g')) this.mount(el);
      const set = (id, t) => { const n = q(id); if (n && n._t !== t) { n._t = t; n.innerHTML = subs(t); } };
      set('sv-pvcfg', `${P.pv.Ns} × ${P.pv.module.Pmp} Wp series × ${P.pv.Np}`);
      set('sv-batcfg', `${P.battery.Ncell}S · ${P.battery.Ah} Ah · ${(P.battery.Ncell * 3.2).toFixed(1)} V`);
      set('sv-invcfg', `${(P.inverter.Prated / 1000).toFixed(1)} kVA · ${P.inverter.Vac} V · ${P.inverter.f} Hz`);
      set('sv-g', 'G = ' + f(S.gti[i], 0, 'W/m²')); set('sv-tc', 'T_cell = ' + f(S.tcell[i], 1, '°C'));
      set('sv-vpv', 'V = ' + f(S.pvV[i], 1, 'V')); set('sv-ipv', 'I = ' + f(S.pvI[i], 2, 'A')); set('sv-ppv', 'P = ' + f(S.pvP[i], 0, 'W'));
      set('sv-il', 'i_L ' + f(S.iL[i], 1, 'A')); set('sv-rip', 'ΔI ' + f(S.ripple[i], 1, 'A'));
      set('sv-duty', 'D = ' + f(S.duty[i], 3)); set('sv-mode', S.mode[i]);
      set('sv-beff', 'η_buck = ' + (S.buckEff[i] == null ? '–' : f(S.buckEff[i], 1, '%')));
      set('sv-vbus', f(S.busV[i], 2, 'V'));
      set('sv-soc', 'SOC = ' + f(S.soc[i], 1, '%')); set('sv-ibat', 'I = ' + f(S.batI[i], 2, 'A')); set('sv-pbat', 'P = ' + f(S.batP[i], 0, 'W')); set('sv-bdir', S.batP[i] > 0.5 ? 'charging' : S.batP[i] < -0.5 ? 'discharging' : 'idle');
      set('sv-inv', 'P_ac = ' + f(S.invAC[i], 0, 'W')); set('sv-ieff', 'η_inv = ' + (S.invEff[i] == null ? '–' : f(S.invEff[i], 1, '%')));
      set('sv-grid', 'P = ' + f(S.grid[i], 0, 'W')); set('sv-load', 'P = ' + f(S.load[i], 0, 'W')); set('sv-iac', 'I_ac = ' + f(S.iac[i] + S.grid[i] / (P.inverter.Vac * P.inverter.PF), 2, 'A'));
      const ats = q('sv-ats'); const onGrid = S.invAC[i] < 0.5 && S.grid[i] > 0;
      ats.setAttribute('x2', 2); ats.setAttribute('y2', onGrid ? 78 : 22);
      const fl = (id, p, rev) => { const n = q(id); n.classList.toggle('on', Math.abs(p) > 0.5); n.classList.toggle('off', Math.abs(p) <= 0.5); n.classList.toggle('rev', !!rev); };
      fl('fl-pv', S.pvP[i]); fl('fl-buck', S.pvP[i]); fl('fl-bat', S.batP[i], S.batP[i] < 0);
      fl('fl-inv', S.invDC[i]); fl('fl-load', S.invAC[i]); fl('fl-grid', S.grid[i]);
    }
  };
  window.GGSchematic = Schematic;
})();
