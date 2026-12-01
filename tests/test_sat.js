// Both satellite models, both methods, every board on top: hold a heading, no NaN, sensible numbers
global.window = global; require(require('path').join(__dirname, '..', 'sim.js')); const CS = window.CubeSim;
const R2D = 180 / Math.PI, wrap = a => ((a + 180) % 360 + 360) % 360 - 180;
function run(s, sec) { for (let t = 0; t < sec; t += 0.05) s.advance(0.05); }
let fails = 0;
const S0 = s => s.S.psiHatU * R2D;              // where the OBC thinks it points (the compass is not calibrated here)
for (const sat of ['2u', 'ardusat']) for (const act of ['servo', 'rw', 'sling']) for (const top of ['esp32', 'uno', 'rpi']) {
  const s = new CS.Sim({ sat, act, topBoard: top, mass: CS.SATS[sat].mass, wire: CS.SLING_FOR[act].wire, wd: CS.SLING_FOR[act].wd });
  run(s, 1); s.setMode('calgyro'); run(s, 3);
  // the servo only reaches about ±15° from where it is; the others can go anywhere
  const ref = act === 'servo' ? Math.round(S0(s) + 10) : 120;
  s.setMode('hold'); s.P.headingRef = ((ref % 360) + 360) % 360; run(s, act === 'sling' ? 60 : 40);
  // servo: the OBC must reach its own estimate (the true heading is off by the uncalibrated compass, ≈6° near north);
  // wheel and sling: the true heading within 6°
  const S = s.S, err = act === 'servo' ? wrap(S.psiHatU * R2D - ref) : wrap(S.thc * R2D - ref);
  const ok = Number.isFinite(S.thc) && Number.isFinite(S.wm) && Number.isFinite(S.sv) && Math.abs(err) < (act === 'servo' ? 1 : 6);
  if (!ok) fails++;
  console.log(`${sat.padEnd(8)} ${act.padEnd(6)} top ${top.padEnd(6)} roles hub ${s.roles.hub.padEnd(6)} obc ${s.roles.obc.padEnd(6)} | ${s.roles.serial.label.padEnd(62)} | ` +
    `J ${(act === 'rw' ? s.JcRW : act === 'servo' ? s.JcSV + s.Ja : s.Jc).toExponential(2)} ratio ${s.ratio.toFixed(1)} heading ${(((S.thc * R2D) % 360) + 360) % 360 | 0}° err ${err.toFixed(1)}° ${act === 'servo' ? 'servo ' + (S.sv * R2D).toFixed(0) + '°' : 'wheel ' + (S.wm * 60 / 2 / Math.PI).toFixed(0) + ' rpm'} ${ok ? 'OK' : 'FAIL'}`);
}
console.log(fails ? `${fails} FAILED` : 'all OK');
process.exitCode = fails ? 1 : 0;
