// Reaction-wheel method: open-loop slew, orbit, calibration and closed-loop hold
global.window = global; require('../sim.js'); const CS = window.CubeSim;
const R2D = 180 / Math.PI;
function run(s, sec) { for (let t = 0; t < sec; t += 0.05) s.advance(0.05); }
function show(s, tag) { const S = s.S; console.log(tag.padEnd(26), 't', S.t.toFixed(1), 'cube', (S.thc * R2D).toFixed(1), 'est', (S.psiHatU * R2D).toFixed(1),
  'wheel rpm', (S.wm * 60 / 2 / Math.PI).toFixed(0), 'Vs', s.vsNow.toFixed(2), 'starved', S.starved, 'slip', S.slipEvents, 'pCube', S.pCube.toFixed(2), 'stepRate', S.stepRate.toFixed(0)); }
for (const top of ['esp32', 'uno', 'rpi']) {
  const s = new CS.Sim({ act: 'rw', topBoard: top, wire: 'pe', wd: 0.3 });
  console.log(`\n=== top ${top}: step board ${s.bStep.key} (${s.stepInCube}), ratio ${s.ratio.toFixed(2)}, Jw ${s.Jw.toExponential(2)}, Jc ${s.JcRW.toExponential(2)}, sling k ${s.kw.toExponential(2)}, Tn ${s.Tn.toFixed(0)} s`);
  run(s, 2); show(s, 'rest');
  s.P.topTarget = 90; s.applyMode(); run(s, 12); show(s, 'open loop to 90°');
  s.setMode('calgyro'); run(s, 3); show(s, 'gyro cal');
  s.setMode('calmag'); run(s, 25); show(s, 'mag cal (one turn)');
  s.setMode('hold'); s.P.headingRef = 45; run(s, 20); show(s, 'hold 45°');
  s.P.headingRef = 200; run(s, 25); show(s, 'hold 200°');
  s.setMode('orbit'); run(s, 20); show(s, 'orbit 60 s');
}
// sling method still behaves as before
const t = new CS.Sim({ act: 'sling' }); run(t, 1); t.P.topTarget = 90; t.applyMode(); run(t, 15); show(t, 'sling: head to 90°');
