// Sling method (stepper on the frame twists the sling): swing, hold and board/driver checks
const C = require('../sim.js');
const fmt = (x, n=2) => (typeof x === 'number' ? x.toFixed(n) : x);
function run(sim, seconds) { const n = Math.round(seconds / 0.02); for (let i = 0; i < n; i++) sim.advance(0.02); }
function stats(sim, label) {
  const S = sim.S, phi = sim.phi()*C.R2D;
  console.log(label, '| t', fmt(S.t,1), 'phi', fmt(phi,1), 'thc', fmt(S.thc*C.R2D,1), 'psiHat', fmt(S.psiHatU*C.R2D,1), 'wc', fmt(S.wc*C.R2D,2),
    'I', fmt(Math.hypot(S.ia,S.ib),3), 'Te', fmt(S.Te,4), 'slip', S.slipEvents, 'encErr', fmt(S.encErr,2), 'Tm', fmt(S.Tm,1), 'stepRate', fmt(S.stepRate,0), 'starved', S.starved);
}
// 1. position move
let s = new C.Sim({act:'sling', wire:'rope', wd:1.0});
console.log('k', s.kw.toExponential(3), 'Jc', s.Jc.toExponential(3), 'Tn', s.Tn.toFixed(2), 's', 'Km', s.Km.toFixed(4));
let t0 = Date.now(); s.set('topTarget', 90); run(s, 3); stats(s, 'pos 3s'); run(s, 7); stats(s, 'pos 10s');
const el = (Date.now()-t0)/1000; console.log('perf: 10 s sim in', el.toFixed(2), 's  =>', (10/el).toFixed(1), 'x realtime');
// min/max of thc over the last 6 s
{ const H = s.H; let mn=1e9,mx=-1e9; for (let k=0;k<1200;k++){ const i=(H.i-1-k+H.n)%H.n; mn=Math.min(mn,H.f.thc[i]); mx=Math.max(mx,H.f.thc[i]); } console.log('  cube swing last 6s:', mn.toFixed(1), '..', mx.toFixed(1)); }
// 2. hold mode
s = new C.Sim({act:'sling', wire:'rope', wd:1.0}); s.P.headingRef = 45; s.setMode('hold'); run(s, 2); stats(s, 'hold 2s'); run(s, 8); stats(s, 'hold 10s'); run(s, 15); stats(s, 'hold 25s');
console.log('  link sent/recv/lost', s.S.sent, s.S.recv, s.S.lost, 'lat ms', (s.S.lastLat*1000).toFixed(1), 'serialUse', s.S.serialUse.toFixed(2));
// 3. sun mode
s = new C.Sim({act:'sling', wire:'rope', wd:1.0}); s.setMode('sun'); run(s, 25); stats(s, 'sun 25s'); console.log('  sunBearing', (s.S.sunBearing*C.R2D).toFixed(1), 'valid', s.S.sunValid, 'sunV', s.S.sunV.map(v=>v.toFixed(2)).join(','));
// 4. orbit
s = new C.Sim({act:'sling', wire:'rope', wd:1.0}); s.setMode('orbit'); let ecl=0, tot=0; for (let i=0;i<3000;i++){ s.advance(0.02); tot++; if(!s.S.lampLit) ecl++; } stats(s, 'orbit 60s'); console.log('  eclipse fraction', (ecl/tot).toFixed(2));
// 5. stall at 12 V
s = new C.Sim({act:'sling', wire:'rope', wd:1.0, Vs:12, vmax:6000, amax:20000}); s.set('topTarget', 3600); run(s, 3); stats(s, 'fast12V 3s'); console.log('  pullout at 10 rps', s.pullout(10).toFixed(3), ' at 14 rps', s.pullout(14).toFixed(3));
s = new C.Sim({act:'sling', wire:'rope', wd:1.0, Vs:24, vmax:6000, amax:20000}); s.set('topTarget', 3600); run(s, 3); stats(s, 'fast24V 3s');
// 6. calibrations
s = new C.Sim({act:'sling', wire:'rope', wd:1.0}); s.setMode('calgyro'); run(s, 2.5); console.log('gyro cal est', s.S.gyroBiasEst.toFixed(3), 'true', s.S.gyroB.toFixed(3), 'mode', s.S.mode);
s = new C.Sim({act:'sling', wire:'rope', wd:1.0}); s.setMode('calmag'); run(s, 25); console.log('mag cal', s.S.magCal, 'off', s.S.magOff.map(v=>v.toFixed(2)), 'scl', s.S.magScl.map(v=>v.toFixed(3)), 'hard', s.hard.map(v=>v.toFixed(2)), 'mode', s.S.mode, 'prog', s.S.cal && s.S.cal.prog);
run(s, 1); 
// heading error before/after calibration
// 7. other boards in hold mode
for (const b of ['uno','rpi']) { s = new C.Sim({act:'sling', wire:'rope', wd:1.0}); s.set('topBoard', b); s.P.headingRef = 45; s.setMode('hold'); run(s, 25); stats(s, 'hold '+b); }
// 8. microstep + gear change mid-run
s = new C.Sim({act:'sling', wire:'rope', wd:1.0}); s.set('topTarget', 45); run(s, 2); s.set('ms', 4); run(s, 2); s.set('gear', 3); run(s, 3); stats(s, 'ms4 gear3'); s.set('driver','A4988'); run(s,1); stats(s,'A4988'); s.set('driver','DRV8825'); s.set('ms',32); run(s,1); stats(s,'DRV8825 ms32');
// 9. off mode: unwinding
s = new C.Sim({act:'sling', wire:'rope', wd:1.0}); s.set('topTarget', 180); run(s, 4); s.setMode('off'); run(s, 6); stats(s, 'off after twist'); s.setMode('pos'); run(s, 2); stats(s, 're-enable');
