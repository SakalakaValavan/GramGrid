/* Runs many simulations in a background thread (what-ifs, sizing, the whole year) so the page stays smooth.
   Each job goes to the least busy of up to three threads. The thread is built from the engine's own source text, so it also works when the page is opened as a file. */
(function () {
  'use strict';
  function body(GG) {
    const kpi = r => Object.assign({ curtKWh: r.energy.curtail / 1000, invOut: r.energy.invOut / 1000, batOut: r.energy.batDischarge / 1000 }, r.kpi);
    // sunshine left over when the battery is full, sent through the converter and inverter to the grid (W, AC).
    // Only while the grid is up, and never more than the inverter can carry.
    const spare = (r, i) => { const S = r.series, V = r.params.inverter; if (!(S.curtail[i] > 0) || S.unserved[i] > 0 || !r.params.grid.available) return 0; const more = S.curtail[i] * (S.buckEff[i] || 95) / 100; return Math.max(0, Math.min(V.Prated * V.PF, GG.inverterACforDC(V, S.invDC[i] + more)) - S.invAC[i]); };
    return {
      // the parts of a run that the village view needs, minute by minute
      day: d => { const r = GG.simulate(d.rows, d.params, d.win), S = r.series; return { ts: r.ts, load: S.load, inv: S.invAC, grid: S.grid, uns: S.unserved, curt: S.curtail, batP: S.batP, soc: S.soc, kpi: kpi(r) }; },
      // six equal systems on one line behave like one system at the average use, six times over;
      // every building then gets the same mix of sources at each moment
      share: d => { const r = GG.simulate(d.rows, d.params, d.win), S = r.series, use = d.profiles.map(() => 0), got = d.profiles.map(() => 0);
        for (let i = 0; i < r.ts.length; i++) { const h = Math.floor(((r.ts[i] + 19800) % 86400) / 3600), f = S.load[i] > 0 ? S.invAC[i] / S.load[i] : 0; d.profiles.forEach((p, k) => { use[k] += p[h]; got[k] += p[h] * f; }); }
        return { kpi: kpi(r), shares: use.map((u, k) => u ? got[k] / u * 100 : 0) }; },
      batch: d => d.list.map(p => kpi(GG.simulate(d.rows, p, d.win))),
      year: d => { const run = GG.simulate(d.rows, d.params, d.win), o = daily(); o.add(run, 0, run.ts.length); return { days: o.days, kpi: kpi(run), residual: run.balance.residual }; },
      // the same run, but shown while it is being calculated. ms = how long it should take on screen at least;
      // ctl.fast skips the waiting. The waiting only paces it, every number sent is the one just worked out
      live: async (d, post, ctl) => {
        const g = GG.simulateSteps(d.rows, d.params, Object.assign({ chunk: d.chunk }, d.win)), o = daily(), t0 = performance.now(); let at = 0, sent = 0, busy = 0, seen = t0;
        for (;;) {
          const a = performance.now(), q = g.next(); if (q.done) { const r = q.value; o.add(r, at, r.ts.length); busy += performance.now() - a; return { days: o.days, kpi: kpi(r), residual: r.balance.residual, steps: r.ts.length, busy, paced: !ctl.fast }; }
          const v = q.value, S = v.series, j = v.i - 1; o.add(v, at, v.i); busy += performance.now() - a; const part = k => S[k].slice(at, v.i); const full = o.days.length - 1, now = performance.now();
          post({ i: v.i, n: v.n, ts: v.ts[j], gti: S.gti[j], pv: S.pvP[j], soc: S.soc[j], load: S.load[j], grid: S.grid[j], batP: S.batP[j], temp: S.tamb[j], strip: { ts: v.ts.slice(at, v.i), pv: part('pvP'), load: part('load'), soc: part('soc') }, days: o.days.slice(sent, full) }); sent = full; at = v.i;
          const wait = ctl.fast ? 0 : v.i / v.n * d.ms - (now - t0); if (wait > 3 || now - seen > 40) { await new Promise(z => setTimeout(z, Math.max(0, wait))); seen = performance.now(); }
        }
      }
    };
    function daily() { const days = [], at = {}; return { days, add(run, from, to) {
        const S = run.series, h = run.params.sim.dtSec / 3600;
        for (let i = from; i < to; i++) {
          const k = Math.floor((run.ts[i] + 19800) / 86400); let o = at[k]; if (!o) { o = at[k] = { k, pv: 0, load: 0, inv: 0, grid: 0, uns: 0, curt: 0, sell: 0 }; days.push(o); }
          o.pv += S.pvP[i] * h / 1000; o.load += S.load[i] * h / 1000; o.inv += S.invAC[i] * h / 1000; o.grid += S.grid[i] * h / 1000; o.uns += S.unserved[i] * h / 1000; o.curt += S.curtail[i] * h / 1000; o.sell += spare(run, i) * h / 1000;
        } } }; }
  }
  let n = 0, spawn = null; const pool = [], wait = new Map(), local = body(window.GGEngine), size = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
  try {
    const src = `const GG=(${window.GGEngine.factorySource})();const J=(${body.toString()})(GG);const ctl={fast:false};onmessage=e=>{const{id,kind,d}=e.data;if(kind==='fast'){ctl.fast=true;return}if(kind==='live'){J.live(d,part=>postMessage({part}),ctl).then(r=>postMessage({r}),x=>postMessage({err:x.message}));return}try{postMessage({id,r:J[kind](d)})}catch(x){postMessage({id,err:x.message})}}`;
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    spawn = () => new Worker(url);
    for (let i = 0; i < size; i++) { const w = new Worker(url); w.jobs = 0; pool.push(w);
      w.onmessage = e => { w.jobs--; const p = wait.get(e.data.id); if (!p) return; wait.delete(e.data.id); e.data.err ? p.no(new Error(e.data.err)) : p.ok(e.data.r); };
      w.onerror = () => { pool.length = 0; const left = [...wait.values()]; wait.clear(); left.forEach(p => p.redo()); }; }
  } catch (e) { pool.length = 0; }
  const here = (kind, d) => new Promise((ok, no) => setTimeout(() => { try { ok(local[kind](d)); } catch (e) { no(e); } }, 30));
  // a run in its own thread that reports as it goes: { done: promise, fast(), stop() }
  const live = (d, on) => { const ctl = { fast: false }; let w = null, off = false; const local_ = () => local.live(d, p => { if (!off) on(p); }, ctl);
    const done = new Promise((ok, no) => { try { if (!pool.length) throw 0; w = spawn(); w.onmessage = e => { const m = e.data; if (off) return; if (m.part) on(m.part); else { w.terminate(); m.err ? no(new Error(m.err)) : ok(m.r); } }; w.onerror = () => { w.terminate(); w = null; local_().then(ok, no); }; w.postMessage({ kind: 'live', d }); } catch (e) { local_().then(ok, no); } });
    return { done, fast() { ctl.fast = true; if (w) w.postMessage({ kind: 'fast' }); }, stop() { off = true; if (w) w.terminate(); } }; };
  window.Jobs = { live, run: (kind, d) => pool.length ? new Promise((ok, no) => { const id = ++n, w = pool.reduce((a, b) => b.jobs < a.jobs ? b : a); w.jobs++; wait.set(id, { ok, no, redo: () => here(kind, d).then(ok, no) }); w.postMessage({ id, kind, d }); }) : here(kind, d) };
})();
