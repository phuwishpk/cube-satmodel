// Servo method: an MG996R 360° (continuous rotation) servo on top of the CubeSat spins a disc with brass weights round
// its rim; the reaction turns the CubeSat the other way (Newton's third law), as many turns as you like.
// Every expected number below is worked out by hand from the hardware, not from sim.js:
//   wheel (2U): 8 brass weights Ø16 mm, 20 g each, centres 42 mm from the shaft, on a Ø102 × 3 mm aluminium disc
//     J = 8·0.020·(0.042² + 0.008²/2) + ½·0.0662·0.051² + horn ≈ 3.74e-4 kg·m²
//   cube (2U): 0.85·(0.1² + 0.1²)/12 + servo, cradle, yoke ≈ 1.58e-3 kg·m²
//   so the wheel turns (1.58e-3 + 3.74e-4) / 3.74e-4 ≈ 5.2 times as far as the cube (ArduSat ≈ 5.7)
//   MG996R 360° at 6 V: 0.15 s/60° → 400 °/s; the cube spins at most 400 / 5.2 ≈ 77 °/s
global.window = global; require(require('path').join(__dirname, '..', 'sim.js')); const CS = window.CubeSim;
const R2D = 180 / Math.PI;
function run(s, sec) { for (let t = 0; t < sec; t += 0.05) s.advance(0.05); }
let fails = 0, n = 0;
function check(name, ok, detail) {
  n++; if (!ok) fails++;
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  (' + detail + ')' : ''));
}
const servoSim = (o) => new CS.Sim(Object.assign({ act: 'servo', air: 0 }, o || {}));

// 1. the servo is the method a new page starts with
{ const s = new CS.Sim(); check('default method is the servo', s.P.act === 'servo' && s.servo === true, 'act ' + s.P.act); }

// 2. Newton's third law, many turns: wheel counter-clockwise → CubeSat clockwise, about 5.2 wheel turns per cube turn
for (const [sat, lo, hi] of [['2u', 5.0, 5.45], ['ardusat', 5.45, 5.95]]) {
  const s = servoSim({ sat, mass: CS.SATS[sat].mass });
  run(s, 1);
  const w0 = s.S.sv, h0 = s.S.thc;
  s.P.topTarget = 720; s.applyMode();                // open loop: two full turns
  run(s, 25);
  const dW = (s.S.sv - w0) * R2D, dC = (s.S.thc - h0) * R2D;
  check(`${sat}: wheel turns counter-clockwise, cube clockwise`, dW > 0 && dC > 0, 'wheel ' + dW.toFixed(0) + '°, cube ' + dC.toFixed(1) + '°');
  check(`${sat}: wheel turns ${lo}–${hi}× as far as the cube`, dW / dC > lo && dW / dC < hi, 'ratio ' + (dW / dC).toFixed(3));
  check(`${sat}: open loop gets near two turns (600–760°)`, dC > 600 && dC < 760, 'cube ' + dC.toFixed(1) + '°');
}

// 2b. the servo meets the specification it is built from (TowerPro MG996R 360° at 6 V): with no load, full drive
//     (2000 µs) reaches the no-load speed 0.15 s/60° = 66.7 rpm and draws the 170 mA no-load current; against a load it
//     cannot move it pushes with the stall torque 11 kgf·cm = 1.079 N·m. Gear friction is already inside those numbers.
{
  const quiet = (s) => { s.kw = 0; s.cw = 0; s.cq = 0; return s; };           // no sling, no air: nothing else pushes
  const full = (s) => { s.P.svRate = 1e5; s.S.svGoal = s.S.svEst + 1e6; };      // open loop toward a goal far away
  const s = quiet(servoSim()); run(s, 0.5); full(s); run(s, 3);
  const rpm = s.S.svW * 60 / (2 * Math.PI);
  check('full drive, no load: the spec no-load speed 66.7 rpm (±1%)', Math.abs(rpm / 66.667 - 1) < 0.01, rpm.toFixed(2) + ' rpm at ' + s.S.svUs + ' µs');
  check('full drive, no load: the no-load current 170 mA (±5%)', Math.abs(s.S.svI / 0.170 - 1) < 0.05, (s.S.svI * 1000).toFixed(0) + ' mA');
  check('full drive, no load: the torque left at the shaft is about zero', Math.abs(s.S.svTau) < 0.01, s.S.svTau.toFixed(4) + ' N·m');
  const h = quiet(servoSim({ mass: 500, armMass: 500 })); run(h, 0.5); full(h);  // cube and wheel both far too heavy to move
  let load = 0;
  for (let t = 0; t < 0.04; t += 0.001) { h.advance(0.001); load = Math.max(load, h.Ja * (h.S.svAcc - h.S.ac)); }
  check('a load it cannot move gets the spec stall torque 1.079 N·m (±1%)', Math.abs(load / 1.0787 - 1) < 0.01, load.toFixed(4) + ' N·m');
}

