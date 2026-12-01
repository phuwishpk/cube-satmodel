// The chart history must carry the OBC's heading estimate (the blue "OBC estimate" line), for every method.
global.window = global; require(require('path').join(__dirname, '..', 'sim.js')); const CS = window.CubeSim;
const R2D = 180 / Math.PI;
function run(s, sec) { for (let t = 0; t < sec; t += 0.05) s.advance(0.05); }
let fails = 0;
for (const act of ['servo', 'rw', 'sling']) {
  const s = new CS.Sim({ act, air: 0 });
  run(s, 2); s.push(1); run(s, 2);                       // turn it so the estimate moves away from zero
  const H = s.H, last = (H.i - 1 + H.n) % H.n, rec = H.f.psi[last], est = s.S.psiHatU * R2D;
  const ok = Math.abs(est) > 5 && Math.abs(rec - est) < 2;
  if (!ok) fails++;
  console.log((ok ? 'ok   ' : 'FAIL ') + `${act}: recorded estimate ${rec.toFixed(2)}° vs OBC ${est.toFixed(2)}°`);
}
console.log(fails ? `${fails} FAILED` : 'all OK');
process.exitCode = fails ? 1 : 0;
