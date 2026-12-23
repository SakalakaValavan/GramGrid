/*
 * Validation suite for the GramGrid engine. Shared by the browser (Validation page)
 * and Node (tests/validate_node.js). Each check compares a model output with an
 * independent reference: datasheet values, analytical formulas, or a second
 * method (switching-level vs averaged model, OCV integral vs accounted energy).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'));
  else root.GGValidation = factory(root.GGEngine);
})(typeof self !== 'undefined' ? self : this, function (GG) {
  'use strict';

  // Best-point energy of three Canadian Solar CS6U-335P modules (CEC database) worked out hour by hour with
  // pvlib 0.16 (tools/check_with_pvlib.py): 2 % dust, 3 % reflection, 7 % array losses, SAM's NOCT temperature model.
  const PVLIB = { last: '2026-12-22', kWh: 1767.5 };

  function check(group, name, got, ref, tolPct, unit, note, absTol) {
    const err = ref === 0 ? Math.abs(got) : Math.abs(got - ref) / Math.abs(ref) * 100;
    const pass = absTol != null ? Math.abs(got - ref) <= absTol : err <= tolPct;
    return { group, name, got, ref, errPct: ref === 0 ? null : err, tol: absTol != null ? '±' + absTol + ' ' + unit : '±' + tolPct + '%', unit, pass, note };
  }
  function bound(group, name, got, lo, hi, unit, note) {
    return { group, name, got, ref: lo + ' to ' + hi, errPct: null, tol: 'range', unit, pass: got >= lo && got <= hi, note };
  }

  function componentTests(params) {
    const P = GG.deepMerge(GG.DEFAULTS, params || {});
    const out = [];
    const pv = new GG.PVArray(Object.assign({}, P.pv, { lossPct: 0 })), m = pv.m, Ns = P.pv.Ns, Np = P.pv.Np;
    // --- PV at STC vs datasheet
    const stc = pv.state(1000, 25), mpp = pv.mpp(stc);
    out.push(check('PV model', 'Short-circuit current at STC', pv.current(0, stc), m.Isc * Np, 0.5, 'A', 'Datasheet Isc × parallel strings'));
    out.push(check('PV model', 'Open-circuit voltage at STC', mpp.Voc, m.Voc * Ns, 0.5, 'V', 'Datasheet Voc × series modules'));
    out.push(check('PV model', 'Maximum power at STC', mpp.P, m.Pmp * Ns * Np, 0.5, 'W', 'Datasheet Pmp × modules'));
    out.push(check('PV model', 'MPP voltage at STC', mpp.V, m.Vmp * Ns, 1.0, 'V', 'Datasheet Vmp × series modules'));
    out.push(check('PV model', 'MPP current at STC', mpp.I, m.Imp * Np, 1.0, 'A', 'Datasheet Imp × strings'));
    // --- temperature and irradiance behaviour
    const hot = pv.state(1000, 50), vocHot = pv.voc(hot);
    out.push(check('PV model', 'Voc at 50 °C cell temperature', vocHot, Ns * m.Voc * (1 + m.kVpct / 100 * 25), 1.0, 'V', 'Datasheet temperature coefficient of Voc'));
    const half = pv.state(500, 25);
    out.push(check('PV model', 'Isc at 500 W/m²', pv.current(0, half), 0.5 * m.Isc * Np, 0.5, 'A', 'Photocurrent is linear in irradiance'));
    const pHot = pv.mpp(hot).P;
    out.push(check('PV model', 'Pmax at 50 °C (power temp. coefficient)', pHot, m.Pmp * Ns * Np * (1 - 0.0040 * 25), 3.0, 'W', 'Typical poly-Si γ ≈ −0.40 %/°C (not on this datasheet set; 3% band)'));

    // --- a whole year against an independent solar library, for the standard design and the stored Sulur weather
    const Y = typeof GG_YEAR !== 'undefined' ? GG_YEAR : null;
    if (Y && Y.last === PVLIB.last) {
      const D = GG.DEFAULTS.pv, a = new GG.PVArray(D), keep = (1 - D.soilingPct / 100) * (1 - D.reflectPct / 100); let kWh = 0;
      Y.gti.forEach((g, i) => { if (g > 0) kWh += a.mpp(a.state(g * keep, a.cellTemp(g, Y.t10[i] / 10, Y.w10[i] / 10))).P / 1000; });
      out.push(check('PV model', 'Panel energy over a year vs pvlib', kWh, PVLIB.kWh, 2.0, 'kWh', 'Standard design, same weather and losses. pvlib 0.16 with a 335 W module from the CEC database'));
    }

    // --- MPPT from cold start at 800 W/m², 35 °C cell
    {
      const s = pv.state(800, 35), ref = pv.mpp(s);
      let V = 0.8 * ref.Voc, dir = -1, Pp = 0, sum = 0, n = 0;
      for (let k = 0; k < 600; k++) {
        const p = V * pv.current(V, s);
        if (k >= 300) { sum += p; n++; }
        if (p < Pp) dir = -dir; Pp = p; V += dir * P.mppt.dV;
      }
      out.push(bound('MPPT', 'P&O steady-state tracking efficiency', 100 * sum / n / ref.P, 99.0, 100.0001, '%', 'Average harvested / true MPP from golden-section search'));
    }

    // --- Buck: switching-level vs averaged
    {
      const sw = GG.simulateBuckSwitching({ params: P, G: 800, Tamb: 30, soc: 60, PinvDC: 0, periods: 1200 });
      out.push(check('Buck converter', 'Mean inductor current: switching vs averaged', sw.avgIL, sw.averaged.IL, 2.0, 'A', 'Same Vin, Pin, Vout; conduction losses only (switching loss not in waveform)'));
      out.push(check('Buck converter', 'Duty cycle: PI loop vs volt-second balance', sw.D, sw.averaged.D, 1.5, '', 'D = (Vo + IL·R)/Vin'));
      out.push(check('Buck converter', 'Inductor ripple: simulated vs ΔI = (Vin−Vo)D/(L·fsw)', sw.rippleSim, sw.rippleTheory, 5.0, 'A', 'Analytical ripple ignores resistive drops'));
      out.push(check('Buck converter', 'PV voltage regulated to MPPT reference', sw.avgVpv, sw.Vref, 0.5, 'V', 'PI voltage loop'));
      const ideal = GG.buckAveraged(GG.deepMerge(P.buck, { Rds: 0, RL: 0, tSw: 0, Pfix: 0 }), 100, 600, 52);
      out.push(check('Buck converter', 'Lossless limit: D = Vo/Vin', ideal.D, 0.52, 0.01, '', 'Ideal buck transfer ratio'));
      const lossy = GG.buckAveraged(P.buck, 110, 800, 53);
      out.push(bound('Buck converter', 'Full-load efficiency (800 W in)', 100 * lossy.eff, 95, 99.5, '%', 'Typical for a 1 kW synchronous buck at 20 kHz'));
    }

    // --- Battery and inverter
    {
      const bat = new GG.Battery(P.battery), E0 = bat.ocv();
      const r = bat.solveP(500);
      out.push(check('Battery', 'Terminal power = Vt·I for 500 W charge', r.Vt * r.I, 500, 1e-6, 'W', 'Quadratic Thevenin solution'));
      out.push(check('Battery', 'Terminal voltage = OCV + I·R', r.Vt, E0 + r.I * P.battery.R, 1e-9, 'V', 'Kirchhoff voltage law'));
      const inv = GG.inverterDC(P.inverter, P.inverter.Prated);
      out.push(bound('Inverter', 'Efficiency at rated power', 100 * inv.eff, 90, 97.5, '%', 'Loss model P0 + k1·P + k2·P²/Prated'));
      const back = GG.inverterACforDC(P.inverter, inv.Pdc);
      out.push(check('Inverter', 'Inverse model round-trip', back, P.inverter.Prated, 1e-6, 'W', 'AC(DC(P)) = P'));
    }
    return out;
  }

  function runTests(run) {
    if (!run) return [];
    const out = [], B = run.balance;
    out.push(check('Energy balance', 'System residual (PV + grid = load + losses + ΔE_battery)', B.residual, 0, 0, 'Wh', 'Summed over the whole run', 1e-6));
    out.push(check('Energy balance', 'Worst single-step power residual', run.maxResidualW, 0, 0, 'W', 'Every time step', 1e-6));
    out.push(check('Battery', 'Stored energy: accounted vs ∫OCV dQ', run.battery.eChemAccounted, run.battery.eOcvIntegral || 1e-9, 1.0, 'Wh',
      'Independent integral of the OCV curve between initial and final SOC', Math.abs(run.battery.eOcvIntegral) < 5 ? 1 : null));
    out.push(check('Weather input', 'Irradiance energy kept by interpolation', run.input.eInterp, run.input.eData, 2.0, 'Wh/m²', 'Hourly means placed at mid-hour, linear interpolation'));
    const S = run.series;
    out.push(bound('Battery', 'SOC stays within limits', S.soc.reduce((a, b) => Math.min(a, b), Infinity), run.params.battery.socMin - 0.01, run.params.battery.socMax + 0.01, '%', 'Charge controller CV/LVD'));
    const dMax = S.duty.reduce((a, b) => Math.max(a, b), -Infinity);
    out.push(bound('Buck converter', 'Duty cycle never exceeds Dmax', dMax, 0, run.params.buck.Dmax, '', 'Converter constraint'));
    return out;
  }

  return { componentTests, runTests };
});
