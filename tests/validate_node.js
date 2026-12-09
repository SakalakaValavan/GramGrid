/*
 * Command-line validation: node tests/validate_node.js [weather.csv]
 * Component checks always run. Whole-system checks need weather: pass a CSV
 * exported from the app ("Download weather input CSV"); without one, a
 * labelled synthetic test vector is used ONLY to exercise the bookkeeping.
 */
const path = require('path'), fs = require('fs');
const GG = require(path.join(__dirname, '..', 'web', 'js', 'engine.js'));
const V = require(path.join(__dirname, '..', 'web', 'js', 'validation.js'));

let rows, label;
if (process.argv[2]) {
  const lines = fs.readFileSync(process.argv[2], 'utf8').split(/\r?\n/).filter(l => l && !l.startsWith('#'));
  const head = lines.shift().split(',');
  const ix = n => head.indexOf(n);
  rows = lines.map(l => l.split(',')).map(c => ({ ts: +c[ix('ts_utc')], gti: +c[ix('gti_wm2')], temp_c: +c[ix('temp_c')], wind_ms: +c[ix('wind_ms')] }));
  label = 'Open-Meteo weather from ' + path.basename(process.argv[2]);
} else {
  // SYNTHETIC TEST VECTOR (not weather): half-sine irradiance, used only to test energy bookkeeping.
  const t0 = Date.UTC(2026, 0, 1, 0, 0) / 1000 - 19800;
  rows = []; for (let h = 1; h <= 24; h++) { const x = Math.max(0, Math.sin(Math.PI * (h - 0.5 - 6.3) / 12)); rows.push({ ts: t0 + h * 3600, gti: 900 * x, temp_c: 24 + 8 * x, wind_ms: 2 }); }
  label = 'SYNTHETIC test vector (not weather data)';
}
const run = GG.simulate(rows, {});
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
