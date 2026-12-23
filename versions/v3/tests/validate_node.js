/*
 * Command-line validation: node tests/validate_node.js [weather.csv]
 * Uses the last stored day of real weather, or a weather CSV exported from the app.
 */
const path = require('path'), fs = require('fs');
const GG = require(path.join(__dirname, '..', 'web', 'js', 'engine.js'));
const V = require(path.join(__dirname, '..', 'web', 'js', 'validation.js'));

let rows, label, win = {};
if (process.argv[2]) {
  const lines = fs.readFileSync(process.argv[2], 'utf8').split(/\r?\n/).filter(l => l && !l.startsWith('#'));
  const head = lines.shift().split(',');
  const ix = n => head.findIndex(h => h.endsWith(n));
  rows = lines.map(l => l.split(',')).map(c => ({ ts: +c[ix('ts_utc')], gti: +c[ix('gti_wm2')], temp_c: +c[ix('temp_c')], wind_ms: +c[ix('wind_ms')] }));
  label = 'Open-Meteo weather from ' + path.basename(process.argv[2]);
} else {
  // the last day of the real Sulur weather stored in the app
  global.window = global; require(path.join(__dirname, '..', 'web', 'data', 'sulur-year.js'));
  const Y = global.GG_YEAR, t0 = Date.parse(Y.last + 'T00:00:00+05:30') / 1000; win = { t0, t1: t0 + 86400 };
  rows = Y.gti.map((g, i) => ({ ts: Y.t0 + 3600 * i, gti: g, temp_c: Y.t10[i] / 10, wind_ms: Y.w10[i] / 10 })).filter(r => r.ts >= t0 - 1800 && r.ts <= t0 + 86400 + 5400);
  label = 'stored Open-Meteo weather, ' + Y.last;
}
const run = GG.simulate(rows, {}, win);
const all = V.componentTests({}).concat(V.runTests(run));
console.log('System checks use: ' + label + '\n');
let fail = 0;
for (const t of all) {
  if (!t.pass) fail++;
  const g = typeof t.got === 'number' ? +t.got.toPrecision(6) : t.got, r = typeof t.ref === 'number' ? +t.ref.toPrecision(6) : t.ref;
  console.log(`${t.pass ? 'PASS' : 'FAIL'}  [${t.group}] ${t.name}: ${g} ${t.unit} vs ${r} (${t.tol})`);
}
console.log(`\n${all.length - fail}/${all.length} passed. Energy residual ${run.balance.residual.toExponential(3)} Wh.`);
process.exit(fail ? 1 : 0);
