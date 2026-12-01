/* sim.js — physics, sensor and controller models for a CubeSat hanging on a sling. Three ways to turn it:
   'servo' a 180° hobby servo (MG996R) on top of the CubeSat swings a weighted arm; the reaction turns the CubeSat
           the other way (Newton's third law). The sling only carries the weight;
   'rw'    a reaction wheel on top of the CubeSat (NEMA17 + flywheel); the sling only carries the weight;
   'sling' a stepper on the frame twists the top of a torsion sling and the CubeSat follows.
   All angles are clockwise-positive seen from above (compass sense), radians internally. Step 25 µs. */
(function (G) {
  'use strict';
  const TAU = Math.PI * 2, D2R = Math.PI / 180, R2D = 180 / Math.PI, NR = 50, HALF = Math.PI / 2, E0 = Math.PI / 4;
  const MAG_LSB = 10.9;                 // HMC5883L at gain 1090 LSB/G: counts per µT
  const wrapPi = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  const wrap360 = d => { d %= 360; return d < 0 ? d + 360 : d; };
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

  // ------------------------------------------------------------------ catalogue
  const MOTORS = {
    '17HS4401': { label: 'NEMA17 17HS4401 (ยาว 40 มม.)', Ir: 1.7, R: 1.5, L: 2.8e-3, Th: 0.40, Td: 0.022, J: 54e-7, len: 40 },
    '17HS19-2004S1': { label: 'NEMA17 17HS19-2004S1 (ยาว 48 มม.)', Ir: 2.0, R: 1.4, L: 3.0e-3, Th: 0.59, Td: 0.025, J: 82e-7, len: 48 }
  };
  const DRIVERS = {
    A4988: { label: 'A4988', ms: [1, 2, 4, 8, 16], Ipk: 2.0, interp: false, ihold: false, note: 'ตั้งกระแสด้วย Vref = 8 × I × Rcs (Rcs = 0.068 Ω บนบอร์ด Pololu)' },
    DRV8825: { label: 'DRV8825', ms: [1, 2, 4, 8, 16, 32], Ipk: 2.2, interp: false, ihold: false, note: 'ตั้งกระแสด้วย Vref = I ÷ 2 (บอร์ด Pololu)' },
    TMC2209: { label: 'TMC2209', ms: [1, 2, 4, 8, 16, 32, 64, 128, 256], Ipk: 2.8, interp: true, ihold: true, note: 'ตั้งกระแสผ่าน UART, เกลี่ยเป็น 256 ไมโครสเต็ปให้เอง (MicroPlyer) และลดกระแสตอนหยุด (IHOLD)' }
  };
  const BOARDS = {
    esp32: { key: 'esp32', label: 'ESP32 DevKitC', short: 'ESP32', cpu: 'Xtensa LX6 2 คอร์ 240 MHz', ram: '520 KB', adc: { bits: 12, vref: 3.3, esp: true },
      radio: 'Wi-Fi + Bluetooth', io: '3.3 V', stepMax: 50000, stepLib: 'FastAccelStepper (ตัวจับเวลาฮาร์ดแวร์)',
      jit: { base: 0.5e-6, p: 0, spike: 0 }, hubHz: 200, obcHz: 200, obcJit: 0.3e-3, power: '0.15–0.5 W' },
    uno: { key: 'uno', label: 'Arduino Uno R3', short: 'Arduino Uno', cpu: 'ATmega328P 16 MHz', ram: '2 KB', adc: { bits: 10, vref: 5.0 },
      radio: 'ไม่มี', io: '5 V', stepMax: 4000, stepLib: 'AccelStepper (เรียก run() ใน loop)',
      jit: { base: 25e-6, p: 0.03, spike: 350e-6 }, hubHz: 100, obcHz: 100, obcJit: 0.5e-3, power: '≈0.25 W' },
    rpi: { key: 'rpi', label: 'Raspberry Pi 4 Model B', short: 'Raspberry Pi 4', cpu: 'Cortex-A72 4 คอร์ 1.5 GHz (Linux)', ram: '1–8 GB', adc: null,
      radio: 'Wi-Fi + Bluetooth', io: '3.3 V', stepMax: 1500, stepLib: 'RPi.GPIO + time.sleep (Python)',
      jit: { base: 80e-6, p: 0.01, spike: 2.0e-3 }, hubHz: 100, obcHz: 50, obcJit: 4e-3, power: '≈3 W' }
  };
  const WIRES = {
    rope: { label: 'สลิงสแตนเลส 7×7 (ตีเกลียว)', G: 77e9, eta: 0.12, allow: 300e6 },
    steel: { label: 'ลวดเหล็กกล้า (ลวดเปียโน)', G: 79e9, eta: 1.0, allow: 600e6 },
    nylon: { label: 'เอ็นไนลอน', G: 1.0e9, eta: 1.0, allow: 20e6 },
    pe: { label: 'สาย PE ถัก (Dyneema) บิดน้อยมาก', G: 1.5e9, eta: 0.05, allow: 1200e6 }
  };
  // MG996R (TowerPro datasheet): stall 9.4 kgf·cm and 0.17 s/60° at 4.8 V, 11 kgf·cm and 0.14 s/60° at 6 V; stall
  // current 2.5 A at 6 V; dead band 5 µs; 55 g. A brushed motor drives the output through ≈300:1 metal gears and a
  // pot on the output closes the position loop. Jg is the motor's rotor seen at the output (Jrotor × N², estimated),
  // fric the gear friction that sets the 170 mA no-load running current.
  const SERVO = { key: 'MG996R', label: 'MG996R', mass: 0.055, v: [4.8, 6.0], tq: [9.4, 11.0], spd: [0.17, 0.14], Ist6: 2.5,
    Iidle: 0.01, db: 5, us: [500, 2500], band: 4, Jg: 1.5e-3, fric: 0.07 };
  // the arm on the horn: a 106 mm (2U) or 92 mm (ArduSat) aluminium bar, 12 × 4 mm, with a brass weight on each end.
  // The weights' centres sit 41 mm (2U) or 34 mm (ArduSat) from the shaft so they clear the yoke rods.
  const ARM = { '2u': 0.041, ardusat: 0.034 };
  // which board does what for a given board on the frame. In the 1U ArduSat there is no room for a USB plug between
  // the stacked boards, so the hub talks to the Pi over the Pi's GPIO UART (pins 8 and 10) instead of a USB cable.
  function rolesFor(top, sat) {
    const one = sat === 'ardusat';
    if (top === 'uno') return { top: 'uno', hub: 'esp32', obc: 'rpi',
      link: { label: 'Bluetooth SPP: RPi → HC-05 → Uno', lat: 18e-3, jit: 10e-3, loss: 0.002 },
      serial: { label: one ? 'UART 921600 บอด (ESP32 → GPIO 14/15 ของ RPi)' : 'UART 921600 บอด (ESP32 → RPi ทาง USB)',
        labelEn: one ? 'UART 921600 baud (ESP32 → RPi GPIO 14/15)' : 'UART 921600 baud (ESP32 → RPi over USB)', baud: 921600 } };
    if (top === 'rpi') return { top: 'rpi', hub: 'uno', obc: 'esp32',
      link: { label: 'Wi-Fi UDP: ESP32 → RPi', lat: 5e-3, jit: 4e-3, loss: 0.005 },
      serial: { label: 'UART 115200 บอด (Uno → ESP32 ผ่านตัวแบ่งแรงดัน 5 → 3.3 V)', labelEn: 'UART 115200 baud (Uno → ESP32 via 5 → 3.3 V divider)', baud: 115200 } };
    return { top: 'esp32', hub: 'uno', obc: 'rpi',
      link: { label: 'Wi-Fi UDP: RPi → ESP32', lat: 4e-3, jit: 3e-3, loss: 0.005 },
      serial: one ? { label: 'UART 115200 บอด (Uno → GPIO 14/15 ของ RPi ผ่านตัวแบ่งแรงดัน 5 → 3.3 V)', labelEn: 'UART 115200 baud (Uno → RPi GPIO 14/15 via 5 → 3.3 V divider)', baud: 115200 }
        : { label: 'USB Serial 115200 บอด (Uno → RPi)', labelEn: 'USB Serial 115200 baud (Uno → RPi)', baud: 115200 } };
  }

  // the two satellites: mass with boards, air drag on the spin axis, and the wheel motor's stray field at the magnetometer
  const SATS = {
    '2u': { label: 'Universal 2U', mass: 0.85, cq: 3.7e-6, rotorUT: 0.35 },
    ardusat: { label: 'ArduSat 1U', mass: 0.65, cq: 1.9e-6, rotorUT: 1.6 }      // 1U: half the height, pedestal closer to the motor
  };
  const DEFAULTS = {
    sat: '2u', act: 'servo',
    armMass: 0.096, svRate: 90, svV: 6,
    motor: '17HS4401', driver: 'TMC2209', ms: 16, Ipk: 1.2, Vs: 24, gear: 1, ihold: 0.5,
    vmax: 180, amax: 720,
    wire: 'pe', wd: 0.3, wl: 0.60, zeta: 0.01, mass: 0.85,
    topBoard: 'esp32',
    gyroFs: 250, dlpf: 44, gyroBias: 1.2, imuR: 25,
    magHard: 7, magCur: 1.5, earthH: 40, earthV: 11,
    orbitT: 60,
    air: 0, timeScale: 1,
    kp: 0.6, ki: 0.15, kd: 1.7, cfTau: 2.0,
    headingRef: 45, topTarget: 0
  };

  function rng(seed) {
    let a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const PEND = 512;

  class Sim {
    constructor(p) {
      this.P = Object.assign({}, DEFAULTS, p || {});
      this.dt = 25e-6;
      this.pendT = new Float64Array(PEND); this.pendD = new Int8Array(PEND); this.pendN = 0;
      this.reset();
    }
    gauss() {
      if (this._g !== null) { const g = this._g; this._g = null; return g; }
      let u = this.r(); while (u < 1e-12) u = this.r();
      const v = this.r(), m = Math.sqrt(-2 * Math.log(u));
      this._g = m * Math.sin(TAU * v); return m * Math.cos(TAU * v);
    }

    derive() {
      const p = this.P, M = MOTORS[p.motor], D = DRIVERS[p.driver], W = WIRES[p.wire];
      this.M = M; this.D = D; this.W = W;
      this.Km = M.Th / (Math.SQRT2 * M.Ir);
      this.Iset = Math.min(p.Ipk, D.Ipk);
      this.rw = p.act === 'rw';
      this.servo = p.act === 'servo';
      this.cubeAct = this.rw || this.servo;                 // the actuator rides on the CubeSat; the sling only carries it
      this.G = this.rw ? 1 : p.gear;                       // the reaction wheel is direct drive
      this.Jm = M.J + 20e-7 + (this.G > 1 ? 6.5e-6 / (this.G * this.G) + 1.5e-6 : 4e-7);
      this.Bm = 3e-4; this.Tc = 0.006; this.Tbear = 0.002; this.Kc = 200;
      this.spr = 200 * p.ms * this.G / TAU;
      const d = p.wd * 1e-3;
      this.kw = W.eta * W.G * Math.PI * Math.pow(d, 4) / (32 * p.wl);
      this.Jc = p.mass * (0.1 * 0.1 + 0.1 * 0.1) / 12;
      // reaction wheel: Ø70 × 8 mm steel flywheel on the rotor; the stator, yoke and driver board turn with the cube
      this.Jfly = 1.5e-4; this.Jw = this.Jm + this.Jfly;
      this.JcRW = this.Jc + 2.2e-4;
      this.ratio = (this.JcRW + this.Jw) / this.Jw;          // wheel turns per cube turn (momentum balance)
      // servo: brass weights (Ø24 mm) on a bar; the servo case, cradle, yoke and UBEC turn with the cube
      const R = ARM[p.sat] || ARM['2u'], m = p.armMass, L = 2 * R + 0.024, mb = 2700 * L * 0.012 * 0.004;
      this.armR = R;
      this.Ja = 2 * m * R * R + m * 0.012 * 0.012 + mb * (L * L + 0.012 * 0.012) / 12 + 1e-6;
      this.JcSV = this.Jc + 1.6e-4;
      const Jt = this.JcSV + this.Ja;
      this.Jd = this.Ja + SERVO.Jg - this.Ja * this.Ja / Jt;   // what the servo's own loop has to swing
      const f = clamp((p.svV - SERVO.v[0]) / (SERVO.v[1] - SERVO.v[0]), 0, 1.5);
      this.svTq = (SERVO.tq[0] + (SERVO.tq[1] - SERVO.tq[0]) * f) * 0.0980665;                    // kgf·cm → N·m
      this.svW0 = (Math.PI / 3) / (SERVO.spd[0] + (SERVO.spd[1] - SERVO.spd[0]) * f);              // no-load speed, rad/s
      this.svIst = SERVO.Ist6 * p.svV / 6;
      this.svDb = SERVO.db / 2 / (SERVO.us[1] - SERVO.us[0]) * Math.PI;                             // ± half the dead band
      if (this.servo) this.ratio = Jt / this.Ja;               // servo turns per cube turn
      const Jbody = this.rw ? this.JcRW + this.Jw : this.servo ? Jt : this.Jc;
      this.cw = 2 * p.zeta * Math.sqrt(this.kw * Jbody);
      this.SAT = SATS[p.sat] || SATS['2u']; this.cq = this.SAT.cq;
      this.Tn = TAU * Math.sqrt(Jbody / this.kw);
      this.roles = rolesFor(p.topBoard, p.sat);
      this.bTop = BOARDS[this.roles.top]; this.bHub = BOARDS[this.roles.hub]; this.bObc = BOARDS[this.roles.obc];
      // step (or servo) pulses: the frame board twists the sling; for the wheel or the servo, the ESP32 in the cube if
      // there is one, else the Uno hub
      this.bStep = this.cubeAct ? (this.roles.obc === 'esp32' ? this.bObc : this.bHub) : this.bTop;
      this.stepInCube = this.cubeAct ? (this.bStep === this.bObc ? 'obc' : 'hub') : null;
      this.kpRW = 2.0 * p.kp; this.kiRW = 0.6 * p.ki; this.kdRW = 1.2 * p.kd;
      this.kpSV = 5 * p.kp; this.kiSV = 2 * p.ki; this.kdSV = p.kd / 1.7;
      this.wMax = 30;                                           // wheel speed limit the OBC asks for, rad/s rel.
      this.gyroSens = 32768 / p.gyroFs;
      const adc = this.bHub.adc;
      this.adcMax = (1 << adc.bits) - 1; this.adcVref = adc.vref; this.adcEsp = !!adc.esp;
      this.sunFs = adc.esp ? 2.4 : 4.0;
      const hd = [0.8, -0.5, 0.33], hn = Math.hypot(hd[0], hd[1], hd[2]);
      this.hard = hd.map(v => v / hn * p.magHard);
      this.camOn = this.roles.obc === 'rpi';
      this.thermal();
    }
    vs() { return this.cubeAct ? Math.max(5, this.S ? this.S.vbatt : 8) : this.P.Vs; }   // wheel motor runs from the 2S pack
    thermal() {                       // cached decay factors that depend on coil temperature
      const S = this.S, Rt = this.M.R * (1 + 0.00393 * ((S ? S.Tm : 25) - 25));
      this.Rt = Rt;
      this.aU = Math.exp(-(this.Kc + Rt) * this.dt / this.M.L);
      this.aS = Math.exp(-Rt * this.dt / this.M.L);
    }

    reset() {
      this.r = rng(20261127); this._g = null; this.pendN = 0; this.vsNow = 8;
      this.S = null;
      this.derive();
      const p = this.P, thm0 = E0 / NR;
      this.S = {
        t: 0, mode: 'pos', modeT: 0,
        thm: thm0, wm: 0, am: 0, thm0, ia: 0, ib: 0, va: 0, vb: 0, Te: 0, Tm: 25, Tamb: 25, pcu: 0,
        micro: 0, dirLast: 1, lastStepT: -10, stepInt: 0.01, eEnd: E0, eApplied: E0,
        stepsIssued: 0, stepRate: 0, stepCnt: 0, stepWin: 0, starved: false,
        gen: { p: 0, v: 0, target: 0, vt: 0, mode: 'pos' },
        enabled: true, holdCut: false, supplyP: 0, supplyAcc: 0, supplyN: 0,
        thc: 0, wc: 0, ac: 0, tauS: 0, tauAir: 0,
        gyroB: p.gyroBias, gyroLp: [0, 0, 0], accLp: [0, 0, 9.81], imuReg: null, imuTemp: 25,
        magReg: [0, 0, 0], tempReg: 25, tCube: 25, dsAcc: 0, ina: { v: 7.9, i: 400 },
        soc: 0.85, vbatt: 8.1, ibatt: 0.45, pCube: 3.4, lampLit: false,
        enc: 0, encErr: 0, slipEvents: 0, slipNow: false,
        pkt: null, pktQ: [], pktN: 0, serialUse: 0,
        psiHatU: 0, psiGyroU: 0, psiMag: 0, rateHat: 0, gyroBiasEst: 0, gyroCal: false,
        magCal: false, magOff: [0, 0], magScl: [1, 1], sunBearing: 0, sunValid: false, sunV: [0, 0, 0, 0],
        refU: NaN, integ: 0, phiCmd: 0, wcmd: 0, rwRef: 0, refRamp: 0,
        linkQ: [], sent: 0, recv: 0, lost: 0, lastLat: 0, obcLastT: 0, cal: null, msg: '', msgT: -10,
        nImu: 0, nMag: 0, nHub: 0, nObc: 0, nEnc: 0, nSlow: 0,
        // servo: shaft angle 0…π (500…2500 µs), counter-clockwise seen from above; the arm starts in the middle
        sv: HALF, svW: 0, svAcc: 0, svCmd: HALF, svGoal: HALF, svTarget: HALF, svRef: HALF, svUs: 1500, svOn: true,
        svI: SERVO.Iidle, svTau: 0, svSat: false, svPacc: 0, svPn: 0, svPavg: 0, nPwm: 0, pwmT: 0,
        svCmdObc: HALF, svCmdRate: 0, rateLp: 0, cmdRateLp: 0, hand: null
      };
      this.thermal();
      const nH = 4000, nS = 8192;
      this.H = { n: nH, i: 0, len: 0, f: {} };
      for (const k of ['t', 'thc', 'phi', 'psi', 'ref', 'twist', 'rpm', 'iamp', 'te', 'lag', 'gz', 'rate', 'magh', 'trueh', 's0', 's1', 's2', 's3', 'enc', 'sps'])
        this.H.f[k] = new Float32Array(nH);
      this.SC = { n: nS, i: 0, len: 0, ia: new Float32Array(nS), ib: new Float32Array(nS), st: new Uint8Array(nS), dir: new Int8Array(nS) };
      this.nextRec = 0;
      this.applyMode();
    }

    phi() { return this.cubeAct ? 0 : (this.S.thm - this.S.thm0) / this.G; }   // angle of the sling's top end
    closed() { const m = this.S.mode; return m === 'hold' || m === 'orbit' || m === 'calmag'; }   // wheel modes run by the OBC
    wheel() { return this.S.thm - this.S.thm0; }                                // rotor angle against its stator
    guess() {                                                                   // open-loop cube angle
      const S = this.S;
      return this.servo ? (S.sv - S.svRef) / this.ratio : this.rw ? (S.rwRef - this.wheel()) / this.ratio : this.phi();
    }
    svReach() {                       // headings the arm can still reach from here, [lowest, highest] in rad (estimate frame)
      const S = this.S; return [S.psiHatU - S.sv / this.ratio, S.psiHatU + (Math.PI - S.sv) / this.ratio];
    }

    set(k, v) {
      const p = this.P, S = this.S, old = p[k];
      if (old === v) return;
      if (k === 'ms') {
        const f = v / old;
        S.micro = Math.round(S.micro * f); S.gen.p *= f; S.gen.v *= f; S.gen.target *= f; S.gen.vt *= f;
        this.pendN = 0;
        S.eEnd = S.eApplied = E0 + S.micro * HALF / v;
      }
      if (k === 'act' || k === 'sat') { p[k] = v; this.reset(); return; }
      if (k === 'gear' && this.rw) { p.gear = v; this.derive(); this.applyMode(); return; }
      if (k === 'gear') {
        const phi = this.phi();
        p.gear = v; this.derive();
        S.thm0 = S.thm - phi * v;
        S.gen.p = (S.thm - S.thm0) * NR / HALF * p.ms; S.gen.v = 0;
        this.applyMode(); return;
      }
      p[k] = v;
      if (k === 'driver') {
        const D = DRIVERS[v];
        if (D.ms.indexOf(p.ms) < 0) { const n = D.ms.reduce((b, m) => Math.abs(m - p.ms) < Math.abs(b - p.ms) ? m : b, D.ms[0]); p.driver = v; this.set('ms', n); }
      }
      if (k === 'gyroBias') S.gyroB = v;
      this.derive();
      if (k === 'topBoard') { S.pktQ.length = 0; S.linkQ.length = 0; this.pendN = 0; S.integ = 0; S.pkt = null; }
      if (k === 'topTarget' || k === 'orbitT' || k === 'ms') this.applyMode();
    }

    setMode(m) {
      const S = this.S;
      if (this.servo && m === 'orbit') return;              // endless turning is beyond a 180° servo
      if (m !== 'calmag' && m !== 'calgyro') S.cal = null;
      S.mode = m; S.modeT = S.t; S.integ = 0; S.refU = NaN;
      if (m === 'hold' || m === 'sun') {
        const k = Math.round((this.guess() - S.psiHatU) / TAU); S.psiHatU += k * TAU; S.psiGyroU += k * TAU;
        S.wcmd = S.wm;
      }
      if (this.rw && m === 'pos') S.rwRef = this.wheel() + this.ratio * this.P.topTarget * D2R;
      if (this.servo) {
        if (m === 'pos') S.svRef = S.svCmd - this.ratio * this.P.topTarget * D2R;   // the arm stays where it is
        S.svGoal = S.svCmd; S.svCmdObc = S.svCmd; S.svCmdRate = 0; S.rateLp = S.rateHat; S.cmdRateLp = 0;
        // a full turn for the compass is beyond the servo: someone turns the CubeSat one turn by hand, then turns it
        // back so the sling is not left twisted
        if (m === 'calmag') S.hand = { w: 24 * D2R, from: S.thc };
        else if (S.hand && S.hand.back === undefined) S.hand = { back: S.hand.from };
      }
      if (this.rw && (m === 'orbit' || m === 'calmag')) {
        const k = Math.round((this.guess() - S.psiHatU) / TAU); S.psiHatU += k * TAU; S.psiGyroU += k * TAU;
        S.refRamp = S.psiHatU; S.wcmd = S.wm;
      }
      if (m === 'calgyro') S.cal = { type: 'gyro', sum: 0, n: 0, start: S.t, until: S.t + 2, prog: 0 };
      if (m === 'calmag') S.cal = { type: 'mag', mnx: 1e9, mxx: -1e9, mny: 1e9, mxy: -1e9, start: S.psiGyroU, until: S.t + 60, prog: 0 };
      this.applyMode();
    }
    applyMode() {
      const S = this.S, p = this.P, g = S.gen, spr = this.spr;
      S.enabled = S.mode !== 'off';
      if (this.servo) {                                // open loop: the arm angle the momentum balance asks for
        if (S.mode === 'pos') {
          const want = S.svRef + this.ratio * p.topTarget * D2R;
          S.svGoal = clamp(want, 0, Math.PI); S.svSat = want < -1e-6 || want > Math.PI + 1e-6;
        } else if (S.mode !== 'hold' && S.mode !== 'sun') S.svGoal = S.svCmd;
        return;
      }
      if (this.rw) {                                   // the wheel turns the other way, ratio times further than the cube
        const R = this.ratio;
        if (S.mode === 'pos') { g.mode = 'pos'; g.target = Math.round((S.rwRef - R * p.topTarget * D2R) * spr); }
        else if (S.mode === 'calgyro') { g.mode = 'pos'; g.target = Math.round(g.p); }
        else if (S.mode === 'off') { g.mode = 'pos'; g.v = 0; }
        else { g.mode = 'vel'; g.vt = S.wcmd * spr; }
        return;
      }
      if (S.mode === 'pos') { g.mode = 'pos'; g.target = Math.round(p.topTarget * D2R * spr); }
      else if (S.mode === 'orbit') { g.mode = 'vel'; g.vt = (360 / p.orbitT) * D2R * spr; }
      else if (S.mode === 'calmag') { g.mode = 'vel'; g.vt = 24 * D2R * spr; }
      else if (S.mode === 'calgyro') { g.mode = 'pos'; g.target = Math.round(g.p); }
      else if (S.mode === 'off') { g.mode = 'pos'; g.v = 0; }
      else g.mode = 'pos';
    }
    push(dir) { this.S.wc += dir * 0.6; }
    stopHere() { this.P.topTarget = Math.round((this.cubeAct ? this.S.psiHatU : this.phi()) * R2D); }

    advance(realDt) {
      const sim = Math.min(realDt, 0.05) * this.P.timeScale;
      const n = Math.max(1, Math.round(sim / this.dt));
      for (let k = 0; k < n; k++) this.substep();
      return n;
    }
    jitter(b) { const j = b.jit; let x = j.base * (0.3 + 1.4 * this.r()); if (j.p > 0 && this.r() < j.p) x += j.spike * (0.5 + this.r()); return x; }

    substep() {
      const S = this.S, p = this.P, dt = this.dt, t = S.t;
      // ---- digital tasks on their own clocks
      if (t >= S.nImu) { this.imuInternal(); S.nImu += 1e-3; }
      if (t >= S.nMag) { this.magInternal(); S.nMag += 1 / 75; }          // HMC5883L output rate 75 Hz
      if (t >= S.nHub) { this.hubSample(); S.nHub += 1 / this.bHub.hubHz; }
      while (S.pktQ.length && S.pktQ[0].ta <= t) { S.pkt = S.pktQ.shift(); S.pktN++; }
      if (t >= S.nObc) { this.obcStep(); S.nObc = t + 1 / this.bObc.obcHz + (this.r() - 0.5) * this.bObc.obcJit; }
      if (S.linkQ.length) {
        for (let k = S.linkQ.length - 1; k >= 0; k--) {
          const c = S.linkQ[k];
          if (c.ta <= t) {
            S.linkQ.splice(k, 1); S.recv++; S.lastLat = c.ta - c.ts;
            if (this.servo) { if (S.mode === 'hold' || S.mode === 'sun') S.svCmd = S.svGoal = c.sv; }
            else if (this.rw && this.closed()) { S.gen.mode = 'vel'; S.gen.vt = c.w * this.spr; }
            else if (S.mode === 'hold' || S.mode === 'sun') {
              if (this.rw) { S.gen.mode = 'vel'; S.gen.vt = c.w * this.spr; }
              else S.gen.target = Math.round(clamp(c.phi, -60, 60) * this.spr);
            }
          }
        }
      }
      if (t >= S.nEnc) { this.encRead(); S.nEnc += 2e-3; }
      if (t >= S.nSlow) { this.slow(0.01); S.nSlow += 0.01; }

      if (this.servo) {
        this.servoStep(t, dt);
        S.t = t + dt;
        if (S.t >= this.nextRec) { this.record(); this.nextRec += 0.005; }
        return;
      }
      // ---- step generator (frame board, or the wheel board in the cube)
      const g = S.gen, b = this.bStep, spr = this.spr;
      const vWant = p.vmax * D2R * spr, vLim = Math.min(vWant, b.stepMax), aLim = p.amax * D2R * spr;
      S.starved = vWant > b.stepMax && (g.mode === 'pos' ? Math.abs(g.v) >= b.stepMax * 0.999 : false) || (g.mode === 'vel' && Math.abs(g.vt) > b.stepMax);
      if (S.enabled) {
        if (g.mode === 'vel') {
          const vt = clamp(g.vt, -b.stepMax, b.stepMax);
          g.v += clamp(vt - g.v, -aLim * dt, aLim * dt);
        } else {
          const d = g.target - g.p;
          if (Math.abs(d) < 0.5 && Math.abs(g.v) < aLim * dt * 4) g.v = 0;
          else {
            const stop = g.v * g.v / (2 * aLim);
            const want = (g.v * d > 0 && Math.abs(d) <= stop + Math.abs(g.v) * dt) ? 0 : Math.sign(d) * vLim;
            g.v += clamp(want - g.v, -aLim * dt, aLim * dt);
          }
        }
        const p0 = g.p; g.p += g.v * dt;
        let n = Math.floor(g.p) - Math.floor(p0);
        while (n !== 0 && this.pendN < PEND) {
          const dir = n > 0 ? 1 : -1;
          this.pendT[this.pendN] = t + this.jitter(b); this.pendD[this.pendN] = dir; this.pendN++;
          n -= dir; S.stepsIssued++;
        }
      } else { g.v = 0; }

      // ---- step pulses arriving at the driver
      let pulsed = 0, pdir = 0;
      for (let k = this.pendN - 1; k >= 0; k--) {
        if (this.pendT[k] <= t) {
          const dir = this.pendD[k];
          this.pendN--; this.pendT[k] = this.pendT[this.pendN]; this.pendD[k] = this.pendD[this.pendN];
          S.micro += dir; pulsed = 1; pdir = dir; S.stepCnt++;
          S.stepInt += (clamp(t - S.lastStepT, 2e-6, 0.02) - S.stepInt) * 0.25; S.lastStepT = t; S.dirLast = dir;
          S.eEnd = E0 + S.micro * HALF / p.ms;
        }
      }
      if (this.D.interp && p.ms < 256) {          // MicroPlyer: glide toward the latest step at the measured step rate
        const us = HALF / p.ms, d = S.eEnd - S.eApplied, maxd = us / S.stepInt * dt * 1.25;
        S.eApplied += clamp(d, -maxd, maxd);
        if (S.eEnd - S.eApplied > 2 * us) S.eApplied = S.eEnd - 2 * us; else if (S.eApplied - S.eEnd > 2 * us) S.eApplied = S.eEnd + 2 * us;
      } else S.eApplied = S.eEnd;

      // ---- driver current regulation, voltage limited (exact exponential update)
      const idleCut = this.D.ihold && (t - S.lastStepT) > 1.0;
      S.holdCut = idleCut && S.enabled;
      const I = S.enabled ? this.Iset * (idleCut ? p.ihold : 1) : 0;
      const sN = Math.sin(NR * S.thm), cN = Math.cos(NR * S.thm);
      const ea = -this.Km * S.wm * sN, eb = this.Km * S.wm * cN;
      const Vs = this.rw ? this.vsNow : p.Vs;
      this.phase(S.ia, I * Math.cos(S.eApplied), ea, Vs, S.enabled); S.ia = this._i; S.va = this._v;
      this.phase(S.ib, I * Math.sin(S.eApplied), eb, Vs, S.enabled); S.ib = this._i; S.vb = this._v;
      S.supplyAcc += S.va * S.ia + S.vb * S.ib; S.supplyN++;

      // ---- mechanics
      const Te = this.Km * (-S.ia * sN + S.ib * cN) - this.M.Td * Math.sin(4 * NR * S.thm);
      S.Te = Te;
      if (this.rw) {
        // reaction wheel: the rotor pushes on its stator, which is the CubeSat; only the sling and the air act from outside
        const fr = this.Bm * S.wm + (this.Tc + this.Tbear) * Math.tanh(S.wm / 0.05);
        const tin = Te - fr;                                      // stator → rotor
        const tauS = -this.kw * S.thc - this.cw * S.wc; S.tauS = tauS;
        const ac = (tauS - this.cq * S.wc * Math.abs(S.wc) + S.tauAir - tin) / this.JcRW;
        const am = tin / this.Jw - ac;                            // rotor relative to the cube
        S.wm += am * dt; S.thm += S.wm * dt; S.am = am;
        S.wc += ac * dt; S.thc += S.wc * dt; S.ac = ac;
      } else {
      const phi = (S.thm - S.thm0) / p.gear, phid = S.wm / p.gear;
      const tauS = this.kw * (phi - S.thc) + this.cw * (phid - S.wc);
      S.tauS = tauS;
      const fr = this.Bm * S.wm + this.Tc * Math.tanh(S.wm / 0.05) + this.Tbear / p.gear * Math.tanh(phid / 0.05);
      const am = (Te - fr - tauS / p.gear) / this.Jm;
      const ac = (tauS - this.cq * S.wc * Math.abs(S.wc) + S.tauAir) / this.Jc;
      S.wm += am * dt; S.thm += S.wm * dt; S.am = am;
      S.wc += ac * dt; S.thc += S.wc * dt; S.ac = ac;
      }

      const sc = this.SC; sc.ia[sc.i] = S.ia; sc.ib[sc.i] = S.ib; sc.st[sc.i] = pulsed; sc.dir[sc.i] = pdir || S.dirLast;
      sc.i = (sc.i + 1) % sc.n; if (sc.len < sc.n) sc.len++;
      S.t = t + dt;
      if (S.t >= this.nextRec) { this.record(); this.nextRec += 0.005; }
    }
    // ------------------------------------------------------------------ servo on the CubeSat
    // The board sends a pulse every 20 ms; its width (500…2500 µs) is the angle the servo's own loop drives to. Inside
    // the case a proportional drive with a 5 µs dead band runs a brushed motor through the gears; in the dead band the
    // bridge brakes, with no pulses it lets go. The arm and the cube push on each other through the gears: the cube
    // gets Ja·α̈ the other way, so the total spin (Jcube + Jarm)·ω + Jarm·α̇ only changes by outside torques.
    servoStep(t, dt) {
      const S = this.S, p = this.P, SV = SERVO, Jt = this.JcSV + this.Ja, r = this.Ja / Jt;
      if (S.mode === 'pos') {                          // the board sweeps the command toward the goal (svRate °/s)
        const st = p.svRate * D2R * dt; S.svCmd += clamp(S.svGoal - S.svCmd, -st, st);
      }
      if (t >= S.nPwm) {
        S.nPwm += 0.02; S.svOn = S.enabled;
        if (S.svOn) {
          let us = Math.round(SV.us[0] + clamp(S.svCmd, 0, Math.PI) / Math.PI * (SV.us[1] - SV.us[0]));   // writeMicroseconds()
          if (this.bStep.key === 'uno' && this.r() < 0.015) us += 1 + Math.floor(this.r() * 5);           // Timer1 ISR held up by another ISR
          S.svUs = us; S.pwmT = t;
          S.svTarget = clamp((us - SV.us[0]) / (SV.us[1] - SV.us[0]) * Math.PI, 0, Math.PI);
        }
      }
      const err = S.svTarget - S.sv, Tq = this.svTq, w0 = this.svW0;
      const u = !S.svOn || Math.abs(err) <= this.svDb ? 0 : clamp(err / (SV.band * D2R), -1, 1);
      const tem = S.svOn ? Tq * (u - S.svW / w0) : 0;            // drive minus back-EMF (a short-circuit brake when u = 0)
      let hand = 0;
      if (S.hand) {
        const h = S.hand, back = h.back !== undefined, d = back ? h.back - S.thc : 0;
        if (back && Math.abs(d) < 0.002 && Math.abs(S.wc) < 0.001) S.hand = null;      // let go
        else hand = clamp(Jt * ((back ? clamp(2 * d, -HALF / 1.5, HALF / 1.5) : h.w) - S.wc) / 0.25, -0.05, 0.05);
      }
      const tauS = -this.kw * S.thc - this.cw * S.wc; S.tauS = tauS;
      const text = tauS - this.cq * S.wc * Math.abs(S.wc) + S.tauAir + hand;
      let acc;
      if (S.svW === 0 && Math.abs(tem + r * text) <= SV.fric) acc = 0;          // gears hold: the arm turns with the cube
      else {
        const fr = SV.fric * Math.sign(S.svW !== 0 ? S.svW : tem + r * text);
        acc = (tem - fr + r * text) / this.Jd;
        const w1 = S.svW + acc * dt;
        if (S.svW !== 0 && Math.sign(w1) !== Math.sign(S.svW) && Math.abs(tem + r * text) <= SV.fric) acc = -S.svW / dt;   // friction stops it
      }
      S.svW += acc * dt; if (Math.abs(S.svW) < 1e-9) S.svW = 0;
      const ac = (text + this.Ja * acc) / Jt;
      S.wc += ac * dt; S.thc += S.wc * dt; S.ac = ac;
      S.sv += S.svW * dt; S.svAcc = acc;
      const lo = -0.05, hi = Math.PI + 0.05;                     // hard stops just past the pot's ends
      if (S.sv < lo || S.sv > hi) { S.wc -= r * S.svW; S.sv = clamp(S.sv, lo, hi); S.svW = 0; }   // the arm stops, the cube shares its spin
      S.svTau = tem;
      S.svI = SV.Iidle + (u !== 0 ? this.svIst * Math.abs(tem) / Tq : 0);
      S.svPacc += p.svV * S.svI; S.svPn++;
      // scope: the PWM line and the servo current
      const sc = this.SC, hiP = S.svOn && t - S.pwmT < S.svUs * 1e-6;
      sc.ia[sc.i] = S.svI; sc.ib[sc.i] = 0; sc.st[sc.i] = hiP ? 1 : 0; sc.dir[sc.i] = 1;
      sc.i = (sc.i + 1) % sc.n; if (sc.len < sc.n) sc.len++;
    }

    phase(i, iref, e, Vs, on) {
      const Rt = this.Rt, Kc = this.Kc;
      if (!on) {                                       // bridge off: current decays through the diodes
        if (Math.abs(i) < 1e-4) { this._i = 0; this._v = 0; return; }
        const v = i > 0 ? -Vs : Vs, iss = (v - e) / Rt; let n = iss + (i - iss) * this.aS;
        if ((n > 0) !== (i > 0)) n = 0; this._i = n; this._v = v; return;
      }
      const vU = Kc * (iref - i);
      if (vU <= Vs && vU >= -Vs) { const iss = (Kc * iref - e) / (Kc + Rt); this._i = iss + (i - iss) * this.aU; this._v = vU; return; }
      const v = vU > 0 ? Vs : -Vs, iss = (v - e) / Rt; let n = iss + (i - iss) * this.aS;
      if (vU > 0 && n > iref) n = iref; else if (vU < 0 && n < iref) n = iref;
      this._i = n; this._v = v;
    }

    // ------------------------------------------------------------------ sensors
    imuInternal() {
      const S = this.S, p = this.P;
      const wUp = -S.wc, aUp = -S.ac;                       // MPU-6050 Z axis points up
      const r = p.imuR * 1e-3, rf = r / Math.SQRT2, rl = -r / Math.SQRT2;
      const af = -aUp * rl - wUp * wUp * rf, al = aUp * rf - wUp * wUp * rl;
      const k = 1 - Math.exp(-TAU * p.dlpf * 1e-3);
      const nG = 0.005 * Math.sqrt(500), nA = 400e-6 * 9.81 * Math.sqrt(500);
      S.gyroB += 0.002 * Math.sqrt(1e-3) * this.gauss();
      const tc = 0.03 * (S.imuTemp - 25);
      const gz = wUp * R2D * 1.02 + S.gyroB + tc + nG * this.gauss();
      const gx = 0.3 + nG * this.gauss(), gy = -0.4 + nG * this.gauss();
      const lp = S.gyroLp; lp[0] += (gx - lp[0]) * k; lp[1] += (gy - lp[1]) * k; lp[2] += (gz - lp[2]) * k;
      const ax = af + 0.035 * 9.81 + nA * this.gauss(), ay = al - 0.02 * 9.81 + nA * this.gauss(), az = 9.81 * 1.01 + 0.05 * 9.81 + nA * this.gauss();
      const la = S.accLp; la[0] += (ax - la[0]) * k; la[1] += (ay - la[1]) * k; la[2] += (az - la[2]) * k;
      S.imuTemp += (S.tCube + 6 - S.imuTemp) * 1e-3 / 30;
      const sens = this.gyroSens, q = v => clamp(Math.round(v), -32768, 32767);
      S.imuReg = { gx: q(lp[0] * sens), gy: q(lp[1] * sens), gz: q(lp[2] * sens), ax: q(la[0] / 9.81 * 16384), ay: q(la[1] / 9.81 * 16384), az: q(la[2] / 9.81 * 16384), tr: q((S.imuTemp - 36.53) * 340) };
    }
    magInternal() {
      const S = this.S, p = this.P, psi = S.thc, h = this.hard;
      let bf = p.earthH * Math.cos(psi) * 1.04 + h[0];
      let bl = p.earthH * Math.sin(psi) * 0.97 + h[1] + p.magCur * S.ibatt;
      const bu = -p.earthV + h[2];
      if (this.rw) { const a = this.wheel(), u = this.SAT.rotorUT; bf += u * Math.cos(a); bl += u * Math.sin(a); }
      const n = 0.2, L = MAG_LSB;                            // µT rms; ±1.3 G range → 1090 LSB/G = 10.9 LSB/µT
      S.magReg[0] = Math.round((bf + n * this.gauss()) * L); S.magReg[1] = Math.round((bl + n * this.gauss()) * L); S.magReg[2] = Math.round((bu + n * this.gauss()) * L);
    }
    sunVolts(out) {          // no sun lamp: the photodiodes only see the room's ceiling lights, a little stronger toward the east
      const S = this.S, fs = this.sunFs, roomAz = HALF;
      const f = [0, Math.PI, -HALF, HALF];                  // front, back, left, right (cw from the camera face)
      for (let i = 0; i < 4; i++) {
        const c = Math.cos(roomAz - (S.thc + f[i]));
        out[i] = Math.max(0, fs * (0.15 + 0.03 * c) + 0.004 * fs * this.gauss());
      }
      return out;
    }
    adc(v) {
      const m = this.adcMax;
      if (this.adcEsp) {                                   // ESP32 ADC at 11 dB: dead zone and bend near the top
        let x = v;
        if (x < 0.13) x = 0; else if (x > 2.45) x = 2.45 + 0.65 * (1 - Math.exp(-(x - 2.45) / 0.45));
        return clamp(Math.round(Math.min(x, 3.1) / 3.1 * m + 6 * this.gauss()), 0, m);
      }
      return clamp(Math.round(v / this.adcVref * m + 0.6 * this.gauss()), 0, m);
    }
    adcToV(c) { return this.adcEsp ? c / this.adcMax * 3.1 : c / this.adcMax * this.adcVref; }
    hubSample() {
      const S = this.S;
      if (!S.imuReg) return;
      const sv = this.sunVolts([0, 0, 0, 0]);
      S.sunV = sv;
      const pkt = { ts: S.t, imu: S.imuReg, mag: S.magReg.slice(), sun: sv.map(v => this.adc(v)), temp: S.tempReg, inaV: S.ina.v, inaI: S.ina.i };
      const tx = 48 * 10 / this.roles.serial.baud;
      S.serialUse = tx * this.bHub.hubHz;
      pkt.ta = S.t + tx + 0.4e-3;
      if (S.pktQ.length < 50) S.pktQ.push(pkt);
    }
    encRead() {
      const S = this.S;
      if (this.servo) return;
      const a = ((S.thm - S.thm0) % TAU + TAU) % TAU;
      S.enc = (Math.round(a / TAU * 4096 + 0.5 * this.gauss()) % 4096 + 4096) % 4096;
      const cmd = (E0 + S.micro * HALF / this.P.ms) / NR;
      const err = (S.thm - cmd) / (TAU / 200);
      S.encErr = err;
      const slip = Math.abs(err) > 1.2;
      if (slip && !S.slipNow) S.slipEvents++;
      S.slipNow = slip;
    }

    // ------------------------------------------------------------------ on-board computer
    obcStep() {
      const S = this.S, p = this.P;
      const dt = S.obcLastT ? S.t - S.obcLastT : 1 / this.bObc.obcHz; S.obcLastT = S.t;
      const k = S.pkt; if (!k) return;
      const gz = k.imu.gz / this.gyroSens;
      const rate = -(gz - S.gyroBiasEst) * D2R;
      S.rateHat = rate;
      S.psiGyroU += rate * dt; S.psiHatU += rate * dt;
      let mx = k.mag[0] / MAG_LSB, my = k.mag[1] / MAG_LSB;
      if (S.magCal) { mx = (mx - S.magOff[0]) * S.magScl[0]; my = (my - S.magOff[1]) * S.magScl[1]; }
      S.psiMag = Math.atan2(my, mx);
      S.psiHatU += dt / (p.cfTau + dt) * wrapPi(S.psiMag - S.psiHatU);
      const v0 = this.adcToV(k.sun[0]), v1 = this.adcToV(k.sun[1]), v2 = this.adcToV(k.sun[2]), v3 = this.adcToV(k.sun[3]);
      S.sunValid = Math.max(v0, v1, v2, v3) > 0.35 * this.sunFs;
      S.sunBearing = Math.atan2(v3 - v2, v0 - v1);
      const c = S.cal;
      if (c && c.type === 'gyro') {
        c.sum += gz; c.n++; c.prog = clamp((S.t - c.start) / 2, 0, 1);
        if (S.t >= c.until) { S.gyroBiasEst = c.sum / c.n; S.gyroCal = true; S.msg = 'gyro'; S.msgT = S.t; this.stopHere(); this.setMode('pos'); }
      } else if (c && c.type === 'mag') {
        const rx = k.mag[0] / MAG_LSB, ry = k.mag[1] / MAG_LSB;
        c.mnx = Math.min(c.mnx, rx); c.mxx = Math.max(c.mxx, rx); c.mny = Math.min(c.mny, ry); c.mxy = Math.max(c.mxy, ry);
        c.prog = Math.min(1, Math.abs(S.psiGyroU - c.start) / (TAU + 0.4));
        if (c.prog >= 1 || S.t > c.until) {
          S.magOff = [(c.mxx + c.mnx) / 2, (c.mxy + c.mny) / 2];
          const rx2 = (c.mxx - c.mnx) / 2, ry2 = (c.mxy - c.mny) / 2, avg = (rx2 + ry2) / 2;
          S.magScl = [avg / rx2, avg / ry2]; S.magCal = true; S.msg = 'mag'; S.msgT = S.t;
          this.stopHere(); this.setMode('pos');
        }
      }
      if (S.mode === 'hold' || S.mode === 'sun' || (this.rw && this.closed())) {
        let refU;
        if (this.rw && S.mode !== 'hold') { S.refRamp += (S.mode === 'orbit' ? 360 / p.orbitT : 24) * D2R * dt; refU = S.refRamp; }
        else if (S.mode === 'hold') refU = S.psiHatU + wrapPi(p.headingRef * D2R - S.psiHatU);
        else refU = S.sunValid ? S.psiHatU + S.sunBearing : (isNaN(S.refU) ? S.psiHatU : S.refU);
        S.refU = refU;
        const e = refU - S.psiHatU;
        if (Math.abs(e) < 0.26 && !(this.servo && S.svSat)) S.integ = clamp(S.integ + e * dt, -1, 1);   // integrate only near the target (anti-windup)
        if (this.servo) {
          // the cube angle follows the arm (ψ = ψfree + (sv − svRef)/ratio): turn the arm at the rate that closes the error,
          // and cancel any spin the arm did not cause (a push, the sling, the air)
          const a = 1 - Math.exp(-dt / 0.12);                          // same smoothing on both, so the servo's lag cancels
          S.rateLp += (S.rateHat - S.rateLp) * a; S.cmdRateLp += (S.svCmdRate / this.ratio - S.cmdRateLp) * a;
          const free = S.rateLp - S.cmdRateLp;
          const want = this.kpSV * e + this.kiSV * S.integ - this.kdSV * free;               // wanted cube rate, rad/s
          const wl = 0.9 * this.svW0, prev = S.svCmdObc;
          let cmd = prev + clamp(want * this.ratio, -wl, wl) * dt;
          S.svSat = cmd < 0 || cmd > Math.PI; cmd = clamp(cmd, 0, Math.PI);
          S.svCmdRate = (cmd - prev) / dt; S.svCmdObc = cmd; S.phiCmd = cmd; S.sent++;
          const lat = this.stepInCube === 'obc' ? 2e-4 : 48 * 10 / this.roles.serial.baud + 0.6e-3;
          S.linkQ.push({ ts: S.t, ta: S.t + lat + 0.3e-3 * Math.abs(this.gauss()), sv: cmd });
        } else if (this.rw) {
          // wanted cube acceleration from a PID on attitude; the wheel must spin up the other way to give it
          const ad = this.kpRW * e + this.kiRW * S.integ - this.kdRW * S.rateHat;
          S.wcmd = clamp(S.wcmd - ad * this.ratio * dt, -this.wMax, this.wMax);
          S.phiCmd = S.wcmd; S.sent++;
          const lat = this.stepInCube === 'obc' ? 2e-4 : 48 * 10 / this.roles.serial.baud + 0.6e-3;
          S.linkQ.push({ ts: S.t, ta: S.t + lat + 0.3e-3 * Math.abs(this.gauss()), w: S.wcmd });
        } else {
        const cmd = refU + p.kp * e + p.ki * S.integ - p.kd * S.rateHat;
        S.phiCmd = cmd; S.sent++;
        const L = this.roles.link;
        if (this.r() < L.loss) S.lost++;
        else S.linkQ.push({ ts: S.t, ta: S.t + L.lat + L.jit * Math.abs(this.gauss()) * 0.6, phi: cmd });
        }
      }
    }

    // ------------------------------------------------------------------ slow physics, 10 ms
    slow(h) {
      const S = this.S, p = this.P;
      this.thermal(); this.vsNow = this.vs();
      S.pcu = this.Rt * (S.ia * S.ia + S.ib * S.ib);
      S.Tm += h * (S.pcu - (S.Tm - S.Tamb) / 9) / 100;
      S.supplyP = S.supplyN ? S.supplyAcc / S.supplyN : 0; S.supplyAcc = 0; S.supplyN = 0;
      const ro = this.roles;
      let pw = 0.06;
      if (ro.obc === 'rpi') pw += 2.9 + 0.35;
      if (ro.obc === 'esp32') pw += 0.45;
      if (ro.hub === 'esp32') pw += 0.15;
      if (ro.hub === 'uno') pw += 0.25;
      if (this.rw) pw += Math.max(0, S.supplyP) / 0.9 + 0.1;
      if (this.servo) {                                    // servo on a 6 V UBEC from the 2S pack, ≈90 % efficient
        S.svPavg = S.svPn ? S.svPacc / S.svPn : 0; S.svPacc = 0; S.svPn = 0;
        pw += S.svPavg / 0.9 + 0.02;
      }
      S.pCube = pw;
      const ocv = 6.0 + 2.4 * S.soc + 0.3 * Math.sin(Math.PI * S.soc);
      S.ibatt = pw / (0.9 * Math.max(5.5, S.vbatt));
      S.vbatt = ocv - 0.12 * S.ibatt;
      S.soc = Math.max(0, S.soc - S.ibatt * h / (3.0 * 3600));
      S.tCube += h * (pw - (S.tCube - S.Tamb) / 2.5) / 120;
      S.ina = { v: Math.round((S.vbatt + 0.003 * this.gauss()) / 0.004) * 0.004, i: Math.round((S.ibatt * 1000 + 0.6 * this.gauss()) * 10) / 10 };
      S.dsAcc += h;
      if (S.dsAcc >= 0.75) { S.dsAcc = 0; S.tempReg = Math.round((S.tCube + 3.18 + 0.05 * this.gauss()) * 16) / 16; }
      S.tauAir += -S.tauAir * h + p.air * Math.sqrt(2 * h) * this.gauss();
      S.stepWin += h;
      if (S.stepWin >= 0.1) { S.stepRate = S.stepCnt / S.stepWin; S.stepCnt = 0; S.stepWin = 0; }
    }

    record() {
      const S = this.S, H = this.H, i = H.i, f = H.f, phi = this.phi();
      f.t[i] = S.t; f.thc[i] = S.thc * R2D; f.psi[i] = S.psiHatU * R2D;
      // wheel or servo: the cube angle the momentum balance predicts
      f.phi[i] = this.servo ? (S.sv - S.svRef) / this.ratio * R2D : this.rw ? -this.wheel() / this.ratio * R2D : phi * R2D;
      f.ref[i] = isNaN(S.refU) ? NaN : S.refU * R2D; f.twist[i] = (phi - S.thc) * R2D;
      f.rpm[i] = S.wm * 60 / TAU; f.iamp[i] = Math.hypot(S.ia, S.ib); f.te[i] = S.Te;
      f.lag[i] = wrapPi(S.eApplied - NR * S.thm) * R2D;
      f.gz[i] = S.imuReg ? S.imuReg.gz / this.gyroSens : 0; f.rate[i] = -S.wc * R2D;
      f.magh[i] = wrap360(S.psiMag * R2D); f.trueh[i] = wrap360(S.thc * R2D);
      const sun = S.pkt ? S.pkt.sun : null;
      f.s0[i] = sun ? sun[0] : 0; f.s1[i] = sun ? sun[1] : 0; f.s2[i] = sun ? sun[2] : 0; f.s3[i] = sun ? sun[3] : 0;
      f.enc[i] = S.encErr; f.sps[i] = S.gen.v;
      if (this.servo) {                         // servo: arm speed, current, torque, position error, angle, pulse width
        f.rpm[i] = S.svW * R2D; f.iamp[i] = S.svI; f.te[i] = S.svTau; f.lag[i] = (S.svTarget - S.sv) * R2D;
        f.enc[i] = S.sv * R2D; f.sps[i] = S.svUs;
      }
      H.i = (i + 1) % H.n; if (H.len < H.n) H.len++;
    }

    pullout(rps) {                    // steady-state available torque at a motor speed
      const w = Math.abs(rps) * TAU, we = NR * w, R = this.Rt, L = this.M.L, Km = this.Km, Vs = this.vs();
      const a = R * R + we * we * L * L, b = 2 * R * Km * w, c = Km * Km * w * w - Vs * Vs;
      const disc = b * b - 4 * a * c;
      const Imax = disc < 0 ? 0 : (-b + Math.sqrt(disc)) / (2 * a);
      const I = Math.max(0, Math.min(this.Iset, Imax));
      return Math.max(0, Km * I - this.Bm * w - this.Tc);
    }
  }

  // the line each method wants: the wheel needs a line that hardly twists; the sling method needs a stiff one
  const SLING_FOR = { servo: { wire: 'pe', wd: 0.3 }, rw: { wire: 'pe', wd: 0.3 }, sling: { wire: 'rope', wd: 1.0 } };
  const api = { Sim, SATS, MOTORS, DRIVERS, BOARDS, WIRES, SERVO, ARM, SLING_FOR, rolesFor, DEFAULTS, wrapPi, wrap360, D2R, R2D, TAU, NR, MAG_LSB };
  G.CubeSim = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
