/* Background thread for the Year view: runs the same engine over a year of stored weather
   and returns daily sums (local date, Asia/Kolkata). Nothing here is estimated: every number
   is summed from the simulated series. */
importScripts('engine.js');
self.onmessage = (ev) => {
  const { weather, params, tzOff } = ev.data;
  try {
    const t0 = Date.now();
    const run = self.GGEngine.simulate(weather, params, { utcOffsetSec: tzOff });
    const S = run.series, dt = run.params.sim.dtSec, h = dt / 3600, days = new Map();
    for (let i = 0; i < run.ts.length; i++) {
      const d = new Date((run.ts[i] + tzOff) * 1000).toISOString().slice(0, 10);
      let o = days.get(d);
      if (!o) { o = { d, pv: 0, avail: 0, load: 0, inv: 0, grid: 0, uns: 0, curt: 0, irr: 0, socMin: 101, socMax: -1, tmax: -99, steps: 0 }; days.set(d, o); }
      o.pv += S.pvP[i] * h; o.avail += S.pvAvail[i] * h; o.load += S.load[i] * h; o.inv += S.invAC[i] * h; o.grid += S.grid[i] * h;
      o.uns += S.unserved[i] * h; o.curt += S.curtail[i] * h; o.irr += S.gti[i] * h;
      if (S.soc[i] < o.socMin) o.socMin = S.soc[i]; if (S.soc[i] > o.socMax) o.socMax = S.soc[i]; if (S.tamb[i] > o.tmax) o.tmax = S.tamb[i]; o.steps++;
    }
    self.postMessage({ ok: true, days: Array.from(days.values()), kpi: run.kpi, energy: run.energy, residual: run.balance.residual, steps: run.ts.length, dt, ms: Date.now() - t0, pvRatedW: run.pvRatedW });
  } catch (e) { self.postMessage({ ok: false, error: e.message }); }
};
