// Servo method: an MG996R on top of the CubeSat swings a weighted arm; the reaction turns the CubeSat the other way
// (Newton's third law). Every expected number below is worked out by hand from the hardware, not from sim.js:
//   arm: two 96 g brass weights, 41 mm from the shaft on the 2U (34 mm on ArduSat), on a 106 mm aluminium bar
//   cube: 0.85 kg × (0.1² + 0.1²) / 12 = 1.42e-3 kg·m² plus servo, cradle, yoke ≈ 1.6e-3 kg·m²
//   so a 90° swing of the arm turns the 2U about 16° the other way (ArduSat about 15°)
global.window = global; require(require('path').join(__dirname, '..', 'sim.js')); const CS = window.CubeSim;
const R2D = 180 / Math.PI, D2R = Math.PI / 180;
function run(s, sec) { for (let t = 0; t < sec; t += 0.05) s.advance(0.05); }
let fails = 0, n = 0;
function check(name, ok, detail) {
  n++; if (!ok) fails++;
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  (' + detail + ')' : ''));
}
const servoSim = (o) => new CS.Sim(Object.assign({ act: 'servo', air: 0 }, o || {}));

// 1. the servo is the method a new page starts with
{ const s = new CS.Sim(); check('default method is the servo', s.P.act === 'servo' && s.servo === true, 'act ' + s.P.act); }

// 2. Newton's third law: arm turns counter-clockwise (servo angle up) → the CubeSat turns clockwise, about 16°
for (const [sat, lo, hi] of [['2u', 14, 19], ['ardusat', 12, 17.5]]) {
  const s = servoSim({ sat, mass: CS.SATS[sat].mass });
  run(s, 1);
  const sv0 = s.S.sv, h0 = s.S.thc;
  s.P.topTarget = 90 / s.ratio; s.applyMode();      // ask for the heading a 90° arm swing gives
  run(s, 3);
  const dArm = (s.S.sv - sv0) * R2D, dCube = (s.S.thc - h0) * R2D;
  check(`${sat}: arm swings about 90° counter-clockwise`, dArm > 85 && dArm < 95, 'arm ' + dArm.toFixed(1) + '°');
  check(`${sat}: cube turns ${lo}–${hi}° clockwise (opposite to the arm)`, dCube > lo && dCube < hi, 'cube ' + dCube.toFixed(2) + '°');
  // 3. the cube stops when the arm stops: no wheel-like coasting
  const h1 = s.S.thc; run(s, 5);
  check(`${sat}: cube stays put after the arm stops`, Math.abs(s.S.wc * R2D) < 0.3 && Math.abs((s.S.thc - h1) * R2D) < 0.3,
    'rate ' + (s.S.wc * R2D).toFixed(3) + '°/s, drift ' + ((s.S.thc - h1) * R2D).toFixed(3) + '°');
}

// 4. a 180° servo only reaches so far: a +60° request parks the arm on its end stop and flags it
{
  const s = servoSim(); run(s, 0.5);
  s.P.topTarget = 60; s.applyMode(); run(s, 4);
  const sv = s.S.sv * R2D, cube = s.S.thc * R2D;
  check('+60° request: arm ends at its 180° end, not beyond', sv > 175 && sv < 182, 'servo ' + sv.toFixed(1) + '°');
  check('+60° request: cube only gets about +16°', cube > 13 && cube < 20, 'cube ' + cube.toFixed(2) + '°');
  check('+60° request: end stop is reported', s.S.svSat === true);
}

// 5. 5 µs dead band (≈ 0.45° of servo angle): tiny requests do not move the arm, a 2° request does
{
  const s = servoSim(); run(s, 0.5);
  const sv0 = s.S.sv;
  s.P.topTarget = 0.04; s.applyMode(); run(s, 1);
  check('0.04° request stays inside the dead band', Math.abs((s.S.sv - sv0) * R2D) < 0.05, 'moved ' + ((s.S.sv - sv0) * R2D).toFixed(3) + '°');
  s.P.topTarget = 2; s.applyMode(); run(s, 1);
  check('2° request moves the arm', Math.abs((s.S.sv - sv0) * R2D) > 5, 'moved ' + ((s.S.sv - sv0) * R2D).toFixed(2) + '°');
}