// 3. the wheel stops, so does the cube (a short move: on a long spin the air drag takes some spin away from the whole
//    satellite, so it drifts back slowly afterwards, as a real one would)
{
  const s = servoSim(); run(s, 1);
  s.P.topTarget = 20; s.applyMode(); run(s, 3);
  const h1 = s.S.thc; run(s, 5);
  check('cube stays put after the wheel stops', Math.abs((s.S.thc - h1) * R2D) < 0.3, 'drift ' + ((s.S.thc - h1) * R2D).toFixed(3) + '°');
}

// 4. neutral pulses (1500 µs) do not creep the wheel
{
  const s = servoSim(); run(s, 1);
  const w0 = s.S.sv; run(s, 5);
  check('neutral pulse holds the wheel still', Math.abs((s.S.sv - w0) * R2D) < 0.1, 'moved ' + ((s.S.sv - w0) * R2D).toFixed(3) + '°');
}

// 5. orbit mode: the cube keeps turning at 360° per period (60 s → 6 °/s)
{
  const s = servoSim(); run(s, 1);
  s.setMode('calgyro'); run(s, 3);
  s.setMode('orbit'); run(s, 15);
  const a0 = s.S.thc; run(s, 10);
  const rate = (s.S.thc - a0) * R2D / 10;
  check('orbit: cube turns about 6 °/s', rate > 4.5 && rate < 7.5, rate.toFixed(2) + ' °/s');
}

// 6. compass calibration: the wheel turns the cube a full turn by itself
{
  const s = servoSim(); run(s, 1);
  const a0 = s.S.thc; let maxTurn = 0;
  s.setMode('calmag');
  for (let t = 0; t < 40; t += 0.05) { s.advance(0.05); maxTurn = Math.max(maxTurn, Math.abs(s.S.thc - a0) * R2D); }
  check('compass calibration finishes', s.S.magCal === true && s.S.mode === 'pos', 'mode ' + s.S.mode);
  check('the cube turned a full turn during it', maxTurn > 360, 'turned ' + maxTurn.toFixed(0) + '°');
}

// 7. closed loop far away: hold 120° from rest, every board choice
for (const top of ['esp32', 'uno', 'rpi']) {
  const s = servoSim({ topBoard: top }); run(s, 1);
  s.setMode('calgyro'); run(s, 3);
  s.P.headingRef = 120; s.setMode('hold'); run(s, 30);
  const e = ((120 - s.S.psiHatU * R2D) % 360 + 540) % 360 - 180;
  check(`hold 120°, top ${top}: estimate on target`, Math.abs(e) < 2, 'error ' + e.toFixed(2) + '°');
}

// 8. the wheel has a top speed: a hard push in hold mode saturates it, and it says so
{
  const s = servoSim(); run(s, 1);
  s.setMode('calgyro'); run(s, 3);
  s.P.headingRef = Math.round((s.S.psiHatU * R2D % 360 + 360) % 360); s.setMode('hold'); run(s, 3);
  s.push(1); s.push(1); s.push(1);                   // 1.8 rad/s ≈ 103 °/s, more than 77 °/s
  let sat = false; for (let t = 0; t < 4; t += 0.05) { s.advance(0.05); sat = sat || s.S.svSat; }
  check('a hard push saturates the wheel and is reported', sat);
}

// 9. power: the servo runs from the 2S pack through a 6 V UBEC; spinning costs about a watt, standing still almost nothing
{
  const s = servoSim(); run(s, 2);
  const rest = s.S.pCube;
  s.setMode('orbit'); run(s, 8);
  const spin = s.S.pCube;
  s.setMode('off'); run(s, 6);
  check('spinning draws more than 0.5 W extra', spin - rest > 0.5, 'rest ' + rest.toFixed(2) + ' W, spinning ' + spin.toFixed(2) + ' W');
  check('no pulses: back near the resting draw', Math.abs(s.S.pCube - rest) < 0.1, 'off ' + s.S.pCube.toFixed(2) + ' W');
}

// 10. the other two methods still turn the CubeSat as before
{
  const w = new CS.Sim({ act: 'rw' }); run(w, 1); w.P.topTarget = 90; w.applyMode(); run(w, 12);
  check('reaction wheel still slews to 90°', Math.abs(w.S.thc * R2D - 90) < 3, 'cube ' + (w.S.thc * R2D).toFixed(1) + '°');
  const t = new CS.Sim({ act: 'sling', wire: 'rope', wd: 1.0 }); run(t, 1); t.P.topTarget = 90; t.applyMode(); run(t, 20);
  check('sling twist still turns the cube toward 90°', t.S.thc * R2D > 60, 'cube ' + (t.S.thc * R2D).toFixed(1) + '°');
}

console.log(fails ? `\n${fails} of ${n} FAILED` : `\nall ${n} OK`);
process.exitCode = fails ? 1 : 0;
