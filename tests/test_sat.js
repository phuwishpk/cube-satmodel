// Both satellite models, both methods, every board on top: hold a heading, no NaN, sensible numbers
global.window = global; require(require('path').join(__dirname, '..', 'sim.js')); const CS = window.CubeSim;
const R2D = 180 / Math.PI, wrap = a => ((a + 180) % 360 + 360) % 360 - 180;
function run(s, sec) { for (let t = 0; t < sec; t += 0.05) s.advance(0.05); }
let fails = 0;
for (const sat of ['2u', 'ardusat']) for (const act of ['servo', 'rw', 'sling']) for (const top of ['esp32', 'uno', 'rpi']) {
  const s = new CS.Sim({ sat, act, topBoard: top, mass: CS.SATS[sat].mass, wire: CS.SLING_FOR[act].wire, wd: CS.SLING_FOR[act].wd });
  run(s, 1); s.setMode('calgyro'); run(s, 3);
  const ref = 120;
  s.setMode('hold'); s.P.headingRef = ref; run(s, act === 'sling' ? 60 : 40);
  // the true heading within 6° (the compass is not calibrated here, so the estimate is a few degrees off)
  const S = s.S, err = wrap(S.thc * R2D - ref);
  const ok = Number.isFinite(S.thc) && Number.isFinite(S.wm) && Number.isFinite(S.sv) && Math.abs(err) < 6;
  if (!ok) fails++;
  console.log(`${sat.padEnd(8)} ${act.padEnd(6)} top ${top.padEnd(6)} roles hub ${s.roles.hub.padEnd(6)} obc ${s.roles.obc.padEnd(6)} | ${s.roles.serial.label.padEnd(62)} | ` +
    `J ${(act === 'rw' ? s.JcRW : act === 'servo' ? s.JcSV + s.Ja : s.Jc).toExponential(2)} ratio ${s.ratio.toFixed(1)} heading ${(((S.thc * R2D) % 360) + 360) % 360 | 0}° err ${err.toFixed(1)}° ${act === 'servo' ? 'servo wheel ' + (S.svW * 60 / 2 / Math.PI).toFixed(0) + ' rpm' : 'wheel ' + (S.wm * 60 / 2 / Math.PI).toFixed(0) + ' rpm'} ${ok ? 'OK' : 'FAIL'}`);
}
console.log(fails ? `${fails} FAILED` : 'all OK');
process.exitCode = fails ? 1 : 0;