// 6. power: the servo runs from the 2S pack through a 6 V UBEC; a swing costs watts, holding still almost nothing
{
  const s = servoSim(); run(s, 2);
  const rest = s.S.pCube; let peak = 0;
  s.P.topTarget = 15; s.applyMode();
  for (let t = 0; t < 1.5; t += 0.01) { s.advance(0.01); peak = Math.max(peak, s.S.pCube); }
  run(s, 2); const after = s.S.pCube;
  check('a swing draws more than 1 W extra', peak - rest > 1, 'rest ' + rest.toFixed(2) + ' W, peak ' + peak.toFixed(2) + ' W');
  check('holding still adds under 0.1 W', Math.abs(after - rest) < 0.1, 'after ' + after.toFixed(2) + ' W');
}

// 7. closed loop on the OBC, every board choice: hold a heading 8° away
for (const top of ['esp32', 'uno', 'rpi']) {
  const s = servoSim({ topBoard: top }); run(s, 1);
  s.setMode('calgyro'); run(s, 3);
  const ref = (s.S.psiHatU * R2D + 8 + 360) % 360;
  s.P.headingRef = Math.round(ref); s.setMode('hold'); run(s, 15);
  const e = ((s.P.headingRef - s.S.psiHatU * R2D) % 360 + 540) % 360 - 180, sv = s.S.sv * R2D;
  check(`hold 8° away, top ${top}: estimate on target`, Math.abs(e) < 1, 'error ' + e.toFixed(2) + '°, servo ' + sv.toFixed(1) + '°');
  check(`hold 8° away, top ${top}: arm inside 0–180°`, sv >= -1 && sv <= 181);
}

// 8. compass calibration needs a full turn, which a 180° servo cannot give: the sim turns the CubeSat by hand
{
  const s = servoSim(); run(s, 1);
  const sv0 = s.S.sv;
  s.setMode('calmag'); run(s, 40);
  check('hand-turned compass calibration finishes', s.S.magCal === true && s.S.mode === 'pos', 'mode ' + s.S.mode);
  check('servo holds the arm during the hand turn', Math.abs((s.S.sv - sv0) * R2D) < 1, 'arm moved ' + ((s.S.sv - sv0) * R2D).toFixed(2) + '°');
  check('the hand lets go: cube at rest again', Math.abs(s.S.wc * R2D) < 0.5, 'rate ' + (s.S.wc * R2D).toFixed(2) + '°/s');
}

// 9. orbit needs endless turning: refused with the servo
{ const s = servoSim(); run(s, 0.2); s.setMode('orbit'); check('orbit mode is refused with the servo', s.S.mode !== 'orbit', 'mode ' + s.S.mode); }

// 10. the other two methods still turn the CubeSat as before
{
  const w = new CS.Sim({ act: 'rw' }); run(w, 1); w.P.topTarget = 90; w.applyMode(); run(w, 12);
  check('reaction wheel still slews to 90°', Math.abs(w.S.thc * R2D - 90) < 3, 'cube ' + (w.S.thc * R2D).toFixed(1) + '°');
  const t = new CS.Sim({ act: 'sling', wire: 'rope', wd: 1.0 }); run(t, 1); t.P.topTarget = 90; t.applyMode(); run(t, 20);
  check('sling twist still turns the cube toward 90°', t.S.thc * R2D > 60, 'cube ' + (t.S.thc * R2D).toFixed(1) + '°');
}

console.log(fails ? `\n${fails} of ${n} FAILED` : `\nall ${n} OK`);
process.exitCode = fails ? 1 : 0;
