/* i18n.js — Thai / English translations for the CubeSat 2U testbed simulator */
(function () {
  'use strict';

  const STATIC = {
    en: {
      pageTitle: 'CubeSat Sling Testbed Simulator',
      'h.title': 'CubeSat Sling Testbed Simulator',
      'h.lede': 'A CubeSat hangs from a line and turns three ways: a 360° servo on top of the satellite spinning a wheel with weights round its rim (Newton’s third law: the wheel goes one way, the satellite turns the other), a reaction wheel on top of the satellite, or a stepper on the rig twisting the sling. Pick one of two real satellite models, the Universal 2U Cubesat or the ArduSat 1U. Inside are an ESP32, an Arduino Uno and a Raspberry Pi 4 with 7 kinds of sensors, all simulated in physics every 25 µs.',
      'theme.light': 'Light',
      'theme.dark': 'Dark',
      'view.nocam': 'No camera<br>Raspberry Pi is on the top rig',
      'view.play': 'Pause',
      'view.pause': 'Resume',
      'view.ts005': 'Slow ×0.05',
      'view.ts025': 'Slow ×0.25',
      'view.ts1': 'Real-time ×1',
      'view.ts2': 'Fast ×2',
      'view.ts4': 'Fast ×4',
      'view.all': 'Overview',
      'view.cube': 'CubeSat',
      'view.labels': 'Labels',
      'view.xray': 'X-Ray',
      'hud.heading': 'Camera Heading (True)',
      'hud.est': 'OBC Estimate',
      'hud.twist': 'Sling Twist',
      'hud.time': 'Sim Time',
      'tab.ctl': 'Control',
      'tab.mot': 'Motor',
      'tab.wire': 'Sling',
      'tab.sen': 'Sensors',
      'tab.brd': 'Boards',
      'ctl.sat': 'Satellite Model',
      'ctl.method': 'Actuation Method',
      'ctl.actServo': 'Servo Spinning a Weighted Wheel',
      'ctl.actRw': 'Reaction Wheel on CubeSat',
      'ctl.actSling': 'Top-Twisted Sling',
      'ctl.mode': 'Operating Mode',
      'ctl.modeOrbit': 'Orbit Simulation',
      'ctl.modeHold': 'Closed-Loop Hold',
      'ctl.modeOff': 'Disable Motor',
      'ctl.turn1': '+1 Turn',
      'ctl.orbitT': 'Scaled Orbit Period',
      'ctl.headingRef': 'Target Camera Heading',
      'ctl.pid': 'OBC PID Controller',
      'ctl.kp': 'Kp (Proportional)',
      'ctl.ki': 'Ki (Integral)',
      'ctl.kd': 'Kd (Derivative)',
      'ctl.cfTau': 'Gyro + Mag Filter τ',
      'ctl.cal': 'Sensor Calibration',
      'ctl.calGyro': 'Calibrate Gyro (Hold 2 s)',
      'ctl.disturb': 'Disturbances',
      'ctl.pushL': 'Nudge CCW',
      'ctl.pushR': 'Nudge CW',
      'ctl.air': 'AC Draft (Random Torque)',
      'ctl.reset': 'Reset Simulation',
      'ctl.defaults': 'Restore All Defaults',
      'sv.head': 'MG996R 360° Servo and Weighted Wheel',
      'sv.mass': 'Brass Weight Each (Ø16 mm)',
      'sv.n': 'Weights Round the Wheel',
      'sv.rate': 'Wheel Speed in Open Loop',
      'sv.v': 'UBEC Output',
      'sv.live': 'Live Servo Telemetry',
      'sv.ang': 'Wheel Speed (vs CubeSat)',
      'sv.us': 'Pulse Width Received (Drive)',
      'sv.spd': 'Wheel Turns So Far',
      'sv.tq': 'Torque Reaching the Wheel (after Gear Friction)',
      'sv.cur': 'Servo Current (from UBEC)',
      'sv.ratio': 'Wheel Turn : CubeSat Turn',
      'sv.range': 'Fastest CubeSat Spin',
      'sv.board': 'Board Making the Pulses',
      'mot.motor': 'Motor',
      'mot.driver': 'Driver',
      'mot.ms': 'Microstepping',
      'mot.ipk': 'Peak Phase Current',
      'mot.vs': 'Supply Voltage',
      'mot.gear': 'Gear Ratio',
      'mot.gear1': 'Direct Drive 1:1',
      'mot.gear3': 'Planetary 3.71:1',
      'mot.gear5': 'Planetary 5.18:1',
      'mot.amax': 'Acceleration',
      'mot.ihold': 'Hold Current (IHOLD)',
      'mot.live': 'Live Winding Telemetry',
      'mot.pha': 'Phase A',
      'mot.phb': 'Phase B',
      'mot.rpm': 'Motor Speed',
      'mot.lag': 'Electrical Load Angle',
      'mot.te': 'Electromagnetic Torque',
      'mot.bemf': 'Back-EMF',
      'mot.pcu': 'Copper Loss (Heat)',
      'mot.temp': 'Motor Temp',
      'mot.sps': 'Actual Step Rate',
      'mot.max': 'Board Max Step Rate',
      'mot.err': 'AS5600 Position Error',
      'mot.slip': 'Missed Steps (Count)',
      'wire.type': 'Sling Material',
      'wire.wd': 'Diameter',
      'wire.wl': 'Sling Length',
      'wire.zeta': 'Internal Damping ζ',
      'wire.mass': 'CubeSat Mass (with Boards)',
      'wire.k': 'Torsional Stiffness k',
      'wire.j': 'Moment of Inertia J',
      'wire.tn': 'Natural Torsional Period',
      'wire.tw': 'Current Twist Angle',
      'wire.tq': 'Torque Transferred to CubeSat',
      'wire.st': 'Surface Shear Stress',
      'sen.mpuSub': 'Gyro + Accel · I²C 0x68',
      'sen.gz': 'Gyro Z (Up Axis)',
      'sen.gzRaw': 'Raw Value',
      'sen.rate': 'True Angular Rate',
      'sen.acc': 'Accel x, y, z',
      'sen.imuT': 'Die Temp',
      'sen.gyroFs': 'Gyro Full-Scale Range',
      'sen.gyro250': '±250 °/s (131 LSB)',
      'sen.gyro500': '±500 °/s',
      'sen.gyro1000': '±1000 °/s',
      'sen.gyro2000': '±2000 °/s',
      'sen.dlpf': 'Low-Pass Filter (DLPF)',
      'sen.gyroBias': 'Initial Gyro Bias',
      'sen.imuR': 'Offset from Spin Axis',
      'sen.mpuNote': 'Gyro Z points upward, so clockwise rotation reads negative. Off-axis placement adds centripetal (rω²) and tangential (rα) acceleration to X/Y.',
      'sen.magSub': '3-Axis Compass · I²C 0x1E',
      'sen.mag': 'Field x, y, z',
      'sen.magH': 'Compass Heading',
      'sen.magE': 'Heading Error',
      'sen.magHard': 'Hard-Iron Stray Field',
      'sen.magCur': 'Wire Current Field',
      'sen.earthH': 'Horizontal Earth Field',
      'sen.magNotePre': 'Earth field defaults to Thailand (~40 µT horizontal, ~11 µT vertical) and is adjustable. ',
      'sen.magNotePost': ' Gain is 1090 LSB/G (10.9 per µT) at 75 Hz. Newer GY-271 boards often ship with a QMC5883L (0x0D) requiring different registers.',
      'sen.sunTitle': '4-Side Sun Sensors',
      'sen.sunAvg': 'Average Light',
      'sen.sunNote': 'No solar simulator lamp is mounted on this rig, so the photodiodes only see ceiling room lights with minor directional differences.',
      'sen.dsSub': 'Internal CubeSat Temp · 1-Wire',
      'sen.dsT': 'Temperature (0.0625 °C res)',
      'sen.inaSub': '2S Battery Current & Voltage · I²C 0x40',
      'sen.inaV': 'Battery Voltage',
      'sen.inaI': 'Current',
      'sen.inaP': 'Power',
      'sen.inaSoc': 'State of Charge (3000 mAh)',
      'sen.inaRun': 'Est. Runtime',
      'sen.encE': 'Commanded Step Error',
      'brd.links': 'Links & Buses',
      'brd.wiring': 'Wiring Table',
      'brd.copy': 'Copy Code',
      'brd.codeHub': 'Sample Code for Sensor Hub Board',
      'ch.att': 'Attitude & Angles',
      'ch.sen': 'Sensors',
      'ch.w5': '5 s',
      'ch.w10': '10 s',
      'ch.w20': '20 s',
      'ch.sw5': '5 ms',
      'ch.sw20': '20 ms',
      'ch.sw50': '50 ms',
      'ch.sw200': '200 ms',
      'notes.sysTitle': 'How the System Connects',
      'notes.eqTitle': 'Governing Equations',
      'notes.eqNote': 'The driver regulates current up to the supply voltage. At high speed, back-EMF and inductance consume voltage headroom, reducing current, dropping torque, and risking missed steps.',
      'notes.estTitle': 'Model Approximations',
      'notes.est1': 'Motor and driver parameters come from typical datasheet specifications.',
      'notes.est2': 'Max step rate and pulse jitter depend on each board’s actual firmware implementation.',
      'notes.est3': 'Twisted-sling η factor, stray magnetic fields, and board power draw are estimates.',
      'notes.est4': 'Pendulum swing and gearbox backlash are not modeled.',
      'notes.est6': 'MG996R 360° torque, speed and stall current follow its specification; the motor rotor’s inertia seen through the gears (≈1.5 × 10⁻³ kg·m²), gear friction and full drive at 500 µs from 1500 µs are estimates.',
      'notes.est5': 'Steel wheel Ø70 × 8 mm (J ≈ 1.5 × 10⁻⁴ kg·m²) and bearing friction are approximate.',
      'foot.p1': '3D CubeSat Model: <a href="https://www.thingiverse.com/thing:4249498">Universal 2U Cubesat</a> by Juliano85, CC BY-NC-SA (non-commercial), converted from original STL files and assembled by mounting holes. · <a href="https://www.thingiverse.com/thing:27300">ArduSat - The Arduino CubeSat Satellite (full scale model)</a> by MAKERFAM, from the original files by Joel Spark of the ArduSat team, CC BY-SA. Uses the frame, solar panels and rods, with a camera window cut in one panel; the cards inside were redesigned to hold the real boards. This page\'s ardusat.js is released under CC BY-SA 4.0.',
      'foot.p2': 'Board Imagery: Arduino Uno R3 from <a href="https://github.com/arduino/docs-content">Arduino Documentation</a> (CC BY-SA 4.0) · ESP32-DevKitC V4 from <a href="https://github.com/espressif/esp-dev-kits">Espressif Docs</a> (CC BY-SA 4.0) · Raspberry Pi 4, GY-521, A4988, DRV8825, LM2596, Photodiodes, Mini Breadboard, and HC-05 from <a href="https://github.com/fritzing/fritzing-parts">Fritzing parts</a> (CC BY-SA 3.0) · HMC5883L, INA219, and AS5600 from <a href="https://github.com/adafruit/Fritzing-Library">Adafruit Fritzing Library</a> (CC BY-SA 3.0). Cropped, background-removed, and callouts cleaned.',
      'foot.p3': '3D Electronic Parts (headers, sockets, jacks, micro-USB, RJ45, capacitors, crystals, DIP/SOT/TO ICs, inductors, trimpots, terminal blocks, 18650 holder) from <a href="https://github.com/KiCad/kicad-packages3D">KiCad 3D models</a> (CC BY-SA 4.0). textures.js and parts3d.js are released under CC BY-SA 4.0. Simplified geometry for remaining parts · Rendered with three.js.'
    }
  };

  const ARIA = {
    en: {
      themeGroup: 'Color theme',
      langGroup: 'Language',
      canvas: '3D scene of the CubeSat testbed, drag to orbit',
      timeScale: 'Simulation speed',
      console: 'Control console',
      arch: 'Board and sensor wiring diagram',
      charts: 'Telemetry charts',
      win: 'Chart time window',
      scopeWin: 'Scope time window'
    }
  };

  const DICT = {
    th: {
      compass: ['เหนือ', 'ตะวันออกเฉียงเหนือ', 'ตะวันออก', 'ตะวันออกเฉียงใต้', 'ใต้', 'ตะวันตกเฉียงใต้', 'ตะวันตก', 'ตะวันตกเฉียงเหนือ'],
      walls: [['N', 'ทิศเหนือ', 0], ['E', 'ทิศตะวันออก', 90], ['S', 'ทิศใต้', 180], ['W', 'ทิศตะวันตก', 270]],
      sec: 'วิ', min: 'นาที', hr: 'ชม.', mm: 'มม.', m: 'ม.', kg: 'กก.', cm: 'ซม.',
      degPerSec: '°/วิ', degPerSec2: '°/วิ²', rpmUnit: 'รอบ/นาที', spsUnit: 'สเต็ป/วิ',
      fullStep: 'เต็มสเต็ป', fullSteps: 'สเต็ปเต็ม',
      lblGround: 'สถานีภาคพื้น', lblWheel: 'ล้อปฏิกิริยา', lblSling: 'สลิง (ธงฟ้าบอกการบิด)', lblServo: 'ล้อเซอร์โว',
      lblHub: 'อ่านเซนเซอร์', lblBat: 'แบต 2S + INA219', lblSun: 'เซนเซอร์แสง',
      camShort: (hd) => `กล้อง · ${hd}°`,
      camLong: (hd) => `Pi Camera V2 · หันไปทิศ ${hd}°`,
      play: 'เล่นต่อ', pause: 'หยุดชั่วคราว',
      copied: 'คัดลอกแล้ว', copyFail: 'คัดลอกไม่ได้ ลากเลือกข้อความแทน', copy: 'คัดลอกโค้ด',
      drvLimit: 'ไดรเวอร์จำกัด',
      modeNote: {
        pos: 'สั่งมุมหัวแขวนตรง ๆ จากสถานีภาคพื้น ดาวเทียมไม่ได้คุมเอง สลิงจึงแกว่งบิดตามธรรมชาติ',
        orbit: 'มอเตอร์หมุนต่อเนื่อง 1 รอบเท่ากับ 1 รอบวงโคจร ใช้ดูไจโร เข็มทิศ และภาพกล้องเปลี่ยนไปตามวงโคจร',
        hold: 'OBC รวมค่าไจโรกับเข็มทิศเป็นทิศโดยประมาณ คำนวณ PID แล้วส่งมุมใหม่ขึ้นไปให้บอร์ดบนแท่น',
        off: 'ปลดไดรเวอร์ ไม่มีกระแสในขดลวด'
      },
      modeNoteRw: {
        pos: (r) => `สั่งล้อหมุนสวนไป ${r} เท่าของมุมที่ต้องการแบบวงเปิด ไม่ใช้เซนเซอร์ ดาวเทียมจึงคลาดได้จากแรงบิดของสายแขวนและแรงเสียดทานในมอเตอร์`,
        orbit: () => 'OBC คุมให้ดาวเทียมหมุนครบ 1 รอบต่อคาบวงโคจร ล้อหมุนสวนทางด้วยความเร็วเกือบคงที่ ใช้ดูไจโร เข็มทิศ และภาพกล้องเปลี่ยนไปตามวงโคจร',
        hold: () => 'OBC รวมค่าไจโรกับเข็มทิศเป็นทิศโดยประมาณ คำนวณ PID เป็นความเร่งที่ดาวเทียมต้องการ แล้วสั่งความเร็วล้อในดาวเทียมเองโดยตรง',
        off: () => 'ปลดไดรเวอร์ล้อ ไม่มีกระแสในขดลวด'
      },
      modeNoteSv: {
        pos: (r) => `บอร์ดในดาวเทียมหมุนล้อถ่วง ${r} เท่าของมุมที่ต้องการแบบวงเปิด เซอร์โว 360° ไม่มีตัววัดความเร็ว บอร์ดจึงนับมุมล้อจากความเร็วที่สั่งเอา ดาวเทียมจะขาดเป้าไปบ้างตามแรงเสียดทานในเฟือง ล้อหยุดเมื่อไรดาวเทียมก็หยุด`,
        orbit: () => 'OBC คุมให้ดาวเทียมหมุนครบ 1 รอบต่อคาบวงโคจร ล้อถ่วงหมุนสวนทางด้วยความเร็วเกือบคงที่ ใช้ดูไจโร เข็มทิศ และภาพกล้องเปลี่ยนไปตามวงโคจร',
        hold: () => 'OBC รวมค่าไจโรกับเข็มทิศเป็นทิศโดยประมาณ คำนวณ PID เป็นความเร่งที่ดาวเทียมต้องการ แล้วสั่งความเร็วล้อถ่วงในดาวเทียมเองโดยตรง',
        off: () => 'หยุดส่งพัลส์ เซอร์โวปล่อยมอเตอร์ ล้อยังมีโมเมนตัมค้าง เฟืองฝืดจึงถ่ายโมเมนตัมกลับมาที่ตัวดาวเทียม ดาวเทียมกับล้อจะหมุนไปด้วยกันแล้วค่อย ๆ ช้าลง'
      },
      actNoteSv: (r, top) => `เซอร์โว MG996R 360° ตั้งบนหัวดาวเทียม แกนตรงกับแนวสาย หมุนล้ออะลูมิเนียมที่มีตุ้มทองเหลืองเรียงรอบวง ตามกฎข้อที่ 3 ของนิวตัน เซอร์โวดันล้อไปทางไหน ล้อก็ดันตัวเซอร์โวซึ่งยึดกับดาวเทียมกลับทางตรงข้าม ล้อต้องหมุนราว ${r} รอบ ดาวเทียมจึงหมุน 1 รอบ หมุนได้ต่อเนื่องหลายรอบ เร็วสุดราว ${top}°/วิ ใช้ไฟ 6 V จาก UBEC ที่ต่อจากแบต 2S`,
      actNoteRw: (r) => `NEMA17 ตั้งอยู่บนหัวดาวเทียม หมุนล้อเหล็ก Ø70 มม. ตามหลักอนุรักษ์โมเมนตัมเชิงมุม ล้อหมุนทางหนึ่ง ดาวเทียมหมุนสวนอีกทาง ล้อต้องหมุนราว ${r} รอบ ดาวเทียมจึงหมุน 1 รอบ สายด้านบนแขวนกับลูกหมุนกันบิด มีไว้รับน้ำหนักอย่างเดียว ไดรเวอร์และมอเตอร์ใช้ไฟจากแบต 2S ในดาวเทียม`,
      actNoteSling: 'แบบเดิม: NEMA17 อยู่บนคานด้านบน บิดหัวสลิง สลิงบิดแล้วส่งแรงบิดลงไปหมุนดาวเทียม ไดรเวอร์ใช้ไฟ 24 V จากแหล่งจ่ายบนพื้น',
      modePosRw: 'หมุนล้อแบบวงเปิด', modePosSling: 'ตั้งมุมหัวแขวน', modePosSv: 'หมุนล้อแบบวงเปิด',
      lblTargetRw: 'มุมดาวเทียมที่ต้องการ', lblTargetSling: 'มุมหัวแขวนเป้าหมาย', lblTargetSv: 'มุมดาวเทียมที่ต้องการ',
      offNoteSv: 'หยุดส่งพัลส์ PWM เซอร์โวหยุดขับมอเตอร์ ล้อที่ยังหมุนอยู่จะช้าลงเพราะแรงเสียดทานในเฟือง ซึ่งส่งโมเมนตัมของล้อกลับมาที่ตัวดาวเทียม ดาวเทียมจึงหมุนตามทิศของล้อแล้วค่อย ๆ หยุด',
      kPhiSv: 'ดาวเทียมหมุน', kRpmSv: 'ล้อเซอร์โว', kAmpSv: 'กระแสเซอร์โว', kSlipSv: 'พัลส์ล่าสุด', viewHeadSv: 'ล้อเซอร์โว',
      turns: 'รอบ',
      svNote: (r, top, ja) => `ล้ออะลูมิเนียมหนา 3 มม. ตุ้มทองเหลืองเรียงรอบวงห่างแกนเท่ากัน จุดศูนย์ถ่วงจึงอยู่บนแกน ดาวเทียมไม่เอียงตอนล้อหมุน J ล้อ ${ja} × 10⁻⁴ kg·m² ตุ้มหนักขึ้นหรือมากลูกขึ้น ล้อหมุนน้อยลงต่อรอบของดาวเทียม (ตอนนี้ ${r} เท่า ดาวเทียมหมุนได้เร็วสุดราว ${top}°/วิ) เซอร์โวกินกระแสสูงสุดราว 2.5 A จึงต้องใช้ UBEC แยกจาก LM2596 ของบอร์ด ต่อกราวด์ร่วมกัน และคร่อมตัวเก็บประจุ 470 µF ที่ขั้วเซอร์โว`,
      svCurve: 'แรงบิดเซอร์โวเทียบความเร็วล้อ',
      svCurveNote: 'เส้นคือแรงบิดสูงสุดที่เพลาเซอร์โวทำได้ที่แต่ละความเร็ว จากแรงบิดหยุดนิ่งและความเร็วตัวเปล่าในดาต้าชีต จุดคือสภาวะตอนนี้',
      svTorqueX: 'ความเร็วล้อ rpm',
      orbitNoteRw: (rpm) => `วงโคจรแบบ ISS ใช้เวลาราว 92 นาทีต่อรอบ ในแท่นนี้ย่อเวลาให้ดาวเทียมหมุนครบรอบตามคาบที่ตั้ง เหมือนหน้ากล้องที่หันลงโลกตลอดวงโคจร ล้อต้องหมุนสวนราว ${rpm} รอบ/นาที`,
      orbitNoteSling: 'วงโคจรแบบ ISS ใช้เวลาราว 92 นาทีต่อรอบ ในแท่นนี้ย่อเวลาให้หัวแขวนหมุนครบรอบตามคาบที่ตั้ง ดาวเทียมจึงหมุนตามช้า ๆ เหมือนหน้ากล้องที่หันลงโลกตลอดวงโคจร',
      offNoteRw: 'ไดรเวอร์ปิด (EN = HIGH) ไม่มีกระแสในขดลวด ล้อยังมีโมเมนตัมค้างอยู่ แรงเสียดทานในลูกปืนกับแรงบิดค้าง (detent) จะค่อย ๆ ถ่ายโมเมนตัมกลับไปที่ตัวดาวเทียม ดาวเทียมจึงหมุนไปทางเดียวกับล้อจนหมุนไปด้วยกัน แล้วสายแขวนค่อย ๆ ดึงกลับ',
      offNoteSling: 'ไดรเวอร์ปิด (EN = HIGH) ไม่มีกระแสในขดลวด ถ้าสลิงบิดค้างอยู่ แรงบิดสลิงต้องชนะแรงบิดค้าง (detent) ของมอเตอร์ก่อน แกนถึงจะคลายตัว พอเปิดไดรเวอร์อีกครั้ง โรเตอร์จะดีดเข้าตำแหน่งเฟสที่ใกล้ที่สุด',
      kPhiRw: 'ดาวเทียมหมุน', kPhiSling: 'หัวแขวน φ', kRpmRw: 'ล้อ', kRpmSling: 'มอเตอร์',
      viewHeadRw: 'ล้อปฏิกิริยา', viewHeadSling: 'หัวแขวน',
      lblVmaxRw: 'ความเร็วล้อสูงสุด (โหมดวงเปิด)', lblVmaxSling: 'ความเร็วสูงสุดที่หัวแขวน',
      rwMotNote: (rpm) => `มอเตอร์ล้อขับตรงไม่มีเกียร์ ใช้ไฟจากแบต 2S (7.4–8.4 V) ผ่าน INA219 แรงดันต่ำกว่า 24 V แรงบิดที่รอบสูงจึงตกเร็วกว่า ในโหมดป้อนกลับ OBC จำกัดความเร็วล้อไว้ที่ ${rpm} รอบ/นาที`,
      slingNoteRw: 'วิธีล้อปฏิกิริยาต้องการสายที่บิดน้อยที่สุด เพราะแรงบิดจากสายดึงดาวเทียมกลับตลอดเวลา ล้อต้องเร่งสู้ไปเรื่อย ๆ จนถึงความเร็วสูงสุด สาย PE ถัก 0.3 มม. แขวนกับลูกหมุนกันบิดใต้คานจึงเหมาะ วัด k ของจริงได้โดยจับเวลาแกว่งบิด 10 รอบ หาคาบ T แล้วคิด k = 4π²J / T²',
      slingNoteSv: 'วิธีเซอร์โวต้องการสายที่บิดน้อยที่สุด เพราะแรงบิดจากสายดึงดาวเทียมกลับตลอดเวลา ล้อต้องเร่งสู้ไปเรื่อย ๆ จนถึงความเร็วสูงสุดของเซอร์โว สาย PE ถัก 0.3 มม. แขวนกับลูกหมุนกันบิดใต้คานจึงเหมาะ วัด k ของจริงได้โดยจับเวลาแกว่งบิด 10 รอบ หาคาบ T แล้วคิด k = 4π²J / T²',
      slingNoteSling: 'สลิงตีเกลียวบิดง่ายกว่าลวดตันมาก ค่า η = 0.12 ในที่นี้เป็นค่าประมาณ วัดของจริงได้โดยจับเวลาแกว่งบิด 10 รอบ หาคาบ T แล้วคิด k = 4π²J / T²',
      hmcWhereRw: 'ติดบนขาพลาสติกใต้ดาวเทียม ห่างแม่เหล็กของมอเตอร์ล้อราว 25 ซม.',
      hmcWhereSling: 'ติดบนแขนอะลูมิเนียมด้านบน ห่างมอเตอร์และสายแบต',
      hmcWhereSv: 'ติดบนขาพลาสติกใต้ดาวเทียม ห่างแม่เหล็กในมอเตอร์ของเซอร์โวราว 25 ซม. ตุ้มเป็นทองเหลืองซึ่งไม่ดูดแม่เหล็ก สนามรอบตัวจึงไม่เปลี่ยนตามมุมแขน',
      hmcWhereSvArdu: 'ติดบนขาพลาสติกใต้ดาวเทียม ห่างแม่เหล็กในมอเตอร์ของเซอร์โวราว 16 ซม. ตุ้มเป็นทองเหลืองซึ่งไม่ดูดแม่เหล็ก',
      encSubRw: 'ใต้มอเตอร์ล้อ · I²C 0x36', encSubSling: 'เอนโค้เดอร์แม่เหล็กหลังมอเตอร์ · I²C 0x36',
      encWhatRw: 'มุมล้อเทียบตัวดาวเทียม (12 บิต)', encWhatSling: 'มุมแกนมอเตอร์ (12 บิต)',
      topHeadRw: 'บอร์ดสถานีภาคพื้นบนแท่น', topHeadSling: 'บอร์ดที่คุมมอเตอร์บนแท่น',
      topNoteRw: (b, isObc) => `อีกสองบอร์ดอยู่ในดาวเทียม ${b} ${isObc ? '(OBC)' : '(บอร์ดอ่านเซนเซอร์)'} เป็นตัวสร้างพัลส์ให้ไดรเวอร์ล้อ`,
      topNoteSling: 'อีกสองบอร์ดจะย้ายไปอยู่ในดาวเทียมและสลับหน้าที่กันเอง',
      topNoteSv: (b, isObc) => `อีกสองบอร์ดอยู่ในดาวเทียม ${b} ${isObc ? '(OBC)' : '(บอร์ดอ่านเซนเซอร์)'} เป็นตัวส่งพัลส์ PWM 50 Hz ให้เซอร์โว 360°`,
      wtNoteRw: 'ตรงกับสายในภาพ 3 มิติ สายไปไดรเวอร์ล้อรวมเป็นกลุ่มขึ้นทางด้านซ้ายของโครง ผ่านช่องในแผ่นฐานไปบัดกรีใต้แผ่นวงจรไดรเวอร์ สาย AS5600 ลงทางรูกลางใต้มอเตอร์ สาย HMC5883L ออกทางช่องข้างของแผ่นล่าง',
      wtNoteSling: 'ตรงกับสายในภาพ 3 มิติ บนแท่นใช้สายจัมเปอร์หัว Dupont ผ่านเบรดบอร์ดเล็ก ในดาวเทียมใช้สายบัดกรีและหัว Dupont รวมกลุ่มด้วยท่อหด',
      wtNoteSv: 'ตรงกับสายในภาพ 3 มิติ ไฟเซอร์โวแยกเส้นจากแบต 2S (หลังสวิตช์และ INA219) ขึ้นทางด้านซ้ายของโครงไปที่ UBEC บนแผ่นวงจร สายสัญญาณเส้นเดียวจากบอร์ดตามไปด้วยกัน กราวด์ใช้ร่วมกันผ่านขั้วลบแบต สายเซอร์โว 3 เส้น (น้ำตาล แดง ส้ม) พับเก็บบนแผ่นฐานแล้วเสียบหัวเซอร์โว สาย HMC5883L ออกทางช่องข้างของแผ่นล่าง',
      wtNoteSvArdu: 'ตรงกับสายในภาพ 3 มิติ ใน ArduSat สายข้ามการ์ดลอดช่องว่างใต้และเหนือการ์ด ไฟเซอร์โวกับสายสัญญาณขึ้นทางกรอบบนที่เปิดโล่ง ผ่านช่องในแผ่นฐานไปที่ UBEC บนแผ่นวงจร สายเซอร์โว 3 เส้นพับเก็บบนแผ่นฐาน สาย HMC5883L ลอดกรอบล่างไปที่ขาตั้ง',
      satNote2u: (m) => `Universal 2U Cubesat สูงราว 20 ซม. บอร์ดวางบนแผ่นรองสองชั้นตามแนวตั้ง แบต 2S อยู่ชั้นล่าง กล้องมองออกด้านข้าง ต่อบอร์ดกันด้วยสาย USB หรือ UART มวลรวมเริ่มที่ ${m} กก.`,
      satNoteArdu: (hub, obc, m) => `ArduSat 1U ขนาดราว 10 × 10 × 10 ซม. แผงโซลาร์สี่ด้าน ข้างในเป็นการ์ดพิมพ์ 3 มิติสามแผ่นเรียงกัน: การ์ดไฟ (แบต 2S สวิตช์ INA219 LM2596) การ์ดบอร์ดอ่านเซนเซอร์ และการ์ด OBC กล้องมองออกทางช่องในแผงโซลาร์ ใช้บอร์ดชุดเดิมจัดวางใหม่ ระหว่างการ์ดแคบจนเสียบสาย USB ไม่ได้ ${hub} จึงคุยกับ ${obc} ทาง UART มวลรวมเริ่มที่ ${m} กก.`,
      hmcWhereRwArdu: 'ติดบนขาพลาสติกใต้ดาวเทียม ห่างแม่เหล็กของมอเตอร์ล้อราว 16 ซม. ใกล้กว่าบน 2U สนามรบกวนจึงแรงกว่า',
      wtNoteRwArdu: 'ตรงกับสายในภาพ 3 มิติ ใน ArduSat สายข้ามการ์ดลอดช่องว่างใต้และเหนือการ์ด สายไปไดรเวอร์ล้อขึ้นทางกรอบบนที่เปิดโล่ง ผ่านช่องในแผ่นฐานล้อไปบัดกรีใต้แผ่นวงจรไดรเวอร์ สาย AS5600 ลงทางรูกลางใต้มอเตอร์ สาย HMC5883L ลอดกรอบล่างไปที่ขาตั้ง ขาโฟโตไดโอดเดินตามผิวนอกแผงโซลาร์แล้วลอดใต้กรอบล่างเข้าไป',
      wtNoteSlingArdu: 'ตรงกับสายในภาพ 3 มิติ บนแท่นใช้สายจัมเปอร์หัว Dupont ผ่านเบรดบอร์ดเล็ก ใน ArduSat สายข้ามการ์ดลอดช่องว่างใต้และเหนือการ์ด สาย HMC5883L ขึ้นทางกรอบบนไปที่แขนอะลูมิเนียม ขาโฟโตไดโอดเดินตามผิวนอกแผงโซลาร์แล้วลอดใต้กรอบล่างเข้าไป',
      codeTopHeadRw: 'โค้ดตัวอย่างสำหรับสถานีภาคพื้นบนแท่น', codeTopHeadSling: 'โค้ดตัวอย่างสำหรับบอร์ดบนแท่น',
      sys1Rw: 'บอร์ดในดาวเทียมส่งพัลส์ STEP/DIR ให้ไดรเวอร์บนหัวดาวเทียม ไดรเวอร์คุมกระแสสองเฟส มอเตอร์เร่งล้อเหล็ก แรงบิดเดียวกันดันตัวมอเตอร์ซึ่งยึดกับดาวเทียมไปทางตรงข้าม ดาวเทียมจึงหมุนสวนกับล้อ สายด้านบนแค่รับน้ำหนัก',
      sys1Sv: 'บอร์ดในดาวเทียมส่งพัลส์ให้เซอร์โว 360° ทุก 20 ms ความกว้าง 1500 µs คือหยุด ยิ่งห่างจาก 1500 µs วงจรในเซอร์โวยิ่งจ่ายไฟให้มอเตอร์มาก ล้อถ่วงจึงหมุนเร็วขึ้น โดยไม่มีตัววัดความเร็ว เซอร์โวดันล้อไปทางหนึ่ง ล้อดันตัวเซอร์โวซึ่งยึดกับดาวเทียมกลับอีกทาง (กฎข้อที่ 3 ของนิวตัน) โมเมนตัมเชิงมุมรวมจึงคงเดิม ล้อหมุนเร็วเท่าไร ดาวเทียมก็หมุนสวนตามอัตราส่วนความเฉื่อย',
      sys1Sling: 'บอร์ดบนแท่นส่งพัลส์ STEP/DIR ให้ไดรเวอร์ ไดรเวอร์คุมกระแสสองเฟสตามมุมไมโครสเต็ป สนามแม่เหล็กดึงโรเตอร์ตาม แกนหมุนหัวสลิง สลิงบิดแล้วส่งแรงบิดลงไปที่ดาวเทียม',
      sys2Rw: 'บอร์ดอ่านเซนเซอร์ส่งแพ็กเก็ตทางซีเรียลให้ OBC แล้ว OBC รวมค่าไจโรกับเข็มทิศ คำนวณ PID แล้วสั่งความเร็วล้อภายในดาวเทียมเลย ลิงก์ไร้สายใช้แค่รับคำสั่งจากสถานีภาคพื้นและส่งข้อมูลกลับ',
      sys2Sv: 'บอร์ดอ่านเซนเซอร์ส่งแพ็กเก็ตทางซีเรียลให้ OBC แล้ว OBC รวมค่าไจโรกับเข็มทิศ คำนวณ PID เป็นความเร่งที่ดาวเทียมต้องการ แล้วเร่งล้อสวนทางและแปลงความเร็วล้อเป็นความกว้างพัลส์ภายในดาวเทียมเลย ลิงก์ไร้สายใช้แค่รับคำสั่งจากสถานีภาคพื้นและส่งข้อมูลกลับ',
      sys2Sling: 'ในดาวเทียม บอร์ดอ่านเซนเซอร์ส่งแพ็กเก็ตทางซีเรียลให้ OBC แล้ว OBC รวมค่าไจโรกับเข็มทิศ คำนวณ PID และส่งมุมใหม่กลับขึ้นไปทางลิงก์ไร้สาย',
      kdHintRw: (r) => `กับล้อปฏิกิริยา OBC ใช้ Kp × 2, Ki × 0.6 และ Kd × 1.2 คิดเป็นความเร่งที่ดาวเทียมต้องการ แล้วเร่งล้อสวนทางมากกว่านั้น ${r} เท่า`,
      kdHintSling: (kd2) => `กับสลิงตอนนี้ Kd ราว ${kd2} วิ ให้การหน่วงใกล้ ζ = 0.7`,
      kdHintSv: (r, rpm) => `กับล้อเซอร์โว OBC ใช้ Kp × 2, Ki × 0.6 และ Kd × 1.2 เหมือนล้อปฏิกิริยา คิดเป็นความเร่งที่ดาวเทียมต้องการ แล้วเร่งล้อสวนทางมากกว่านั้น ${r} เท่า ล้อหมุนได้ไม่เกินราว ${rpm} รอบ/นาที`,
      alerts: {
        slip: 'สเต็ปหลุด: โรเตอร์ตามสนามไม่ทัน',
        starved: (b, max) => `${b} สร้างพัลส์ได้ไม่เกิน ${max} สเต็ป/วิ`,
        sat: (rpm) => `ล้ออิ่มตัว: หมุนถึง ${rpm} รอบ/นาทีแล้ว ดาวเทียมจึงหมุนสู้แรงบิดจากสายไม่ได้อีก`,
        svSat: (rpm) => `ล้อเซอร์โวอิ่มตัว: หมุนเร็วสุดราว ${rpm} รอบ/นาทีแล้ว ดาวเทียมจึงหมุนสู้ต่อไม่ได้อีก`,
        calGyro: (p) => `กำลังสอบเทียบไจโร ${p}%`,
        calMag: (p) => `กำลังสอบเทียบเข็มทิศ ${p}%`,
        doneGyro: 'สอบเทียบไจโรเสร็จ',
        doneMag: 'สอบเทียบเข็มทิศเสร็จ',
        hot: 'มอเตอร์ร้อนเกิน 80 °C',
        stress: 'ลวดรับแรงเฉือนเกินค่าที่ควรใช้'
      },
      calState: (gCal, gB, mCal, err) =>
        (gCal ? `ไจโร: สอบเทียบแล้ว (ไบแอส ${gB} °/วิ)` : 'ไจโร: ยังไม่สอบเทียบ') + ' · ' +
        (mCal ? 'เข็มทิศ: สอบเทียบแล้ว' : 'เข็มทิศ: ยังไม่สอบเทียบ') +
        (err !== null ? ` ทิศที่ OBC ประมาณจะคลาดจากจริงราว ${err}°` : ''),
      rpmWheel: ' rpm (ล้อเทียบตัวดาวเทียม)',
      rpmHead: (v) => ` rpm (หัวแขวน ${v})`,
      holdCut: ' (ลดกระแสตอนหยุด)',
      stressPct: (pct) => `${pct}% ของค่าที่ควรใช้`,
      rateUp: ' °/วิ (แกนขึ้น)',
      calAfter: ' (หลังสอบเทียบ)', calBefore: ' (ยังไม่สอบเทียบ)',
      sunNames: ['หน้า (กล้อง)', 'หลัง', 'ซ้าย', 'ขวา'],
      sunRoom: ' V จากไฟห้อง',
      adcEsp: 'ADC 12 บิตของ ESP32 (0–3.1 V ไม่เป็นเชิงเส้นช่วงปลาย)',
      adcUno: 'ADC 10 บิตของ Arduino (0–5 V)',
      camOn: 'มุมมองกว้าง 62.2° × 48.8° ภาพจากกล้องแสดงที่มุมล่างขวาของฉาก',
      camOff: 'ตอนนี้ Raspberry Pi อยู่บนแท่น ในดาวเทียมจึงไม่มีกล้อง',
      torqueX: 'รอบ/วิ ของมอเตอร์', torqueNow: 'ตอนนี้',
      hudAmp: 'กระแสเฟส', hudSlip: 'สเต็ปหลุด', chMot: 'มอเตอร์', chScope: 'สโคปขดลวด', calMag: 'สอบเทียบเข็มทิศ (หมุน 1 รอบ)',
      curveHead: 'แรงบิดดึงออกเทียบความเร็ว', curveNote: 'เส้นคือแรงบิดสูงสุดที่มอเตอร์ทำได้ที่ความเร็วนั้นด้วยแรงดันและกระแสที่ตั้งไว้ จุดคือสภาวะตอนนี้',
      chMotSv: 'เซอร์โว', chScopeSv: 'สโคป PWM', chartSvUs: 'พัลส์ µs',
      scopeSvCur: 'กระแสเซอร์โว (A)', scopePwm: (us) => `พัลส์กว้าง ${us} µs ทุก 20 ms`,
      fallback3d: 'โหลดตัวแสดงผล 3 มิติไม่ได้ ส่วนจำลองและกราฟยังทำงานตามปกติ',
      chartAttTitle: 'องศา (นับต่อเนื่องเกิน 360°)',
      chartLagTitle: 'มุมโหลด °e',
      chartHeadTitle: 'ทิศ °',
      scopeCurTitle: 'กระแสเฟส (A)',
      scopePulses: (n) => `${n} พัลส์ในช่วงนี้`,
      leg: {
        att: [['ทิศจริง', '--ink'], ['ทิศที่ OBC ประมาณ', '--cobalt'], ['เป้าหมาย', '--mute', true], ['มุมหัวแขวน φ', '--red']],
        attRw: (r) => ['มุมที่โมเมนตัมล้อบอก (−มุมล้อ ÷ ' + r + ')', '--red'],
        mot: [['ความเร็วมอเตอร์ (rpm)', '--cobalt'], ['กระแสรวม |I| (A)', '--red'], ['มุมโหลดไฟฟ้า (°)', '--ink']],
        motRw: 'ความเร็วล้อ (rpm)',
        attSv: (r) => ['มุมที่ล้อบอก (มุมล้อ ÷ ' + r + ')', '--red'],
        motSv: [['ความเร็วล้อ (rpm)', '--cobalt'], ['กระแสเซอร์โว (A)', '--red'], ['ความกว้างพัลส์ (µs)', '--ink']],
        scopeSv: [['กระแสเซอร์โว', '--cobalt'], ['สัญญาณ PWM ที่ขาเซอร์โว', '--ink']],
        scope: [['กระแสเฟส A', '--cobalt'], ['กระแสเฟส B', '--red'], ['พัลส์ STEP / DIR', '--ink']],
        sen: [['ไจโร Z จากเซนเซอร์', '--cobalt'], ['อัตราหมุนจริง', '--ink'], ['ทิศจากเข็มทิศ', '--red'], ['แสง หน้า/หลัง/ซ้าย/ขวา', '--cobalt']]
      },
      arch: {
        onRig: 'บนแท่น', onHead: 'บนหัวดาวเทียม', inCube: 'ในดาวเทียม',
        gs: 'สถานีภาคพื้น', wDrv: 'ไดรเวอร์ล้อ', motorWheel: 'NEMA17 + ล้อ', encWheel: 'AS5600 (มุมล้อ)',
        hub: 'อ่านเซนเซอร์', ctrlMotor: 'คุมมอเตอร์', drv: 'ไดรเวอร์', serial: 'ซีเรียล', sun4: 'แสง ×4',
        rwLink: 'คำสั่งและข้อมูลกลับ', slingLink: (ms, lost) => `หน่วง ${ms} ms · หาย ${lost}`,
        ubec: 'UBEC 6 V', svArm: 'MG996R 360° + ล้อ', pwm: 'PWM 50 Hz'
      }
    },
    en: {
      compass: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'],
      walls: [['N', 'North', 0], ['E', 'East', 90], ['S', 'South', 180], ['W', 'West', 270]],
      sec: 's', min: 'min', hr: 'hr', mm: 'mm', m: 'm', kg: 'kg', cm: 'cm',
      degPerSec: '°/s', degPerSec2: '°/s²', rpmUnit: 'rpm', spsUnit: 'steps/s',
      fullStep: 'Full step', fullSteps: 'full steps',
      lblGround: 'Ground Station', lblWheel: 'Reaction Wheel', lblSling: 'Sling (Blue Twist Flags)', lblServo: 'Servo Wheel',
      lblHub: 'Sensor Hub', lblBat: '2S Batt + INA219', lblSun: 'Sun Sensor',
      camShort: (hd) => `Cam · ${hd}°`,
      camLong: (hd) => `Pi Camera V2 · Heading ${hd}°`,
      play: 'Resume', pause: 'Pause',
      copied: 'Copied', copyFail: 'Copy failed — select text manually', copy: 'Copy Code',
      drvLimit: 'driver limit',
      modeNote: {
        pos: 'Command top mount angle directly from ground. The CubeSat has no active control, so the sling oscillates naturally.',
        orbit: 'Motor rotates continuously at 1 turn per orbit period to observe gyro, compass, and Pi camera changes.',
        hold: 'OBC fuses gyro and compass into an attitude estimate, runs PID, and sends target angles up to the rig board.',
        off: 'Driver disabled; zero winding current.'
      },
      modeNoteRw: {
        pos: (r) => `Open-loop slew: commands wheel to spin −${r}× the target angle without sensor feedback. Drift occurs from tether torque and motor friction.`,
        orbit: () => 'OBC keeps the CubeSat rotating 1 turn per scaled orbit while the wheel counter-spins at nearly constant speed.',
        hold: () => 'OBC fuses gyro and compass, computes PID angular acceleration, and commands the reaction wheel speed directly inside the CubeSat.',
        off: () => 'Wheel driver disabled; zero winding current.'
      },
      modeNoteSv: {
        pos: (r) => `Open loop: a board inside the CubeSat turns the weighted wheel ${r}× the target angle. A 360° servo has no speed sensor, so the board counts the wheel angle from the speed it asked for; gear friction leaves the CubeSat a little short. When the wheel stops, the CubeSat stops too.`,
        orbit: () => 'OBC keeps the CubeSat turning one turn per scaled orbit while the weighted wheel counter-spins at nearly constant speed, to watch the gyro, compass and camera change round the orbit.',
        hold: () => 'OBC fuses gyro and compass into a heading estimate, computes the PID angular acceleration, and commands the weighted wheel’s speed directly inside the CubeSat.',
        off: () => 'Pulses stopped: the servo lets go of its motor. A wheel still turning slows on its gear friction, which hands its momentum back to the CubeSat, so the CubeSat turns the wheel’s way and slowly stops.'
      },
      actNoteSv: (r, top) => `An MG996R 360° servo stands on top of the CubeSat, its shaft on the line’s axis, spinning an aluminium wheel with brass weights round its rim. Newton’s third law: whichever way the servo pushes the wheel, the wheel pushes the servo, and so the CubeSat, the other way. The wheel turns about ${r}× for one CubeSat turn; it can keep going for many turns, up to about ${top} °/s. Powered at 6 V by a UBEC off the 2S pack.`,
      actNoteRw: (r) => `NEMA17 on top of the CubeSat spins a Ø70 mm steel wheel by conservation of angular momentum. The wheel turns ~${r}× for 1 full CubeSat turn. A top swivel carries weight only; the driver runs off the internal 2S battery.`,
      actNoteSling: 'Sling method: NEMA17 sits on the top frame and twists the suspension sling, transferring torque down to the CubeSat. Powered by a 24 V bench supply.',
      modePosRw: 'Open-Loop Wheel', modePosSling: 'Set Mount Angle', modePosSv: 'Open-Loop Wheel',
      lblTargetRw: 'Target CubeSat Angle', lblTargetSling: 'Target Mount Angle', lblTargetSv: 'Target CubeSat Angle',
      offNoteSv: 'PWM pulses stopped: the servo stops driving its motor. A wheel still spinning slows on its gear friction, handing its momentum back to the CubeSat, which turns the wheel’s way and slowly stops.',
      kPhiSv: 'CubeSat Rate', kRpmSv: 'Servo Wheel', kAmpSv: 'Servo Current', kSlipSv: 'Last Pulse', viewHeadSv: 'Servo Wheel',
      turns: 'turns',
      svNote: (r, top, ja) => `A 3 mm aluminium wheel with the brass weights spaced evenly round it, so the centre of mass stays on the axis and the CubeSat does not tilt as it spins. Wheel J ${ja} × 10⁻⁴ kg·m². Heavier or more weights mean fewer wheel turns per CubeSat turn (now ${r}×, fastest CubeSat spin about ${top} °/s). The servo pulls up to ~2.5 A, so it runs from its own UBEC, not the boards’ LM2596, with grounds tied and 470 µF across the servo pins.`,
      svCurve: 'Servo Torque vs Wheel Speed',
      svCurveNote: 'The line is the most torque the servo can give at each speed, from the datasheet stall torque and no-load speed; the dot is the live state.',
      svTorqueX: 'Wheel Speed rpm',
      orbitNoteRw: (rpm) => `An ISS orbit takes ~92 min; here time is scaled so the CubeSat completes one turn per period, keeping the camera nadir-facing. Wheel spins at ~${rpm} rpm.`,
      orbitNoteSling: 'An ISS orbit takes ~92 min; here time is scaled so the top mount completes one turn per period and the CubeSat follows slowly.',
      offNoteRw: 'Driver disabled (EN = HIGH). The wheel still carries momentum; bearing friction and detent torque gradually transfer momentum back to the CubeSat until they co-rotate, then the tether unwinds it.',
      offNoteSling: 'Driver disabled (EN = HIGH). Any sling twist must overcome motor detent torque before unwinding. Re-enabling snaps the rotor to the nearest phase position.',
      kPhiRw: 'CubeSat Rate', kPhiSling: 'Mount φ', kRpmRw: 'Wheel', kRpmSling: 'Motor',
      viewHeadRw: 'Reaction Wheel', viewHeadSling: 'Top Mount',
      lblVmaxRw: 'Max Wheel Speed (Open-Loop)', lblVmaxSling: 'Max Mount Speed',
      rwMotNote: (rpm) => `Direct-drive wheel motor powered from the 2S battery (7.4–8.4 V) via INA219. Lower voltage than 24 V drops high-speed torque sooner. In Closed-Loop Hold, OBC caps wheel speed at ${rpm} rpm.`,
      slingNoteRw: 'Reaction wheels need minimal tether twist, since sling torque pulls the CubeSat back and forces continuous wheel spin-up. A 0.3 mm braided PE line on a swivel works best. Measure actual k via 10 torsional oscillations: k = 4π²J / T².',
      slingNoteSv: 'The servo wheel needs the least twisty line: a line that keeps pulling the CubeSat back makes the wheel speed up and up until it reaches the servo’s top speed. A 0.3 mm braided PE line on a swivel under the beam suits it. Measure the real k by timing 10 torsional swings: k = 4π²J / T².',
      slingNoteSling: 'Stranded wire rope twists much more easily than solid wire (η ≈ 0.12 here). Measure actual k by timing 10 torsional oscillations: k = 4π²J / T².',
      hmcWhereRw: 'Mounted on a plastic bracket below the CubeSat, ~25 cm from the wheel motor magnet.',
      hmcWhereSling: 'Mounted on the upper aluminum arm away from motors and battery leads.',
      hmcWhereSv: 'Mounted on a plastic bracket below the CubeSat, ~25 cm from the magnet in the servo’s motor. The weights are brass, which is not magnetic, so the field around it does not change with the arm angle.',
      hmcWhereSvArdu: 'Mounted on a plastic bracket below the CubeSat, ~16 cm from the magnet in the servo’s motor. The weights are brass, which is not magnetic.',
      encSubRw: 'Under Wheel Motor · I²C 0x36', encSubSling: 'Rear Motor Magnetic Encoder · I²C 0x36',
      encWhatRw: 'Wheel-to-CubeSat Angle (12-bit)', encWhatSling: 'Motor Shaft Angle (12-bit)',
      topHeadRw: 'Ground Station Board on Rig', topHeadSling: 'Motor Controller Board on Rig',
      topNoteRw: (b, isObc) => `The other two boards ride inside the CubeSat; ${b} ${isObc ? '(OBC)' : '(Sensor Hub)'} generates STEP pulses for the wheel driver.`,
      topNoteSling: 'The other two boards ride inside the CubeSat and swap OBC / Sensor Hub roles automatically.',
      topNoteSv: (b, isObc) => `The other two boards ride inside the CubeSat; ${b} ${isObc ? '(OBC)' : '(Sensor Hub)'} sends the 360° servo its 50 Hz PWM pulses.`,
      wtNoteRw: 'Matches the 3D wiring: wheel driver leads bundle up the left frame through the top-plate slot. AS5600 leads drop through the center hole; HMC5883L exits the bottom slot.',
      wtNoteSling: 'Matches the 3D wiring: Dupont jumpers via mini breadboard on the rig, soldered and heat-shrunk bundles inside the CubeSat.',
      wtNoteSv: 'Matches the 3D wiring: the servo’s power is a separate pair from the 2S pack (after the switch and INA219) up the left of the frame to the UBEC on the carrier board, with the single signal wire from the board alongside. Ground is shared through the pack’s negative. The servo’s 3-wire lead (brown, red, orange) is folded on the deck and plugs into the servo header. HMC5883L leads exit through the bottom plate’s side opening.',
      wtNoteSvArdu: 'Matches the 3D wiring: in the ArduSat, wires cross between cards through the gaps under and over them. Servo power and signal go up through the open top frame and the deck slot to the UBEC on the carrier board; the servo’s 3-wire lead is folded on the deck. HMC5883L leads pass under the bottom frame to the pedestal.',
      satNote2u: (m) => `Universal 2U Cubesat, about 20 cm tall. The boards sit on two stacked mounting plates along its length, the 2S pack at the bottom, the camera looking out of a side; they link by USB or UART. Starting mass ${m} kg.`,
      satNoteArdu: (hub, obc, m) => `ArduSat 1U, about 10 × 10 × 10 cm with solar panels on four sides. Inside, three 3D-printed cards stand one behind another: the power card (2S pack, switch, INA219, LM2596), the sensor-hub card and the OBC card; the camera looks out through a window in a solar panel. Same boards, rearranged: the cards are too close for a USB plug, so the ${hub} talks to the ${obc} over UART. Starting mass ${m} kg.`,
      hmcWhereRwArdu: 'Mounted on a plastic bracket below the CubeSat, ~16 cm from the wheel motor magnet: closer than on the 2U, so the motor disturbs it more.',
      wtNoteRwArdu: 'Matches the 3D wiring: in the ArduSat, wires cross between cards through the gaps under and over them. Wheel driver leads go up through the open top frame and the slot in the wheel deck to the driver board; AS5600 leads drop through the center hole; HMC5883L leads pass the bottom frame to the bracket. Photodiode leads run down the outside of the solar panels and in under the bottom frame.',
      wtNoteSlingArdu: 'Matches the 3D wiring: Dupont jumpers via mini breadboard on the rig. In the ArduSat, wires cross between cards through the gaps under and over them; HMC5883L leads go up through the top frame to the aluminum arm; photodiode leads run down the outside of the solar panels and in under the bottom frame.',
      codeTopHeadRw: 'Sample Code for Ground Station Board', codeTopHeadSling: 'Sample Code for Rig Board',
      sys1Rw: 'A board inside the CubeSat sends STEP/DIR pulses to the top wheel driver. As the motor accelerates the steel wheel, equal and opposite reaction torque spins the CubeSat; the top line only supports weight.',
      sys1Sv: 'A board inside the CubeSat sends the 360° servo a pulse every 20 ms: 1500 µs means stop, and the further from 1500 µs, the more voltage the servo’s circuit puts on its motor, so the weighted wheel spins faster, with no speed sensor. The servo pushes the wheel one way and the wheel pushes the servo, fixed to the CubeSat, back the other way (Newton’s third law), so the total angular momentum stays the same: the CubeSat counter-spins in proportion to the wheel.',
      sys1Sling: 'The rig board sends STEP/DIR pulses to the driver, modulating two-phase current. The rotating field pulls the rotor, twisting the sling to apply torque to the CubeSat.',
      sys2Rw: 'The Sensor Hub streams packets over serial to the OBC, which fuses gyro and compass, runs PID, and commands wheel speed locally. The wireless link only handles ground commands and telemetry.',
      sys2Sv: 'The Sensor Hub streams packets over serial to the OBC, which fuses gyro and compass, runs PID into the angular acceleration it wants, spins the wheel up the other way and turns that wheel speed into a pulse width, all inside the CubeSat. The wireless link only carries ground commands and telemetry.',
      sys2Sling: 'Inside the CubeSat, the Sensor Hub streams packets over serial to the OBC, which fuses gyro and compass, runs PID, and sends new target angles up the wireless link.',
      kdHintRw: (r) => `For the reaction wheel, OBC scales gains (Kp×2, Ki×0.6, Kd×1.2) into desired CubeSat acceleration and drives the wheel ${r}× faster in reverse.`,
      kdHintSling: (kd2) => `For the current sling, Kd ≈ ${kd2} s gives damping near ζ = 0.7.`,
      kdHintSv: (r, rpm) => `For the servo wheel, the OBC scales gains like the reaction wheel (Kp×2, Ki×0.6, Kd×1.2) into the CubeSat acceleration it wants, and drives the wheel ${r}× faster the other way, up to about ${rpm} rpm.`,
      alerts: {
        slip: 'Missed Steps: Rotor fell behind magnetic field',
        starved: (b, max) => `${b} step rate capped at ${max} steps/s`,
        sat: (rpm) => `Wheel Saturated: Reached ${rpm} rpm; cannot counter tether torque further`,
        svSat: (rpm) => `Servo wheel saturated: at its top speed of about ${rpm} rpm, it cannot push the CubeSat further`,
        calGyro: (p) => `Calibrating Gyro ${p}%`,
        calMag: (p) => `Calibrating Compass ${p}%`,
        doneGyro: 'Gyro calibration complete',
        doneMag: 'Compass calibration complete',
        hot: 'Motor over-temp (> 80 °C)',
        stress: 'Sling shear stress exceeds safe limit'
      },
      calState: (gCal, gB, mCal, err) =>
        (gCal ? `Gyro: Calibrated (bias ${gB} °/s)` : 'Gyro: Uncalibrated') + ' · ' +
        (mCal ? 'Compass: Calibrated' : 'Compass: Uncalibrated') +
        (err !== null ? ` — OBC estimate off by ~${err}°` : ''),
      rpmWheel: ' rpm (wheel rel. to CubeSat)',
      rpmHead: (v) => ` rpm (mount ${v})`,
      holdCut: ' (IHOLD reduced)',
      stressPct: (pct) => `${pct}% of allowable`,
      rateUp: ' °/s (up axis)',
      calAfter: ' (calibrated)', calBefore: ' (uncalibrated)',
      sunNames: ['Front (Cam)', 'Back', 'Left', 'Right'],
      sunRoom: ' V (room light)',
      adcEsp: 'ESP32 12-bit ADC (0–3.1 V nonlinear top end)',
      adcUno: 'Arduino 10-bit ADC (0–5 V)',
      camOn: 'FOV 62.2° × 48.8° — Live camera feed shown at bottom-right of the 3D view.',
      camOff: 'Raspberry Pi is currently on the top rig, so no camera is inside the CubeSat.',
      torqueX: 'Motor Speed (rev/s)', torqueNow: 'Now',
      hudAmp: 'Phase Current', hudSlip: 'Missed Steps', chMot: 'Motor', chScope: 'Coil Scope', calMag: 'Calibrate Compass (1 Turn)',
      curveHead: 'Pull-Out Torque vs Speed', curveNote: 'The curve shows maximum torque available at each speed for the current supply voltage and current limit; the dot is the live state.',
      chMotSv: 'Servo', chScopeSv: 'PWM Scope', chartSvUs: 'Pulse µs',
      scopeSvCur: 'Servo Current (A)', scopePwm: (us) => `${us} µs pulse every 20 ms`,
      fallback3d: '3D renderer unavailable — physics simulation and charts continue normally.',
      chartAttTitle: 'Degrees (unwrapped past 360°)',
      chartLagTitle: 'Load Angle °e',
      chartHeadTitle: 'Heading °',
      scopeCurTitle: 'Phase Current (A)',
      scopePulses: (n) => `${n} pulses in window`,
      leg: {
        att: [['True Heading', '--ink'], ['OBC Estimate', '--cobalt'], ['Target', '--mute', true], ['Mount Angle φ', '--red']],
        attRw: (r) => ['Wheel Momentum Angle (−wheel ÷ ' + r + ')', '--red'],
        mot: [['Motor Speed (rpm)', '--cobalt'], ['Total Current |I| (A)', '--red'], ['Load Angle (°e)', '--ink']],
        motRw: 'Wheel Speed (rpm)',
        attSv: (r) => ['Wheel Momentum Angle (wheel ÷ ' + r + ')', '--red'],
        motSv: [['Wheel Speed (rpm)', '--cobalt'], ['Servo Current (A)', '--red'], ['Pulse Width (µs)', '--ink']],
        scopeSv: [['Servo Current', '--cobalt'], ['PWM Signal at the Servo', '--ink']],
        scope: [['Phase A Current', '--cobalt'], ['Phase B Current', '--red'], ['STEP / DIR Pulses', '--ink']],
        sen: [['Sensor Gyro Z', '--cobalt'], ['True Rate', '--ink'], ['Compass Heading', '--red'], ['Light F/B/L/R', '--cobalt']]
      },
      arch: {
        onRig: 'On Rig', onHead: 'On CubeSat Top', inCube: 'In CubeSat',
        gs: 'Ground Station', wDrv: 'Wheel Driver', motorWheel: 'NEMA17 + Wheel', encWheel: 'AS5600 (Wheel)',
        hub: 'Sensor Hub', ctrlMotor: 'Motor Ctrl', drv: 'Driver', serial: 'Serial', sun4: 'Light ×4',
        rwLink: 'Cmds & Telemetry', slingLink: (ms, lost) => `Lat ${ms} ms · Lost ${lost}`,
        ubec: 'UBEC 6 V', svArm: 'MG996R 360° + Wheel', pwm: 'PWM 50 Hz'
      }
    }
  };

  // Translations for sim.js catalog objects (preserving sim.js unchanged for tests)
  const SIM_EN = {
    MOTORS: {
      '17HS4401': 'NEMA17 17HS4401 (40 mm)',
      '17HS19-2004S1': 'NEMA17 17HS19-2004S1 (48 mm)'
    },
    DRIVERS: {
      A4988: { note: 'Set current via Vref = 8 × I × Rcs (Rcs = 0.068 Ω on Pololu boards)' },
      DRV8825: { note: 'Set current via Vref = I ÷ 2 (Pololu boards)' },
      TMC2209: { note: 'UART current config, 256-microstep interpolation (MicroPlyer), and standby current reduction (IHOLD)' }
    },
    BOARDS: {
      esp32: { cpu: 'Xtensa LX6 Dual-Core 240 MHz', radio: 'Wi-Fi + Bluetooth', stepLib: 'FastAccelStepper (HW timer)' },
      uno: { radio: 'None', stepLib: 'AccelStepper (loop() polling)' },
      rpi: { cpu: 'Cortex-A72 Quad-Core 1.5 GHz (Linux)' }
    },
    WIRES: {
      rope: '7×7 Stainless Steel Wire Rope (stranded)',
      steel: 'Spring Steel Wire (music wire)',
      nylon: 'Nylon Monofilament',
      pe: 'Braided PE Line (Dyneema, ultra-low twist)'
    },
    LINKS: {
      esp32: 'UART 921600 baud (ESP32 → RPi)',
      uno: 'UART 115200 baud (Uno → ESP32 via 5↔3.3 V divider)',
      rpi: 'USB Serial 115200 baud (Uno → RPi)'
    }
  };

  // Save original Thai static text from DOM on first run so switching back to 'th' is exact
  const thCache = new Map();
  let lang = 'th';

  function getLang() { return lang; }

  function applyStatic(l) {
    lang = l === 'en' ? 'en' : 'th';
    document.documentElement.lang = lang;
    if (!thCache.size) {
      thCache.set('__title', document.title);
      document.querySelectorAll('[data-i18n]').forEach(el => thCache.set(el, { type: 'text', val: el.textContent }));
      document.querySelectorAll('[data-i18n-html]').forEach(el => thCache.set(el, { type: 'html', val: el.innerHTML }));
      document.querySelectorAll('[data-i18n-aria]').forEach(el => thCache.set(el, { type: 'aria', val: el.getAttribute('aria-label') }));
    }
    if (lang === 'en') {
      document.title = STATIC.en.pageTitle;
      document.querySelectorAll('[data-i18n]').forEach(el => {
        const v = STATIC.en[el.dataset.i18n]; if (v !== undefined) el.textContent = v;
      });
      document.querySelectorAll('[data-i18n-html]').forEach(el => {
        const v = STATIC.en[el.dataset.i18nHtml]; if (v !== undefined) el.innerHTML = v;
      });
      document.querySelectorAll('[data-i18n-aria]').forEach(el => {
        const v = ARIA.en[el.dataset.i18nAria]; if (v !== undefined) el.setAttribute('aria-label', v);
      });
    } else {
      document.title = thCache.get('__title');
      thCache.forEach((rec, el) => {
        if (el === '__title') return;
        if (rec.type === 'text') el.textContent = rec.val;
        else if (rec.type === 'html') el.innerHTML = rec.val;
        else if (rec.type === 'aria') el.setAttribute('aria-label', rec.val);
      });
    }
    document.querySelectorAll('[data-lang-set]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.langSet === lang)));
  }

  function t(path, ...args) {
    const parts = path.split('.');
    let cur = DICT[lang];
    for (const p of parts) { if (cur == null) break; cur = cur[p]; }
    if (cur === undefined) {
      cur = DICT.th;
      for (const p of parts) { if (cur == null) break; cur = cur[p]; }
    }
    return typeof cur === 'function' ? cur(...args) : cur;
  }

  function simLabel(cat, key, fallback) {
    if (lang !== 'en') return fallback;
    const entry = SIM_EN[cat]?.[key];
    if (!entry) return fallback;
    return typeof entry === 'string' ? entry : (entry.label || fallback);
  }

  function simField(cat, key, field, fallback) {
    if (lang !== 'en') return fallback;
    return SIM_EN[cat]?.[key]?.[field] ?? fallback;
  }

  window.I18N = { getLang, applyStatic, t, simLabel, simField };
})();

