/*
 * GramGrid 1 kW Solar Microgrid - electrical simulation engine
 * Runs in the browser (window.GGEngine) and in Node (require) for validation.
 *
 * Signal chain:  PV array -> P&O MPPT -> synchronous PWM buck -> 48 V DC bus
 *                DC bus <-> LiFePO4 battery (charge controller: CC/CV, LVD)
 *                DC bus -> single-phase inverter -> AC load  (+ grid backup via transfer switch)
 *
 * Every number this engine outputs is computed from the models below and the
 * input time series (weather). Nothing is hard-coded as a "result".
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.GGEngine = factory(); root.GGEngine.factorySource = factory.toString(); }  // source text lets jobs.js start a worker without a server
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const Q_E = 1.602176634e-19;   // electron charge, C
  const K_B = 1.380649e-23;      // Boltzmann constant, J/K
  const T_REF = 298.15;          // STC cell temperature, K
  const G_REF = 1000;            // STC irradiance, W/m^2

  // ------------------------------------------------------------------
  // Default parameters (all editable from the UI)
  // ------------------------------------------------------------------
  const DEFAULTS = {
    site: { name: 'Sulur, Coimbatore, Tamil Nadu', lat: 11.03, lon: 77.13, tilt: 11, azimuth: 0 },
    pv: {
      // Representative datasheet values of a generic 72-cell poly-Si 335 Wp module.
      module: { Pmp: 335, Vmp: 37.4, Imp: 8.96, Voc: 46.1, Isc: 9.47,
                kIpct: 0.05, kVpct: -0.31, Ncells: 72, NOCT: 45, n: 1.3, areaM2: 1.94 },
      Ns: 3, Np: 1,          // 3 in series -> 1005 Wp, Vmp ~ 112 V
      soilingPct: 2,         // irradiance lost to soiling before reaching the cells
      reflectPct: 3,         // light reflected by the glass over a year (pvlib's physical IAM model gives 3.0 % for this site and tilt)
      lossPct: 7             // power lost between the modules and the converter. PVWatts defaults: mismatch 2, wiring 2,
                             // connectors 0.5, first-year light fade 1.5, label tolerance 1 (6.8 % together)
    },
    buck: { fsw: 20000, L: 250e-6, RL: 0.025, Rds: 0.040, tSw: 80e-9, Pfix: 1.5,
            Dmax: 0.95, Cin: 470e-6, Cout: 220e-6 },
    mppt: { dV: 0.5, iterPerStep: 30 },
    battery: { Ncell: 16, Ah: 50, R: 0.05, etaC: 0.99, socInit: 60, socMin: 20,
               socReconnect: 30, socMax: 95, VcvCell: 3.55, VminCell: 2.80,
               cRateCh: 0.5, cRateDis: 1.0 },
    inverter: { Prated: 1000, Vac: 230, f: 50, PF: 0.95, P0: 8, k1: 0.02, k2: 0.03 },
    load: { // hourly average AC demand in W (hour 0 = 00:00-01:00 local time)
      profileW: [80, 70, 70, 70, 70, 100, 200, 250, 180, 150, 140, 160,
                 180, 170, 160, 170, 200, 320, 450, 480, 400, 280, 160, 100],
      scale: 1.0
    },
    grid: { available: true, outageHours: '' },
    // Economics/CO2 are user inputs: tariff in Rs/kWh, grid CO2 factor in kg/kWh
    // (default 0.675 = CEA CO2 Baseline Database v22, FY2025-26 weighted average), capex in Rs (0 = not set).
    econ: { tariff: 6.0, co2: 0.675, capexRs: 0 },
    sim: { dtSec: 60 }
  };

  // Typical LiFePO4 open-circuit voltage per cell vs SOC (%), resting.
  const LFP_OCV = {
    soc: [0, 5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 100],
    v:   [2.50, 3.00, 3.18, 3.24, 3.27, 3.29, 3.30, 3.31, 3.32, 3.33, 3.36, 3.40, 3.55]
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function deepMerge(base, over) {
    const out = clone(base);
    (function m(a, b) {
      for (const k in b) {
        if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') m(a[k], b[k]);
        else a[k] = b[k];
      }
    })(out, over || {});
    return out;
  }
  function interp(xs, ys, x) {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
    let i = 1; while (xs[i] < x) i++;
    const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
    return ys[i - 1] + t * (ys[i] - ys[i - 1]);
  }

  // ------------------------------------------------------------------
  // PV: single-diode five-parameter model
  //   I = Iph - I0 [exp((V + I Rs)/(n Nc Vt)) - 1] - (V + I Rs)/Rsh
  // Parameters extracted from datasheet so that the model passes exactly
  // through (0,Isc), (Voc,0), (Vmp,Imp) and has dP/dV = 0 at Vmp.
  // ------------------------------------------------------------------
  function extractPV(m) {
    const a = m.n * m.Ncells * K_B * T_REF / Q_E;
    function solveForRs(Rs) {
      let Rsh = 500, Iph = m.Isc, I0 = 0;
      for (let k = 0; k < 200; k++) {
        Iph = m.Isc * (Rsh + Rs) / Rsh;
        I0 = (Iph - m.Voc / Rsh) / (Math.exp(m.Voc / a) - 1);
        const den = Iph - I0 * (Math.exp((m.Vmp + m.Imp * Rs) / a) - 1) - m.Imp;
        if (den <= 0) return null;
        const RshNew = (m.Vmp + m.Imp * Rs) / den;
        if (Math.abs(RshNew - Rsh) < 1e-10 * Rsh) { Rsh = RshNew; break; }
        Rsh = RshNew;
      }
      if (!(Rsh > 0) || !isFinite(Rsh)) return null;
      Iph = m.Isc * (Rsh + Rs) / Rsh;
      I0 = (Iph - m.Voc / Rsh) / (Math.exp(m.Voc / a) - 1);
      // slope dP/dV at the datasheet MPP
      const e = Math.exp((m.Vmp + m.Imp * Rs) / a);
      const g = I0 / a * e + 1 / Rsh;
      const dIdV = -g / (1 + Rs * g);
      return { Rs, Rsh, Iph, I0, a, dPdV: m.Imp + m.Vmp * dIdV };
    }
    let lo = 0, hi = 0.0;
    let fLo = solveForRs(lo);
    // find upper bracket
    let step = 0.01, fHi = null;
    for (hi = step; hi < 5; hi += step) {
      const f = solveForRs(hi);
      if (!f) break;
      fHi = f;
      if (f.dPdV < 0) break;
    }
    if (!fLo || !fHi || fLo.dPdV * fHi.dPdV > 0) {
      // fallback: best |dP/dV| on a grid
      let best = fLo; for (let r = 0; r < hi; r += 0.002) { const f = solveForRs(r); if (f && Math.abs(f.dPdV) < Math.abs(best.dPdV)) best = f; }
      return best;
    }
    for (let k = 0; k < 80; k++) {
      const mid = 0.5 * (lo + hi), f = solveForRs(mid);
      if (!f) { hi = mid; continue; }
      if (f.dPdV > 0) lo = mid; else hi = mid;
    }
    return solveForRs(0.5 * (lo + hi));
  }

  // If the datasheet MPP cannot be matched exactly with the given ideality factor,
  // lower n (towards 1.0) until it can: bisection on the boundary of exact fits.
  function extractPVAuto(m) {
    let r = extractPV(m);
    if (Math.abs(r.dPdV) < 1e-3) return Object.assign(r, { n: m.n });
    let lo = 0.9, hi = m.n, best = null;
    const ok = n => { const x = extractPV(Object.assign({}, m, { n })); return x && Math.abs(x.dPdV) < 1e-3 ? x : null; };
    best = ok(lo); if (!best) return Object.assign(r, { n: m.n });
    let nBest = lo;
    for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2, x = ok(mid); if (x) { lo = mid; best = x; nBest = mid; } else hi = mid; }
    return Object.assign(best, { n: nBest });
  }

  class PVArray {
    constructor(cfg) {
      this.cfg = cfg;
      this.m = cfg.module;
      this.p = extractPVAuto(this.m);
      this.m = Object.assign({}, this.m, { n: this.p.n });
      this.Ns = cfg.Ns; this.Np = cfg.Np;
      this.ratedW = this.m.Pmp * this.Ns * this.Np;
      this.k = 1 - (cfg.lossPct || 0) / 100;   // share of the module power that reaches the converter
    }
    // NOCT model with wind and the power taken out as electricity (Duffie & Beckman, as used in NREL's SAM).
    // Weather files give wind at 10 m. On a one-storey roof it is about half of that; NOCT itself is defined at 1 m/s.
    cellTemp(G, Tamb, wind10) {
      const v = wind10 == null ? 1 : 0.51 * wind10, eta = this.m.Pmp / (1000 * this.m.areaM2);
      return Tamb + (this.m.NOCT - 20) / 800 * G * (1 - eta / 0.9) * 9.5 / (5.7 + 3.8 * v);
    }
    // module parameters at irradiance G (W/m^2, on the cells) and cell temperature Tc (degC)
    state(G, Tc) {
      const m = this.m, p = this.p;
      const T = Tc + 273.15, dT = T - T_REF;
      const a = m.n * m.Ncells * K_B * T / Q_E;
      const kI = m.kIpct / 100 * m.Isc, kV = m.kVpct / 100 * m.Voc;
      const IphT = p.Iph * (1 + kI * dT / m.Isc);
      const VocT = m.Voc + kV * dT;
      const I0 = (IphT - VocT / p.Rsh) / (Math.exp(VocT / a) - 1);
      return { Iph: IphT * G / G_REF, I0, a, Rs: p.Rs, Rsh: p.Rsh, G, Tc };
    }
    moduleCurrent(V, s) {
      let I = Math.max(0, s.Iph - V / s.Rsh);
      for (let k = 0; k < 50; k++) {
        const x = (V + I * s.Rs) / s.a;
        const e = Math.exp(Math.min(x, 700));
        const f = s.Iph - s.I0 * (e - 1) - (V + I * s.Rs) / s.Rsh - I;
        const df = -s.I0 * s.Rs / s.a * e - s.Rs / s.Rsh - 1;
        const dI = f / df;
        I -= dI;
        if (Math.abs(dI) < 1e-10) break;
      }
      return I;
    }
    current(V, s) {           // array current at array voltage V
      if (s.Iph <= 0) return 0;
      return this.k * this.Np * this.moduleCurrent(V / this.Ns, s);
    }
    voc(s) {
      if (s.Iph <= 0) return 0;
      let lo = 0, hi = 1.3 * this.m.Voc * this.Ns;
      for (let k = 0; k < 80; k++) { const mid = (lo + hi) / 2; if (this.current(mid, s) > 0) lo = mid; else hi = mid; }
      return (lo + hi) / 2;
    }
    mpp(s) {
      const voc = this.voc(s);
      if (voc <= 0) return { V: 0, I: 0, P: 0, Voc: 0, Isc: 0 };
      const gr = (Math.sqrt(5) - 1) / 2;
      let a = 0, b = voc, c = b - gr * (b - a), d = a + gr * (b - a);
      let fc = c * this.current(c, s), fd = d * this.current(d, s);
      for (let k = 0; k < 70; k++) {
        if (fc > fd) { b = d; d = c; fd = fc; c = b - gr * (b - a); fc = c * this.current(c, s); }
        else { a = c; c = d; fc = fd; d = a + gr * (b - a); fd = d * this.current(d, s); }
      }
      const V = (a + b) / 2, I = this.current(V, s);
      return { V, I, P: V * I, Voc: voc, Isc: this.current(0, s) };
    }
    curve(s, n) {
      const voc = this.voc(s), V = [], I = [], P = [];
      for (let k = 0; k <= n; k++) { const v = voc * k / n, i = Math.max(0, this.current(v, s)); V.push(v); I.push(i); P.push(v * i); }
      return { V, I, P };
    }
    // highest-voltage point (right of MPP) delivering power Ptarget (used for curtailment)
    voltageForPower(s, Ptarget, mpp) {
      let lo = mpp.V, hi = mpp.Voc;
      for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2; if (mid * this.current(mid, s) > Ptarget) lo = mid; else hi = mid; }
      return (lo + hi) / 2;
    }
  }

  // ------------------------------------------------------------------
  // Synchronous PWM buck converter - averaged model with loss terms
  //   conduction: (IL^2 + dIL^2/12)(Rds + RL)   switching: 0.5 Vin IL tSw fsw   fixed: Pfix
  //   volt-second balance with drops: D = (Vout + IL (Rds + RL)) / Vin
  // ------------------------------------------------------------------
  function buckAveraged(b, Vin, Pin, Vout) {
    if (Pin <= b.Pfix || Vin <= 0) return { on: false, Pout: 0, loss: Pin > 0 ? Pin : 0, IL: 0, D: 0, ripple: 0, eff: 0 };
    const Req = b.Rds + b.RL;
    let IL = Pin / Vout, D = Vout / Vin, ripple = 0;
    for (let k = 0; k < 30; k++) {
      ripple = (Vin - Vout) * D / (b.L * b.fsw);
      const A = Req, B = Vout + 0.5 * Vin * b.tSw * b.fsw, C = b.Pfix + ripple * ripple / 12 * Req - Pin;
      const ILn = A > 1e-12 ? (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A) : -C / B;
      D = (Vout + ILn * Req) / Vin;
      if (Math.abs(ILn - IL) < 1e-12) { IL = ILn; break; }
      IL = ILn;
    }
    const pCond = (IL * IL + ripple * ripple / 12) * Req;
    const pSw = 0.5 * Vin * IL * b.tSw * b.fsw;
    const loss = pCond + pSw + b.Pfix;
    const Pout = Pin - loss;
    return { on: true, Pout, loss, pCond, pSw, pFix: b.Pfix, IL, D, ripple, eff: Pout / Pin, feasible: D <= b.Dmax };
  }
  // Pin needed for a given output power (inverse of buckAveraged), by bisection
  function buckInputFor(b, Vin, PoutTarget, Vout, PinMax) {
    let lo = 0, hi = PinMax;
    for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2; if (buckAveraged(b, Vin, mid, Vout).Pout < PoutTarget) lo = mid; else hi = mid; }
    return hi;
  }

  // ------------------------------------------------------------------
  // Battery: LiFePO4 pack, Thevenin model  Vt = OCV(SOC) + I R  (I > 0 charging)
  // ------------------------------------------------------------------
  class Battery {
    constructor(c) {
      this.c = c; this.soc = c.socInit; this.lvd = c.socInit <= c.socMin;
      this.QAs = c.Ah * 3600;
    }
    ocv(soc) { return this.c.Ncell * interp(LFP_OCV.soc, LFP_OCV.v, soc === undefined ? this.soc : soc); }
    // terminal voltage & current for a terminal power P (W, + charge), quadratic solution
    solveP(P) {
      const E = this.ocv(), R = this.c.R;
      const disc = E * E + 4 * R * P;
      const Vt = (E + Math.sqrt(Math.max(disc, 0))) / 2;
      return { Vt, I: (Vt - E) / R, E };
    }
    maxChargeP(dt) {
      const c = this.c, E = this.ocv();
      const iCrate = c.cRateCh * c.Ah;
      const iCV = (c.VcvCell * c.Ncell - E) / c.R;                         // constant-voltage limit -> taper
      const iSoc = (c.socMax - this.soc) / 100 * this.QAs / (c.etaC * dt);  // do not overshoot SOC max
      const I = Math.max(0, Math.min(iCrate, iCV, iSoc));
      return { P: (E + I * c.R) * I, I, limit: I === iCrate ? 'CC (C-rate)' : I === iCV ? 'CV taper' : 'SOC max' };
    }
    maxDischargeP(dt) {
      const c = this.c, E = this.ocv();
      if (this.lvd) return { P: 0, I: 0 };
      const iC = c.cRateDis * c.Ah;
      const iV = (E - c.VminCell * c.Ncell) / c.R;
      const iSoc = (this.soc - c.socMin) / 100 * this.QAs / dt;
      const I = Math.max(0, Math.min(iC, iV, iSoc));
      return { P: (E - I * c.R) * I, I };
    }
    // apply terminal power P for dt seconds; returns energy split
    step(P, dt) {
      const c = this.c, s = this.solveP(P);
      const I = s.I, E = s.E;
      const lossR = I * I * c.R;                       // ohmic loss, W
      let pChem, lossC = 0;
      if (I >= 0) { pChem = E * I * c.etaC; lossC = E * I * (1 - c.etaC); this.soc += 100 * I * c.etaC * dt / this.QAs; }
      else { pChem = E * I; this.soc += 100 * I * dt / this.QAs; }
      // charge controller LVD with hysteresis
      if (this.soc <= c.socMin + 1e-9) this.lvd = true;
      else if (this.lvd && this.soc >= c.socReconnect) this.lvd = false;
      return { Vt: s.Vt, I, E, pChem, lossR, lossC };
    }
  }

  // ------------------------------------------------------------------
  // Inverter: loss model P_loss = P0 + k1 P + k2 P^2 / Prated (P = AC output)
  // ------------------------------------------------------------------
  function inverterDC(inv, Pac) {
    if (Pac <= 0) return { Pdc: 0, loss: 0, eff: 0 };
    const loss = inv.P0 + inv.k1 * Pac + inv.k2 * Pac * Pac / inv.Prated;
    return { Pdc: Pac + loss, loss, eff: Pac / (Pac + loss) };
  }
  function inverterACforDC(inv, Pdc) {   // inverse: AC output available from DC input Pdc
    if (Pdc <= inv.P0) return 0;
    const A = inv.k2 / inv.Prated, B = 1 + inv.k1, C = inv.P0 - Pdc;
    return A > 0 ? (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A) : -C / B;
  }

  function parseOutage(str) {
    const set = new Set();
    (str || '').split(',').map(s => s.trim()).filter(Boolean).forEach(tok => {
      const m = tok.match(/^(\d{1,2})\s*-\s*(\d{1,2})$/);
      if (m) { let a = +m[1], b = +m[2]; for (let h = a; h !== b; h = (h + 1) % 24) set.add(h); }
      else if (/^\d{1,2}$/.test(tok)) set.add(+tok);
    });
    return set;
  }

  // ------------------------------------------------------------------
  // Weather input -> per-step series
  // Open-Meteo hourly radiation is the mean of the PRECEDING hour, so each
  // value is placed at the hour mid-point (t - 30 min) before linear
  // interpolation. Temperature/wind are instantaneous values at t.
  // ------------------------------------------------------------------
  // win = { t0, t1 } (unix seconds) simulates exactly that window; rows outside it are
  // only used as interpolation neighbours. Without it the hours the rows cover are run.
  function buildInputSeries(weather, dtSec, win) {
    const rows = weather.slice().sort((a, b) => a.ts - b.ts);
    if (rows.length < 2) throw new Error('Need at least 2 hourly weather rows to simulate.');
    const tG = rows.map(r => r.ts - 1800), G = rows.map(r => Math.max(0, r.gti));
    const tT = rows.map(r => r.ts), T = rows.map(r => r.temp_c), W = rows.map(r => r.wind_ms == null ? 1 / 0.51 : r.wind_ms);   // no wind data: the 1 m/s at the panel that NOCT assumes
    const t0 = win && win.t0 != null ? win.t0 : rows[0].ts - 3600;
    const t1 = win && win.t1 != null ? win.t1 : rows[rows.length - 1].ts;
    if (rows[0].ts - 3600 > t0 || rows[rows.length - 1].ts < t1) throw new Error('The weather data does not cover this whole period.');
    const out = [];
    for (let t = t0; t < t1; t += dtSec) {
      const tm = t + dtSec / 2;
      out.push({ ts: t, gti: Math.max(0, interp(tG, G, tm)), temp: interp(tT, T, tm), wind: interp(tT, W, tm) });
    }
    // energy check of the interpolation vs the hourly means
    const eData = rows.reduce((s, r, i) => s + G[i] * Math.max(0, Math.min(r.ts, t1) - Math.max(r.ts - 3600, t0)) / 3600, 0);   // Wh/m^2, hourly means inside the window
    const eInterp = out.reduce((s, r) => s + r.gti * dtSec / 3600, 0);
    return { steps: out, eData, eInterp, t0, t1 };
  }

  // ------------------------------------------------------------------
  // Main time-domain simulation
  // ------------------------------------------------------------------
  // The loop is a generator: with opts.chunk it hands over the work done so far every that many steps,
  // so a page can show the run while it is being calculated. simulate() just runs it to the end.
  function simulate(weather, params, opts) { const g = simulateSteps(weather, params, opts); let r; do r = g.next(); while (!r.done); return r.value; }
  function* simulateSteps(weather, params, opts) {
    const chunk = (opts && opts.chunk) || 0;
    const P = deepMerge(DEFAULTS, params);
    const dt = P.sim.dtSec;
    const tzOff = (opts && opts.utcOffsetSec != null) ? opts.utcOffsetSec : 19800;   // IST
    const inp = buildInputSeries(weather, dt, opts);
    const pv = new PVArray(P.pv);
    const bat = new Battery(P.battery);
    const b = P.buck, inv = P.inverter;
    const outage = parseOutage(P.grid.outageHours);
    const soil = 1 - P.pv.soilingPct / 100, clear = 1 - P.pv.reflectPct / 100;

    let Vref = 0, dir = -1, Pprev = 0;
    const ts = [];
    const S = {}; ['gti', 'tamb', 'tcell', 'pvAvail', 'pvP', 'pvV', 'pvI', 'mpptEff', 'curtail', 'duty', 'iL', 'ripple', 'buckEff', 'buckLoss',
      'busV', 'batP', 'batI', 'batV', 'batOCV', 'soc', 'batLoss', 'invDC', 'invAC', 'invEff', 'invLoss', 'iac', 'load', 'grid', 'unserved',
      'mode', 'chgLimit'].forEach(k => S[k] = []);
    const E = { availTracked: 0, pvTracked: 0, pvAvail: 0, pv: 0, curtail: 0, mpptLoss: 0, buckLoss: 0, buckOut: 0, batCharge: 0, batDischarge: 0, batLossR: 0, batLossC: 0,
      dChem: 0, invIn: 0, invLoss: 0, invOut: 0, load: 0, grid: 0, unserved: 0, nominal: 0, afterSoil: 0, afterGlass: 0, arrayLoss: 0 };
    let maxResidualW = 0;
    const soc0 = bat.soc;

    for (const st of inp.steps) {
      const hourLocal = Math.floor((((st.ts + tzOff) % 86400) + 86400) % 86400 / 3600);
      const Geff = st.gti * soil * clear;            // light that reaches the cells
      const Tc = pv.cellTemp(st.gti, st.temp, st.wind);
      const s = pv.state(Geff, Tc);
      const mpp = Geff > 1 ? pv.mpp(s) : { V: 0, I: 0, P: 0, Voc: 0 };

      // ---- AC side demand and source selection (transfer switch)
      const load = P.load.profileW[hourLocal] * P.load.scale;
      const gridUp = P.grid.available && !outage.has(hourLocal);
      const invOn = !bat.lvd;
      let invAC = invOn ? Math.min(load, inv.Prated * inv.PF) : 0;   // apparent-power rating -> real power limit

      // ---- PV side: MPPT (P&O on voltage reference) for this step
      const busVguess = bat.solveP(0).Vt;
      const VminOp = busVguess / b.Dmax;   // buck cannot operate below this input voltage
      let pvP = 0, pvV = 0, pvI = 0, mpptAvgP = 0;
      if (mpp.P > b.Pfix) {
        if (Vref <= VminOp || Vref > mpp.Voc) { Vref = 0.8 * mpp.Voc; Pprev = 0; dir = -1; }
        let sumP = 0, sumV = 0; const N = P.mppt.iterPerStep;
        for (let k = 0; k < N; k++) {
          const Pk = Vref * Math.max(0, pv.current(Vref, s));
          sumP += Pk; sumV += Vref;
          if (Pk < Pprev) dir = -dir;
          Pprev = Pk;
          Vref = Math.min(mpp.Voc, Math.max(VminOp, Vref + dir * P.mppt.dV));
        }
        mpptAvgP = sumP / N; pvP = mpptAvgP; pvV = sumV / N;
      } else { Vref = 0; Pprev = 0; }

      // ---- DC bus power balance with battery limits (charge controller)
      // Bus voltage = battery terminal voltage; iterate because buck losses depend on it.
      const chMax = bat.maxChargeP(dt), disMax = bat.maxDischargeP(dt);
      const pvV0 = pvV, pvP0 = pvP, invAC0 = invAC, VrefSave = Vref;
      let Vbus = busVguess, inv1, buck, pBuckOut, net, curtailP, mode;
      for (let it = 0; it < 4; it++) {
        pvV = pvV0; pvP = pvP0; invAC = invAC0; Vref = VrefSave;
        inv1 = inverterDC(inv, invAC);
        buck = buckAveraged(b, pvV || 1, pvP, Vbus);
        pBuckOut = buck.on ? buck.Pout : 0;
        net = pBuckOut - inv1.Pdc;   // + -> battery charges
        curtailP = 0; mode = 'MPPT';
        if (net > chMax.P + 1e-9) {
          // battery cannot absorb: controller leaves the MPP towards higher PV voltage (curtailment)
          const needOut = inv1.Pdc + chMax.P;
          const pinNeed = needOut > 0 ? buckInputFor(b, pvV, needOut, Vbus, pvP) : 0;
          if (pinNeed <= b.Pfix) { pvP = 0; pvV = mpp.Voc; buck = buckAveraged(b, 1, 0, Vbus); }
          else { pvV = pv.voltageForPower(s, pinNeed, mpp); pvP = pvV * pv.current(pvV, s); buck = buckAveraged(b, pvV, pvP, Vbus); }
          Vref = pvV;
          curtailP = Math.max(0, mpp.P - pvP);
          pBuckOut = buck.on ? buck.Pout : 0;
          net = pBuckOut - inv1.Pdc; mode = 'Curtail (' + chMax.limit + ')';
        } else if (net < -disMax.P - 1e-9) {
          // battery cannot cover the deficit: inverter output reduced, grid supplies the remainder
          invAC = Math.min(invAC, inverterACforDC(inv, pBuckOut + disMax.P));
          inv1 = inverterDC(inv, invAC);
          net = pBuckOut - inv1.Pdc; mode = bat.lvd ? 'LVD: load on grid' : 'Battery limited';
        }
        const VbusNew = bat.solveP(net).Vt;
        if (Math.abs(VbusNew - Vbus) < 1e-6) { Vbus = VbusNew; break; }
        Vbus = VbusNew;
      }
      if (bat.lvd && mode === 'MPPT') mode = 'LVD: load on grid';
      if (pvP === 0 && mpp.P > 0 && mode === 'MPPT') mode = 'PV below converter threshold';
      if (mpp.P === 0 && mode === 'MPPT') mode = 'Night: PV off';
      Pprev = pvP;
      pvI = pvV > 0 ? pvP / pvV : 0;

      // ---- battery update: terminal power = net closes the bus power balance exactly
      const bs = bat.step(net, dt);
      const pBatTerm = net;
      const buckLoss = pvP - pBuckOut;
      const gridP = gridUp ? Math.max(0, load - invAC) : 0;
      const unserved = Math.max(0, load - invAC - gridP);

      // ---- per-step energy residual (W): sources - loads - losses - storage
      const res = (pvP + gridP + unserved) - (load + buckLoss + inv1.loss + bs.lossR + bs.lossC + bs.pChem);
      maxResidualW = Math.max(maxResidualW, Math.abs(res));

      const h = dt / 3600;
      E.nominal += pv.ratedW * st.gti / G_REF * h; E.afterSoil += pv.ratedW * st.gti * soil / G_REF * h; E.afterGlass += pv.ratedW * Geff / G_REF * h;   // STC-rated energy for this irradiance (loss-diagram reference)
      E.arrayLoss += mpp.P * (1 / pv.k - 1) * h; E.pvAvail += mpp.P * h; E.pv += pvP * h; E.curtail += curtailP * h;
      if (curtailP === 0) { E.mpptLoss += Math.max(0, mpp.P - pvP) * h; E.availTracked += mpp.P * h; E.pvTracked += pvP * h; }
      E.buckLoss += buckLoss * h; E.buckOut += pBuckOut * h;
      if (pBatTerm >= 0) E.batCharge += pBatTerm * h; else E.batDischarge += -pBatTerm * h;
      E.batLossR += bs.lossR * h; E.batLossC += bs.lossC * h; E.dChem += bs.pChem * h;
      E.invIn += inv1.Pdc * h; E.invLoss += inv1.loss * h; E.invOut += invAC * h;
      E.load += load * h; E.grid += gridP * h; E.unserved += unserved * h;

      ts.push(st.ts);
      S.gti.push(st.gti); S.tamb.push(st.temp); S.tcell.push(Tc);
      S.pvAvail.push(mpp.P); S.pvP.push(pvP); S.pvV.push(pvV); S.pvI.push(pvI);
      S.mpptEff.push(mpp.P > 5 && curtailP === 0 ? 100 * pvP / mpp.P : null); S.curtail.push(curtailP);
      S.duty.push(buck.on ? buck.D : 0); S.iL.push(buck.on ? buck.IL : 0); S.ripple.push(buck.on ? buck.ripple : 0);
      S.buckEff.push(buck.on ? 100 * buck.eff : null); S.buckLoss.push(buckLoss);
      S.busV.push(bs.Vt); S.batP.push(pBatTerm); S.batI.push(bs.I); S.batV.push(bs.Vt); S.batOCV.push(bs.E); S.soc.push(bat.soc);
      S.batLoss.push(bs.lossR + bs.lossC);
      S.invDC.push(inv1.Pdc); S.invAC.push(invAC); S.invEff.push(invAC > 0 ? 100 * inv1.eff : null); S.invLoss.push(inv1.loss);
      S.iac.push(invAC / (inv.Vac * inv.PF));
      S.load.push(load); S.grid.push(gridP); S.unserved.push(unserved);
      S.mode.push(mode); S.chgLimit.push(chMax.limit);
      if (chunk && ts.length % chunk === 0) yield { i: ts.length, n: inp.steps.length, ts, series: S, params: P };
    }

    // Independent check of battery storage: integral of OCV over the SOC swing
    const socEnd = bat.soc;
    let eOcvInt = 0; { const n = 2000; for (let k = 0; k < n; k++) { const sa = soc0 + (socEnd - soc0) * (k + 0.5) / n; eOcvInt += bat.ocv(sa) * (socEnd - soc0) / 100 / n * P.battery.Ah; } }

    const losses = E.buckLoss + E.batLossR + E.batLossC + E.invLoss;
    const balance = { inputs: E.pv + E.grid + E.unserved, outputs: E.load, losses, storage: E.dChem };
    balance.residual = balance.inputs - balance.outputs - balance.losses - balance.storage;
    balance.residualPct = 100 * Math.abs(balance.residual) / Math.max(1e-9, balance.inputs);

    return {
      params: P, ts, series: S, energy: E, balance, maxResidualW,
      battery: { soc0, socEnd, eChemAccounted: E.dChem, eOcvIntegral: eOcvInt },
      input: { eData: inp.eData, eInterp: inp.eInterp, t0: inp.t0, t1: inp.t1 },
      pvParams: pv.p, pvRatedW: pv.ratedW,
      kpi: {
        pvYieldKWh: E.pv / 1000, pvAvailKWh: E.pvAvail / 1000,
        specificYield: E.pv / pv.ratedW,            // kWh/kWp
        mpptEff: E.availTracked > 0 ? 100 * E.pvTracked / E.availTracked : null,
        buckEff: E.pv > 0 ? 100 * E.buckOut / E.pv : null,
        invEff: E.invIn > 0 ? 100 * E.invOut / E.invIn : null,
        solarFraction: E.load > 0 ? 100 * E.invOut / E.load : null,
        gridKWh: E.grid / 1000, loadKWh: E.load / 1000, unservedKWh: E.unserved / 1000,
        socMin: S.soc.reduce((a, b) => Math.min(a, b), Infinity), socMax: S.soc.reduce((a, b) => Math.max(a, b), -Infinity)
      }
    };
  }

  // ------------------------------------------------------------------
  // Switching-level buck simulation (PWM, inductor ripple) at one
  // operating point, with a PI loop regulating PV voltage to the MPPT
  // reference. Integrated with a fixed step (fsw * 400 per second).
  // ------------------------------------------------------------------
  function simulateBuckSwitching(cfg) {
    const P = deepMerge(DEFAULTS, cfg.params || {});
    const b = P.buck, pv = new PVArray(P.pv), bat = new Battery(deepMerge(P.battery, { socInit: cfg.soc }));
    const s = pv.state(cfg.G * (1 - P.pv.soilingPct / 100) * (1 - P.pv.reflectPct / 100), cfg.Tc != null ? cfg.Tc : pv.cellTemp(cfg.G, cfg.Tamb));
    const mpp = pv.mpp(s);
    const Vref = cfg.Vref || mpp.V;
    const E = bat.ocv(), R = P.battery.R;
    const Iinv = cfg.PinvDC || 0;
    const T = 1 / b.fsw, nPer = cfg.periods || 60, sub = 400, h = T / sub;
    const Req = b.Rds + b.RL;
    // initial state from averaged model
    const avg = buckAveraged(b, Vref, Vref * pv.current(Vref, s), E);
    const D0 = avg.D || E / Vref;
    let vpv = Vref, iL = (avg.IL || 0) - (avg.ripple || 0) / 2, D = D0, integ = 0;
    const win = Math.min(cfg.avgPeriods || 200, Math.floor(nPer / 2));
    let vo = E + ((avg.IL || 0) - Iinv / E) * R;
    if (cfg.coldStart) { vpv = mpp.Voc; iL = 0; vo = E; }
    const Kp = 0.002, Ki = 2.0;
    const out = { t: [], iL: [], vpv: [], vo: [], gate: [], D: [], ipv: [] };
    const keepFrom = Math.max(0, nPer - (cfg.showPeriods || 6));
    const stats = { ripSum: 0, ripN: 0, iLsum: 0, n: 0, iLmax: -1e9, iLmin: 1e9, vpvSum: 0, voSum: 0, pinSum: 0, poutSum: 0 };
    for (let p = 0; p < nPer; p++) {
      // PI: if PV voltage above reference, increase duty (draw more current)
      const err = vpv - Vref;
      integ += err * T;
      D = Math.min(b.Dmax, Math.max(0, D0 + Kp * err + Ki * integ));
      if (cfg.fixedD) D = cfg.fixedD;
      let pMax = -1e9, pMin = 1e9;
      for (let k = 0; k < sub; k++) {
        const t = (p * sub + k) * h;
        const sw = (k / sub) < D ? 1 : 0;
        const deriv = (vp, il, v) => {
          const ip = Math.max(0, pv.current(vp, s));
          const dvp = (ip - sw * il) / b.Cin;
          const dil = (sw * vp - v - il * Req) / b.L;
          const ib = (v - E) / R;
          const dvo = (il - ib - Iinv / v) / b.Cout;
          return [dvp, dil, dvo, ip];
        };
        // Heun (RK2)
        const k1 = deriv(vpv, iL, vo);
        const k2 = deriv(vpv + h * k1[0], iL + h * k1[1], vo + h * k1[2]);
        vpv += h * (k1[0] + k2[0]) / 2; iL += h * (k1[1] + k2[1]) / 2; vo += h * (k1[2] + k2[2]) / 2;
        if (p >= keepFrom && k % 4 === 0) {
          out.t.push(t * 1e3); out.iL.push(iL); out.vpv.push(vpv); out.vo.push(vo); out.gate.push(sw); out.D.push(D); out.ipv.push(k1[3]);
        }
        if (p >= nPer - win) {
          stats.iLsum += iL; stats.n++; stats.iLmax = Math.max(stats.iLmax, iL); stats.iLmin = Math.min(stats.iLmin, iL);
          stats.vpvSum += vpv; stats.voSum += vo; stats.pinSum += vpv * k1[3]; stats.poutSum += vo * iL;
          pMax = Math.max(pMax, iL); pMin = Math.min(pMin, iL);
        }
      }
      if (p >= nPer - win) { stats.ripSum += pMax - pMin; stats.ripN++; }
    }
    const res = {
      wave: out, mpp, Vref, D,
      avgIL: stats.iLsum / stats.n, rippleSim: stats.ripSum / stats.ripN,
      avgVpv: stats.vpvSum / stats.n, avgVo: stats.voSum / stats.n,
      pin: stats.pinSum / stats.n, pout: stats.poutSum / stats.n,
      averaged: buckAveraged(deepMerge(b, { tSw: 0, Pfix: 0 }), stats.vpvSum / stats.n, stats.pinSum / stats.n, stats.voSum / stats.n),
      rippleTheory: (stats.vpvSum / stats.n - stats.voSum / stats.n) * D / (b.L * b.fsw)
    };
    return res;
  }

  return { DEFAULTS, LFP_OCV, PVArray, Battery, extractPV, buckAveraged, inverterDC, inverterACforDC,
           buildInputSeries, simulate, simulateSteps, extractPVAuto, simulateBuckSwitching, deepMerge, interp };
});
