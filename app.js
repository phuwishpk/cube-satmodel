/* app.js — 3D scene, controls, charts and board/sensor panels for the CubeSat rig simulator */
{
  'use strict';
  const CS = window.CubeSim, THREE = window.THREE, I18N = window.I18N;
  const T = (k, ...a) => I18N.t(k, ...a);
  const $ = id => document.getElementById(id);
  const fx = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '–');
  const sgn = (v, d = 1) => (Number.isFinite(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d) : '–');
  const D2R = CS.D2R, R2D = CS.R2D, TAU = CS.TAU;
  const compass = d => { const n = T('compass'); return n[Math.round(CS.wrap360(d) / 45) % 8]; };

  // ------------------------------------------------------------------ settings memory
  const KEY = 'cubesat-rig-v3';                     // v3: three ways of turning the CubeSat (servo arm / reaction wheel / sling)
  function clean(o) {
    const out = {};
    if (!o || typeof o !== 'object') return out;
    for (const k in CS.DEFAULTS) if (k in o && typeof o[k] === typeof CS.DEFAULTS[k] && (typeof o[k] !== 'number' || Number.isFinite(o[k]))) out[k] = o[k];
    if (out.motor && !CS.MOTORS[out.motor]) delete out.motor;
    if (out.driver && !CS.DRIVERS[out.driver]) delete out.driver;
    if (out.wire && !CS.WIRES[out.wire]) delete out.wire;
    if (out.act && !CS.SLING_FOR[out.act]) delete out.act;
    if (out.sat && !CS.SATS[out.sat]) delete out.sat;
    if (out.topBoard && !CS.BOARDS[out.topBoard]) delete out.topBoard;
    const drv = CS.DRIVERS[out.driver || CS.DEFAULTS.driver];
    if (out.ms && drv.ms.indexOf(out.ms) < 0) delete out.ms;
    if (!drv.ms.includes(out.ms || CS.DEFAULTS.ms)) out.ms = 16;
    out.timeScale = 1;
    return out;
  }
  function loadSaved() {
    try {
      const v3 = localStorage.getItem(KEY);
      if (v3) return clean(JSON.parse(v3));
      const old = clean(JSON.parse(localStorage.getItem('cubesat-rig-v2') || 'null'));   // earlier visit: open on the new servo method
      delete old.act; delete old.wire; delete old.wd;
      return old;
    } catch (e) { return {}; }
  }
  let saveTimer = 0;
  function save() { clearTimeout(saveTimer); saveTimer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(sim.P)); } catch (e) { /* storage blocked */ } }, 400); }

  let sim = null;
  function start(data) {
    sim = new CS.Sim(Object.assign(loadSaved(), clean(data && data.P)));
    window.claude?.hot?.snapshot?.(() => ({ P: sim.P }));
    boot();
  }

  // ------------------------------------------------------------------ colours from CSS
  const probe = document.createElement('i'); probe.style.display = 'none'; document.body.appendChild(probe);
  function css(v) { probe.style.color = `var(${v})`; return getComputedStyle(probe).color; }
  function dark() { const m = css('--bg').match(/\d+(\.\d+)?/g).map(Number); return m[0] * 0.299 + m[1] * 0.587 + m[2] * 0.114 < 128; }

  // ================================================================== 3D
  let renderer, scene, camera, controls, cube, asm, piCam, rigParts = {}, slots = {}, boards = {}, mats = {}, labels = [], wallMats = [], roseMat, floorMat, sunFaces = [];
  let asms = {}, satParts = {}, satKey = '2u';          // both satellites are built; one is shown
  let has3D = !!THREE;
  const yTop = 1.34;

  function build3D() {
    const canvas = $('gl');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(38, 1, 0.01, 30);
    controls = new THREE.OrbitControls(camera, canvas);
    controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 0.12; controls.maxDistance = 6; controls.maxPolarAngle = Math.PI * 0.93;
    setView('all', true);
    // a bright lab room: ceiling key light with soft shadows, sky/floor fill, and room reflections for the metal parts
    scene.add(new THREE.HemisphereLight(0xffffff, 0xc3c8d0, 0.42));
    const key = new THREE.DirectionalLight(0xffffff, 0.62); key.position.set(-1.1, 3.6, 1.5);
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0002; key.shadow.normalBias = 0.0015;
    Object.assign(key.shadow.camera, { left: -0.9, right: 0.9, top: 0.9, bottom: -0.9, near: 1.5, far: 6.5 });
    key.target.position.set(0.12, 0.75, 0); scene.add(key, key.target);
    const fill = new THREE.DirectionalLight(0xffffff, 0.18); fill.position.set(2.2, 2.0, -1.6); scene.add(fill);
    if (THREE.RoomEnvironment) {
      const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new THREE.RoomEnvironment(), 0.04).texture; pm.dispose();
    } else scene.add(new THREE.AmbientLight(0xffffff, 0.35));

    const M = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.55, metalness: 0.05 }, o || {}));
    mats = {
      alu: M(0xa9afb7, { metalness: 0.6, roughness: 0.42 }), steel: M(0xa9b0b9, { metalness: 0.85, roughness: 0.27 }),
      dark: M(0x2c2f35, { metalness: 0.3, roughness: 0.45 }), black: M(0x17191d, { roughness: 0.6 }),
      frame: M(0x22252c, { roughness: 0.6, flatShading: true }), white: M(0xeeeeea), red: M(0xd23a26), blue: M(0x1d5bd6),
      cell: M(0x2f7fd8, { roughness: 0.35 }), copper: M(0xb87333, { metalness: 0.7, roughness: 0.35 }), cobalt: M(0x1240e0, { side: THREE.DoubleSide }),
      purple: M(0x5b2a86), lens: M(0x0c0c10, { metalness: 0.4, roughness: 0.15 }),
      tin: M(new THREE.Color('#c9cdd3').convertSRGBToLinear(), { metalness: 0.45, roughness: 0.3 }),    // connector shells
      brass: M(new THREE.Color('#c9a54e').convertSRGBToLinear(), { metalness: 0.8, roughness: 0.35 }),
      plate: M(new THREE.Color('#3b3f47').convertSRGBToLinear(), { roughness: 0.75 }),                 // 3D-printed PLA
      pla: M(new THREE.Color('#2f3238').convertSRGBToLinear(), { roughness: 0.7 }),
      solar: M(new THREE.Color('#1b2a5e').convertSRGBToLinear(), { metalness: 0.35, roughness: 0.3, flatShading: true, side: THREE.DoubleSide }),   // ArduSat solar panels
      acrylic: new THREE.MeshPhysicalMaterial({ color: 0xeaf4ff, metalness: 0.05, roughness: 0.08, clearcoat: 1.0, clearcoatRoughness: 0.06, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide })   // clear acrylic side panels
    };
    mats.frameA = mats.frame.clone(); mats.frameA.side = THREE.DoubleSide;           // ArduSat parts: the STL faces are not all wound the same way
    mats.cell.color.set('#1f62c4').convertSRGBToLinear();
    buildRoom(); buildRig(); buildCube(); useSat(sim.P.sat); rebuildMotor(); applyMethod3D(); placeBoards(); tuneEnv(scene);
    const ro = new ResizeObserver(resize); ro.observe($('stage'));
    resize();
  }

  // room reflections are strong on bright plastics and walls; keep them for metal, soften them elsewhere
  function tuneEnv(root) {
    root.traverse(o => { if (!o.isMesh) return; (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
      if (m && m.isMeshStandardMaterial && !m.userData.env) { m.envMapIntensity = m.metalness >= 0.3 ? 0.9 : m.map && !m.transparent && o.receiveShadow ? 0.22 : 0.4; m.userData.env = 1; }
    }); });
  }

  // ---------------- helpers (dimensions in the parent's units)
  const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  const cyl = (r1, r2, h, m, s) => new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, s || 24), m);
  const at = (o, x, y, z, p) => { o.position.set(x, y, z); if (p) p.add(o); return o; };
  const shade = (o, cast, recv) => { o.traverse(n => { if (n.isMesh) { n.castShadow = cast !== false; n.receiveShadow = !!recv; } }); return o; };
  const ledMat = c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.1 });
  function M2(c) { return new THREE.MeshStandardMaterial({ color: c, roughness: 0.55 }); }
  function tube(points, r, m, p) {
    const curve = new THREE.CatmullRomCurve3(points.map(q => new THREE.Vector3(q[0], q[1], q[2])));
    const t = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, r, 8, false), m); if (p) p.add(t); return t;
  }
  function seeded(s) { return () => (s = s * 16807 % 2147483647) / 2147483647; }
  function pcbTex(w, d, base, label, seed) {
    const s = 7, cv = document.createElement('canvas'); cv.width = Math.round(w * s); cv.height = Math.round(d * s);
    const g = cv.getContext('2d'), rnd = seeded(seed || 7);
    g.fillStyle = base; g.fillRect(0, 0, cv.width, cv.height);
    g.strokeStyle = 'rgba(255,255,255,0.11)'; g.lineWidth = 2.2;
    for (let i = 0; i < 46; i++) { g.beginPath(); let x = rnd() * cv.width, y = rnd() * cv.height; g.moveTo(x, y); for (let k = 0; k < 3; k++) { if (rnd() < 0.5) x += (rnd() - 0.5) * cv.width * 0.5; else y += (rnd() - 0.5) * cv.height * 0.5; g.lineTo(x, y); } g.stroke(); }
    g.fillStyle = 'rgba(232,196,110,0.9)'; for (let i = 0; i < 40; i++) g.fillRect(rnd() * cv.width, rnd() * cv.height, 5, 5);
    g.fillStyle = '#d8c48a'; for (const [x, y] of [[0.05, 0.08], [0.95, 0.08], [0.05, 0.92], [0.95, 0.92]]) { g.beginPath(); g.arc(x * cv.width, y * cv.height, 9, 0, TAU); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,0.93)'; g.font = `700 ${Math.max(14, Math.round(d * s * 0.14))}px "Chakra Petch", sans-serif`;
    g.fillText(label, cv.width * 0.09, cv.height * 0.9);
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
  }
  function pcb(w, d, base, label, seed) {
    const side = new THREE.MeshStandardMaterial({ color: base, roughness: 0.6 });
    const top = new THREE.MeshStandardMaterial({ map: pcbTex(w, d, base, label, seed), roughness: 0.55 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.6, d), [side, side, top, side, side, side]); m.position.y = 0.8; return m;
  }

  // ---------------- downloaded parts
  // parts3d.js: component models from the KiCad 3D library; textures.js: board photos (Arduino, Espressif) and
  // board drawings (Fritzing, Adafruit). Boards are built in mm with the PCB underside at y = 0 and (u, v) measured
  // in mm from the left / top edge of the board picture.
  const SRGB = Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
  let partBuf = null, partMats = null, decalMats = new Map();
  const partGeos = {}, texCache = {};
  function partGeo(name) {
    const P = window.PARTS3D, m = P && P.models[name]; if (!m) return null;
    if (partGeos[name]) return partGeos[name];
    if (!partBuf) { const raw = atob(P.data); partBuf = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) partBuf[i] = raw.charCodeAt(i); }
    const b = partBuf.buffer, v16 = new Int16Array(b, m.vOff, m.vCount * 3), pos = new Float32Array(v16.length);
    for (let i = 0; i < v16.length; i++) pos[i] = v16[i] * P.unit;
    const c8 = new Uint8Array(b, m.cOff, m.vCount * 3), col = new Float32Array(c8.length);
    for (let i = 0; i < c8.length; i++) col[i] = SRGB[c8[i]];
    const idx = (m.big ? new Uint32Array(b, m.iOff, m.iCount) : new Uint16Array(b, m.iOff, m.iCount)).slice();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    if (m.split) g.addGroup(0, m.split, 0);
    if (m.iCount > m.split) g.addGroup(m.split, m.iCount - m.split, 1);
    g.computeBoundingSphere(); g.userData.body = m.body;
    return (partGeos[name] = g);
  }
  function kmats() {
    return partMats || (partMats = [
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0, flatShading: true }),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.55, flatShading: true })
    ]);
  }
  // put a part on board g: centre of its body at (u, v), rot = degrees about the board normal, o.under = solder side
  function put(g, name, u, v, rot, o) {
    o = o || {};
    const geo = partGeo(name); if (!geo) return null;
    const bb = geo.userData.body, mesh = new THREE.Mesh(geo, o.mat || kmats());
    mesh.position.set(-(bb[0] + bb[3]) / 2, 0, -(bb[2] + bb[5]) / 2);
    const s = o.s || 1, sc = new THREE.Group(); sc.add(mesh); sc.scale.set(s * (o.sx || 1), s * (o.sy || 1), s * (o.sz || 1));
    const flip = new THREE.Group(); flip.add(sc); if (o.under) flip.rotation.x = Math.PI;
    const holder = new THREE.Group(); holder.add(flip); holder.rotation.y = (rot || 0) * D2R;
    const [w, d] = g.userData.size || [0, 0];
    holder.position.set(u - w / 2, o.y != null ? o.y : o.under ? 0 : 1.6, v - d / 2);
    g.add(holder); return holder;
  }
  function boardTex(key) {
    if (texCache[key] !== undefined) return texCache[key];
    const T = window.BOARD_TEX && window.BOARD_TEX[key]; if (!T) return (texCache[key] = null);
    const img = new Image(), tex = new THREE.Texture(img);
    tex.encoding = THREE.sRGBEncoding; tex.anisotropy = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;
    img.onload = () => { tex.needsUpdate = true; };
    img.src = T.uri;
    return (texCache[key] = tex);
  }
  function texBoard(key, label, o) {
    o = o || {};
    const T = window.BOARD_TEX && window.BOARD_TEX[key], tex = boardTex(key);
    const w = o.w || (T ? T.w : 30), d = o.d || (T ? T.d : 20);
    const g = new THREE.Group(); g.userData.size = [w, d]; g.userData.tex = tex;
    if (!tex) { g.add(pcb(w, d, o.base || '#1e7b3a', label || key, 5)); return g; }
    const ec = new THREE.Color(T.edge).convertSRGBToLinear();
    const edge = new THREE.MeshStandardMaterial({ color: ec, roughness: 0.6 });
    const under = new THREE.MeshStandardMaterial({ color: ec.clone().multiplyScalar(0.55), roughness: 0.7 });
    const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, metalness: 0.05, alphaTest: 0.5 });
    at(new THREE.Mesh(new THREE.BoxGeometry(w, 1.6, d), [edge, edge, top, under, edge, edge]), 0, 0.8, 0, g);
    return g;
  }
  // a patch of the board picture laid on the top face of a 3D part, so the real markings stay visible
  function decal(g, u0, v0, u1, v1, y, circle) {
    const tex = g.userData.tex; if (!tex) return null;
    const [w, d] = g.userData.size;
    const geo = circle ? new THREE.CircleGeometry(Math.min(u1 - u0, v1 - v0) / 2, 40) : new THREE.PlaneGeometry(u1 - u0, v1 - v0);
    geo.rotateX(-Math.PI / 2); geo.translate((u0 + u1) / 2 - w / 2, 0, (v0 + v1) / 2 - d / 2);
    const p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + w / 2) / w, 1 - (p.getZ(i) + d / 2) / d);
    if (!decalMats.has(tex)) decalMats.set(tex, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, alphaTest: 0.5 }));
    return at(new THREE.Mesh(geo, decalMats.get(tex)), 0, y, 0, g);
  }
  function raised(g, u0, v0, u1, v1, h, m) {         // flat chip or shield can: a block topped with its own picture
    const [w, d] = g.userData.size;
    const b = at(box(u1 - u0, h, v1 - v0, m), (u0 + u1) / 2 - w / 2, 1.6 + h / 2, (v0 + v1) / 2 - d / 2, g);
    decal(g, u0, v0, u1, v1, 1.6 + h + 0.02); return b;
  }
  function onBoard(o, g, u, v, y) { const [w, d] = g.userData.size; return at(o, u - w / 2, y, v - d / 2, g); }
  function led(g, u, v, c, along) { return onBoard(box(along === 'v' ? 0.9 : 1.6, 0.55, along === 'v' ? 1.6 : 0.9, ledMat(c)), g, u, v, 1.6 + 0.28); }
  function picPlane(key, w, d, mats0) {               // a separate picture (ESP32 shield can, antenna) as a flat face
    const tex = boardTex(key); if (!tex) return null;
    const geo = new THREE.PlaneGeometry(w, d); geo.rotateX(-Math.PI / 2);
    return new THREE.Mesh(geo, new THREE.MeshStandardMaterial(Object.assign({ map: tex, alphaTest: 0.5, roughness: 0.4 }, mats0 || {})));
  }

  // ---------------- boards
  function buildUno() {                                // photo: 68.6 × 53.3 mm, USB-B and barrel jack on the left
    const g = texBoard('uno', 'ARDUINO UNO R3', { base: '#0f7d8a' });
    const usb = onBoard(box(16.1, 10.9, 12, mats.tin), g, 1.75, 14.25, 1.6 + 5.45);        // USB-B: no open 3D model
    at(box(0.3, 7.8, 8.4, mats.black), -8.0, -0.6, 0, usb); at(box(0.12, 2.6, 5.2, mats.white), -8.2, -1.2, 0, usb);
    put(g, 'BarrelJack_CUI_PJ-063AH_Horizontal', 4.6, 45.3, -90, { mat: [M2('#1b1c20'), M2('#2b2c31')] });   // the real jack is all black
    for (const u of [17.8, 24.95]) { put(g, 'CP_Elec_6.3x7.7', u, 43.9, 0); decal(g, u - 2.95, 43.9 - 2.95, u + 2.95, 43.9 + 2.95, 1.6 + 7.72, true); }
    put(g, 'Crystal_SMD_HC49-SD', 18.7, 27.0, 0);
    put(g, 'DIP-28_W7.62mm', 47.4, 36.7, -90); decal(g, 30.0, 33.6, 64.8, 39.8, 1.6 + 3.7);
    put(g, 'PinSocket_1x10_P2.54mm_Vertical', 29.95, 1.7, 90, { sz: 1.03 });
    put(g, 'PinSocket_1x08_P2.54mm_Vertical', 55.1, 1.7, 90, { sz: 1.03 });
    put(g, 'PinSocket_1x08_P2.54mm_Vertical', 37.2, 51.2, 90, { sz: 1.025 });
    put(g, 'PinSocket_1x06_P2.54mm_Vertical', 57.65, 51.2, 90, { sz: 1.03 });
    put(g, 'PinHeader_2x03_P2.54mm_Vertical', 65.0, 25.1, 0);                                // ICSP (ATmega328P)
    put(g, 'PinHeader_2x03_P2.54mm_Vertical', 18.25, 7.15, 90);                              // ICSP (ATmega16U2)
    put(g, 'SW_SPST_TL3342', 6.0, 3.1, 0);
    put(g, 'SOT-223', 7.2, 35.6, 180);
    led(g, 58.2, 16.4, '#3ddc62').material.emissiveIntensity = 1.6;                           // ON
    g.userData.led = led(g, 27.8, 11.0, '#ff9f1a');                                           // L (pin 13)
    standoffs(g, [[14.85, 2.3], [65.8, 17.3], [66.0, 45.2], [13.6, 50.2]], 6);
    return shade(g);
  }
  function buildEsp32() {                              // photo: 48.4 × 27.9 mm board, module antenna overhangs the right edge
    const g = texBoard('esp', 'ESP32-DevKitC', { base: '#1b1d22' });
    at(box(25.5, 0.8, 18, M2('#16181d')), 42.65 - 24.2, 2.0, 14.2 - 13.95, g);               // WROOM-32E module PCB
    decal(g, 29.9, 5.2, 48.4, 23.2, 2.42);
    const ant = picPlane('espant', 7.0, 18.0); if (ant) at(ant, 51.9 - 24.2, 2.42, 14.2 - 13.95, g);
    const canTop = picPlane('espcan', 17.9, 17.1, { metalness: 0.35 });
    const can = at(box(17.9, 2.3, 17.1, mats.tin), 39.35 - 24.2, 2.4 + 1.15, 14.2 - 13.95, g);
    if (canTop) at(canTop, 0, 1.16, 0, can);
    put(g, 'USB_Micro-B_Molex_47346-0001', 2.2, 13.5, -90);
    const btn = [M2('#2b2d33'), mats.steel];
    put(g, 'SW_SPST_EVQPE1', 3.6, 6.05, 0, { mat: btn }); put(g, 'SW_SPST_EVQPE1', 3.6, 21.5, 0, { mat: btn });
    put(g, 'SOT-223', 18.6, 13.0, -90);
    put(g, 'PinHeader_1x19_P2.54mm_Vertical', 23.85, 1.1, 90, { under: true });
    put(g, 'PinHeader_1x19_P2.54mm_Vertical', 23.85, 26.4, 90, { under: true });
    g.userData.led = led(g, 12.8, 6.2, '#ff3b2f'); g.userData.steady = true;                 // red power LED (no user LED)
    for (const u of [1.8, 46.3]) at(box(3, 24, 19, mats.pla), u - 24.2, -12, 0, g);           // 3D-printed stand under the board ends
    g.userData.lift = 24;                                                                     // room for Dupont plugs under the pins
    return shade(g);
  }
  function usbStack(g, u, v, tongue) {
    const s = onBoard(box(17.4, 15.6, 13.1, mats.tin), g, u, v, 1.6 + 7.8), t = M2(tongue);
    for (const y of [-3.7, 3.7]) { at(box(0.3, 5.4, 12.0, mats.black), 8.6, y, 0, s); at(box(0.12, 1.7, 11.0, t), 8.78, y - 0.9, 0, s); }
    return s;
  }
  function edgePort(g, u, v, w, h, dd, m, hole) {      // simple metal port on the board's lower edge, opening facing +v
    const p = onBoard(box(w, h, dd, m), g, u, v, 1.6 + h / 2);
    at(box(hole[0], hole[1], 0.2, mats.black), 0, 0, dd / 2 + 0.02, p); return p;
  }
  function ffcV(g, u, v) {                             // vertical 15-way flat-cable socket (camera / display)
    const c = onBoard(box(3.4, 5.4, 21.6, mats.black), g, u, v, 1.6 + 2.7);
    at(box(1.1, 1.0, 21.0, M2('#d9c9a0')), -0.9, 2.9, 0, c); return c;
  }
  function buildRpi() {                                // Fritzing drawing: 85 × 56 mm, GPIO along the top edge
    const g = texBoard('rpi', 'Raspberry Pi 4 Model B', { base: '#1e7b3a' });
    put(g, 'PinHeader_2x20_P2.54mm_Vertical', 32.6, 3.55, 90);
    put(g, 'PinHeader_2x02_P2.54mm_Vertical', 61.2, 9.3, 0);                                 // PoE
    put(g, 'RJ45_Amphenol_RJHSE538X', 76.55, 10.15, -90, { sz: 1.3, sy: 0.9 });
    usbStack(g, 78.3, 28.0, '#1f5fd6'); usbStack(g, 78.3, 45.6, '#151515');                   // USB 3.0 / USB 2.0
    edgePort(g, 26.0, 52.6, 6.6, 3.1, 7.5, mats.tin, [5.2, 1.6]); edgePort(g, 39.5, 52.6, 6.6, 3.1, 7.5, mats.tin, [5.2, 1.6]);   // micro-HDMI
    edgePort(g, 11.2, 52.4, 8.9, 3.2, 7.3, mats.tin, [7.0, 1.7]);                           // USB-C power
    const jack = edgePort(g, 54.0, 50.2, 6.0, 5.6, 11.6, mats.black, [0.1, 0.1]);
    at(cyl(3.0, 3.0, 2.4, mats.black, 24), 0, 0, 6.9, jack).rotation.x = Math.PI / 2;
    at(cyl(1.8, 1.8, 0.3, M2('#050505'), 20), 0, 0, 8.15, jack).rotation.x = Math.PI / 2;
    ffcV(g, 47.4, 45.2); ffcV(g, 3.0, 28.4);
    raised(g, 20.6, 13.0, 36.0, 28.4, 1.3, mats.alu);                                         // BCM2711 heat spreader
    raised(g, 40.8, 13.0, 51.0, 28.2, 1.0, mats.black);                                       // LPDDR4
    raised(g, 53.2, 24.7, 62.6, 34.0, 0.9, mats.black);                                       // VL805 USB
    raised(g, 53.7, 13.8, 60.1, 20.1, 0.9, mats.black);                                       // Ethernet PHY
    raised(g, 7.2, 42.9, 12.2, 47.9, 0.8, mats.black);                                        // PMIC
    raised(g, 6.2, 6.8, 16.8, 19.7, 1.2, mats.tin);                                           // Wi-Fi shield can
    led(g, 2.3, 47.2, '#ff3b2f', 'v').material.emissiveIntensity = 1.6;                       // PWR
    g.userData.led = led(g, 2.3, 44.6, '#26d466', 'v');                                       // ACT
    standoffs(g, [[3.5, 3.5], [61.5, 3.5], [3.5, 52.5], [61.5, 52.5]], 6);
    return shade(g);
  }
  function stepstickPins(g) {
    put(g, 'PinHeader_1x08_P2.54mm_Vertical', 1.27, 10.16, 0, { under: true });
    put(g, 'PinHeader_1x08_P2.54mm_Vertical', 13.97, 10.16, 0, { under: true });
  }
  function buildTmc() {                                // no open picture of a TMC2209 carrier: plain board + heatsink
    const g = new THREE.Group(); g.userData.size = [15.24, 20.32];
    g.add(pcb(15.24, 20.32, '#2a1f45', 'TMC2209', 5));
    at(box(9, 5, 9, mats.alu), 0, 4.1, 0, g);
    for (let k = -3; k <= 3; k += 1.5) at(box(0.8, 3, 9, mats.alu), k, 7.8, 0, g);
    stepstickPins(g); return shade(g);
  }
  function buildPololu(key) {                          // Pololu carriers: drawing stretched to the real 0.6" × 0.8"
    const g = texBoard(key, key.toUpperCase(), { w: 15.24, d: 20.32, base: key === 'a4988' ? '#1e8a3a' : '#4b2a7a' });
    if (key === 'a4988') raised(g, 3.35, 5.74, 9.29, 11.47, 0.9, mats.black); else raised(g, 2.93, 11.13, 12.19, 15.86, 1.0, mats.black);
    stepstickPins(g); return shade(g);
  }
  function buildDriver() { const k = sim.P.driver; return k === 'A4988' ? buildPololu('a4988') : k === 'DRV8825' ? buildPololu('drv8825') : buildTmc(); }
  function buildGy521() {                              // MPU-6050 module, drawing 15.6 × 20.3 mm, header on the left edge
    const g = texBoard('gy521', 'GY-521', { base: '#1a4ea8' });
    put(g, 'PinHeader_1x08_P2.54mm_Vertical', 1.28, 10.16, 0, { under: true });
    raised(g, 6.75, 8.06, 10.81, 12.12, 0.9, mats.black);
    return shade(g);
  }
  function buildHmc() {                                // Adafruit HMC5883L breakout, 17.8 × 19.1 mm
    const g = texBoard('hmc', 'HMC5883L', { base: '#1a4ea8' });
    put(g, 'PinHeader_1x06_P2.54mm_Vertical', 8.89, 16.65, 90);
    raised(g, 7.39, 8.7, 10.39, 11.64, 0.9, mats.black);
    return shade(g);
  }
  function buildIna(bare) {                            // Adafruit INA219 breakout, 25.4 × 20.3 mm (bare: wires soldered in the holes)
    const g = texBoard('ina219', 'INA219', { base: '#1b1b1f' });
    if (!bare) put(g, 'PinHeader_1x06_P2.54mm_Vertical', 12.75, 17.78, 90);
    put(g, 'TerminalBlock_Phoenix_MKDS-1,5-2_1x02_P5.00mm_Horizontal', 12.63, 3.6, 180, { s: 0.68 });
    raised(g, 10.35, 7.5, 15.8, 10.85, 0.6, M2('#d8d8d0'));                                   // 0.1 Ω shunt
    raised(g, 10.8, 11.3, 14.4, 13.9, 0.9, mats.black);
    return shade(g);
  }
  function buildAs5600(under) {                        // Adafruit AS5600 breakout, 25.4 × 17.8 mm
    const g = texBoard('as5600', 'AS5600', { base: '#1b1b1f' });
    put(g, 'PinHeader_1x06_P2.54mm_Vertical', 12.7, 15.22, 90, { under: !!under });
    raised(g, 10.3, 3.9, 15.1, 10.85, 1.5, mats.black);
    return shade(g);
  }
  function buildSun() {
    const g = new THREE.Group(); g.add(pcb(12, 12, '#141417', 'PD', 2));
    const T = window.BOARD_TEX && window.BOARD_TEX.pd, tex = boardTex('pd');
    const face = new THREE.MeshStandardMaterial({ color: 0x2a1f52, emissive: 0xffe9a8, emissiveIntensity: 0, roughness: 0.2, metalness: 0.2 });
    if (tex) { face.color.set(0xffffff); face.map = tex; face.emissiveMap = tex; face.alphaTest = 0.5; }
    const side = M2('#1c1c22');
    at(box(T ? T.w : 5.2, 1.2, T ? T.d : 5.2, [side, side, face, side, side, side]), 0, 2.2, 0, g);
    g.userData.face = face; return shade(g);
  }
  function buildPiCam() {                              // no open picture of the camera board: plain board, real FFC socket model
    const g = new THREE.Group(); g.userData.size = [25, 23.86];
    g.add(pcb(25, 23.86, '#1e7b3a', 'Pi Cam V2', 19));
    at(box(8.5, 3.2, 8.5, mats.black), 0, 3.2, 0, g); at(cyl(2.8, 2.8, 2.2, mats.lens, 20), 0, 5.9, 0, g);
    put(g, 'TE_1-84952-5_1x15-1MP_P1.0mm_Horizontal', 12.5, 20.4, 0, { under: true });
    return shade(g);
  }
  function buildBattery() {                            // two MPD BH-18650-PC2 holders with 18650 cells
    const g = new THREE.Group();
    for (const x of [-10.6, 10.6]) {
      if (!put(g, 'BatteryHolder_MPD_BH-18650-PC2', x, 0, 90, { y: 0 })) at(box(20.9, 4, 77.7, mats.black), x, 2, 0, g);
      at(cyl(9.2, 9.2, 65, mats.cell, 28), x, 10.4, 0, g).rotation.x = Math.PI / 2;
      at(cyl(3.6, 3.6, 1.2, mats.steel, 16), x, 10.4, 33.0, g).rotation.x = Math.PI / 2;
    }
    return shade(g);
  }
  function buildBuck() {                               // LM2596 module drawing, 48 × 23 mm
    const g = texBoard('lm2596', 'LM2596', { base: '#1f55b8' });
    put(g, 'CP_Radial_D8.0mm_P3.50mm', 4.5, 11.0, 0); put(g, 'CP_Radial_D8.0mm_P3.50mm', 43.6, 11.0, 0);
    put(g, 'TO-263-5_TabPin3', 14.7, 9.1, 90);
    put(g, 'L_Bourns_SRR1260', 29.85, 15.4, 0);
    put(g, 'Potentiometer_Bourns_3296W_Vertical', 32.0, 3.5, 180);
    put(g, 'D_SMA', 14.25, 20.9, 0);
    return shade(g);
  }
  function buildDs() {                                 // DS18B20 in TO-92
    const g = new THREE.Group();
    if (!put(g, 'TO-92_Inline', 0, 0, 0, { y: 2.5 })) { const b = at(cyl(2.3, 2.3, 5, mats.black, 16, 1), 0, 7, 0, g); b.scale.z = 0.75; }
    return shade(g);
  }
  function nemaSlab(h, m) {                         // 42.3 mm square with chamfered corners, extruded upward
    const a = 21.15, c = 5, sh = new THREE.Shape();
    sh.moveTo(-a + c, -a); sh.lineTo(a - c, -a); sh.lineTo(a, -a + c); sh.lineTo(a, a - c); sh.lineTo(a - c, a); sh.lineTo(-a + c, a); sh.lineTo(-a, a - c); sh.lineTo(-a, -a + c); sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false }); geo.rotateX(-Math.PI / 2);
    return new THREE.Mesh(geo, m);
  }
  function nemaLabel(name, M, w, h) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * h / w); const g = cv.getContext('2d');
    g.fillStyle = '#e9ebee'; g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = '#1b1d22'; g.font = '700 54px "IBM Plex Sans Thai", sans-serif'; g.fillText(name, 26, 74);
    g.font = '500 34px "IBM Plex Sans Thai", sans-serif';
    g.fillText('STEPPING MOTOR  1.8°/STEP', 26, 128); g.fillText(`${M.Ir} A/φ   ${M.R} Ω   ${(M.L * 1000).toFixed(1)} mH`, 26, 176);
    g.fillRect(26, 196, cv.width - 52, 3);
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
  }
  function buildNema(len) {
    const g = new THREE.Group(), M = CS.MOTORS[sim.P.motor];
    at(nemaSlab(len - 16, mats.dark), 0, 8, 0, g);
    at(nemaSlab(8, mats.alu), 0, 0, 0, g); at(nemaSlab(8, mats.alu), 0, len - 8, 0, g);
    for (const [x, z] of [[15.5, 15.5], [-15.5, 15.5], [15.5, -15.5], [-15.5, -15.5]]) at(cyl(1.6, 1.6, 0.6, mats.black, 12), x, len + 0.3, z, g);
    at(cyl(11, 11, 2, mats.alu, 32), 0, -1, 0, g);
    at(box(6, 7, 10.5, M2('#f3efe2')), 24.15, len - 8, 0, g);                                    // JST-PH 6-pin socket
    const lh = Math.max(10, len - 20), lab = new THREE.Mesh(new THREE.PlaneGeometry(30, lh), nemaLabel(sim.P.motor, M, 30, lh));
    at(lab, 0, len / 2, 21.2, g); lab.userData.label = true;
    return shade(g);
  }

  // ---------------- wiring: jumper wires, cables, plugs and ribbons
  // Each wire is a thin tube through route points; housings, plugs and ties are small blocks. One harness is merged
  // per material, so a whole loom costs a handful of draw calls. Units: U = parent units per millimetre.
  const WC = { red: '#d42a20', black: '#1e1e21', blue: '#2766d8', yellow: '#efc21a', green: '#22994a', white: '#ecebe6',
    gray: '#8e949c', orange: '#ef7b18', purple: '#7c45bd', brown: '#7b4b26', cable: '#2b2d32', cord: '#1d1e22' };
  const harnessMats = {};
  function hmat(key) {
    if (harnessMats[key]) return harnessMats[key];
    const c = k => new THREE.Color(k).convertSRGBToLinear();
    const S = { housing: ['#151517', 0.5, 0], metal: ['#c9ccd0', 0.32, 0.85], solder: ['#cfd2d6', 0.22, 0.9], sleeve: ['#19191b', 0.85, 0],
      plug: ['#27292e', 0.55, 0], plugw: ['#eeeeea', 0.5, 0], tie: ['#202124', 0.6, 0], ffc: ['#efede3', 0.5, 0], stiff: ['#2f6fd3', 0.45, 0],
      jst: ['#f3efe2', 0.5, 0], copper: ['#c27a3e', 0.35, 0.8] }[key];
    const m = new THREE.MeshStandardMaterial(S ? { color: c(S[0]), roughness: S[1], metalness: S[2] } : { color: c(WC[key] || key), roughness: 0.4 });
    if (key === 'ffc' || key === 'stiff') m.side = THREE.DoubleSide;
    m.envMapIntensity = S && S[2] > 0.3 ? 0.9 : 0.45; m.userData.env = 1;
    return (harnessMats[key] = m);
  }
  function mergeGeos(list) {
    let nv = 0, ni = 0;
    for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let vo = 0, io = 0;
    for (const g of list) {
      const n = g.attributes.position.count;
      pos.set(g.attributes.position.array, vo * 3); nor.set(g.attributes.normal.array, vo * 3);
      if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i++) idx[io + i] = a[i] + vo; io += a.length; }
      else { for (let i = 0; i < n; i++) idx[io + i] = vo + i; io += n; }
      vo += n; g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setIndex(new THREE.BufferAttribute(idx, 1)); out.computeBoundingSphere(); return out;
  }
  const Y_UP = new THREE.Vector3(0, 1, 0);
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  function basisAt(p, d, side) {                     // local +y → d, local +x → side (or any perpendicular), origin p
    const y = d.clone().normalize();
    const x = side ? side.clone() : Math.abs(y.y) < 0.9 ? Y_UP.clone().cross(y) : V3(1, 0, 0);
    x.addScaledVector(y, -x.dot(y)).normalize();
    return new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)).setPosition(p);
  }
  function sagged(pts, k, U) {                       // let long free spans droop a little under their own weight
    if (!k) return pts;
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], L = a.distanceTo(b);
      if (i > 1 && i < pts.length - 1 && L > 30 * U) { const m = a.clone().lerp(b, 0.5); m.y -= Math.min(k * L, 40 * U); out.push(m); }
      out.push(b);
    }
    return out;
  }
  const PLUG_LEN = { F: 14, M: 7.5, S: 0.6, N: 0 };
  class Harness {
    constructor(parent, U) { this.parent = parent; this.U = U; this.parts = {}; this.group = new THREE.Group(); this.inv = new THREE.Matrix4(); }
    begin() { this.parent.updateWorldMatrix(true, false); this.inv.copy(this.parent.matrixWorld).invert(); return this; }
    pt(obj, x, y, z) { obj.updateWorldMatrix(true, false); return V3(x, y, z).applyMatrix4(obj.matrixWorld).applyMatrix4(this.inv); }
    dir(obj, x, y, z) { obj.updateWorldMatrix(true, false); return V3(x, y, z).transformDirection(obj.matrixWorld).transformDirection(this.inv); }
    add(key, g) { (this.parts[key] || (this.parts[key] = [])).push(g); }
    tube(pts, r, key) {
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      const n = Math.max(4, Math.min(600, Math.ceil(curve.getLength() / (this.U * 1.4))));
      this.add(key, new THREE.TubeGeometry(curve, n, r * this.U, 7, false)); return curve;
    }
    block(p, d, w, len, h, key, side) {
      const U = this.U, g = new THREE.BoxGeometry(w * U, len * U, h * U); g.translate(0, len * U / 2, 0);
      g.applyMatrix4(basisAt(p, d, side)); this.add(key, g);
    }
    cyl(p, d, r0, r1, len, key, seg) {
      const U = this.U, g = new THREE.CylinderGeometry(r1 * U, r0 * U, len * U, seg || 12); g.translate(0, len * U / 2, 0);
      g.applyMatrix4(basisAt(p, d)); this.add(key, g);
    }
    ball(p, r, key) { const g = new THREE.SphereGeometry(r * this.U, 8, 6); g.translate(p.x, p.y, p.z); this.add(key, g); }
    tie(p, d, r) {                                   // nylon cable tie around a bundle or a rail
      const U = this.U, g = new THREE.TorusGeometry(r * U, 0.55 * U, 4, 16); g.rotateX(Math.PI / 2); g.applyMatrix4(basisAt(p, d)); this.add('tie', g);
      const s = basisAt(p, d), n = V3(1, 0, 0).transformDirection(s); this.block(p.clone().addScaledVector(n, r * U), d, 2.6, 3.2, 2.6, 'tie');
    }
    end(e) {                                         // draw the plug on a pin / socket / hole / pad and return where the wire leaves it
      const U = this.U;
      if (e.kind === 'F') this.block(e.p, e.d, 2.5, 14, 2.5, 'housing', e.side);
      else if (e.kind === 'M') { this.block(e.p.clone().addScaledVector(e.d, -2.5 * U), e.d, 0.64, 2.5, 0.64, 'metal'); this.block(e.p, e.d, 2.35, 7.5, 2.35, 'housing', e.side); }
      else if (e.kind === 'S') this.ball(e.p, 1.05, 'solder');
      return { p: e.p.clone().addScaledVector(e.d, PLUG_LEN[e.kind || 'N'] * U), d: e.d };
    }
    wire(a, b, via, color, o) {
      o = o || {}; const U = this.U, A = this.end(a), B = this.end(b);
      const pts = [A.p, A.p.clone().addScaledVector(A.d, (o.la != null ? o.la : 5) * U)];
      for (const v of via || []) pts.push(v);
      pts.push(B.p.clone().addScaledVector(B.d, (o.lb != null ? o.lb : 5) * U), B.p);
      return this.tube(sagged(pts, o.sag || 0, U), o.r || 0.7, color);
    }
    bundle(list, via, o) {                           // wires laid side by side along a shared centre line
      o = o || {}; const n = list.length, sp = (o.sp || 1.55) * this.U;
      list.forEach(([a, b, c], k) => {
        const off = (k - (n - 1) / 2) * sp;
        const v2 = via.map((p, i) => {
          const t = via[Math.min(i + 1, via.length - 1)].clone().sub(via[Math.max(i - 1, 0)]);
          let L = t.clone().cross(o.up || Y_UP); if (L.lengthSq() < 1e-14) L = t.clone().cross(V3(1, 0, 0));
          return p.clone().addScaledVector(L.normalize(), off);
        });
        this.wire(a, b, v2, c, o);
      });
    }
    usb(port, type, exit) {                          // overmoulded plug on a port; returns the cable start (exit: right-angle plug)
      const T = { micro: [10.6, 6.6, 15], B: [15.6, 14.4, 24], A: [16.4, 8.4, 26], C: [12.4, 6.6, 19], AC: [18, 26, 30] }[type], U = this.U;
      const len = exit ? T[2] * 0.6 : T[2];
      this.block(port.p, port.d, T[0], len, T[1], 'plug', port.side);
      if (exit) {
        const q = port.p.clone().addScaledVector(port.d, len * 0.55 * U).addScaledVector(exit, (T[1] / 2 + 0.5) * U);
        this.cyl(q, exit, 3.0, 2.1, 7, 'plug', 14); return { p: q.clone().addScaledVector(exit, 7 * U), d: exit, kind: 'N' };
      }
      const q = port.p.clone().addScaledVector(port.d, len * U);
      this.cyl(q, port.d, 3.0, 2.1, 9, 'plug', 14);
      return { p: q.clone().addScaledVector(port.d, 9 * U), d: port.d, kind: 'N' };
    }
    ribbon(pts, w0, w1, width, key) {                // flat flexible cable; its width turns smoothly from w0 to w1
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), U = this.U;
      const N = Math.max(10, Math.ceil(curve.getLength() / (1.5 * U))), pos = [], nor = [], idx = [], wv = V3(0, 0, 0);
      for (let i = 0; i <= N; i++) {
        const t = i / N, P = curve.getPointAt(t), T = curve.getTangentAt(t);
        wv.copy(w0).lerp(w1, t); wv.addScaledVector(T, -wv.dot(T)).normalize();
        const n = T.clone().cross(wv).normalize();
        for (const s of [-0.5, 0.5]) { const v = P.clone().addScaledVector(wv, s * width * U); pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); }
        if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); this.add(key, g); return curve;
    }
    finish() {
      for (const k in this.parts) { const m = new THREE.Mesh(mergeGeos(this.parts[k]), hmat(k)); m.castShadow = true; this.group.add(m); }
      this.parts = {}; this.parent.add(this.group); return this;
    }
    dispose() { this.group.traverse(o => o.geometry && o.geometry.dispose()); if (this.group.parent) this.group.parent.remove(this.group); }
  }

  // pins, sockets, breadboard holes and pads, at picture position (u, v) of board g
  function pinEnd(H, g, u, v, kind, side) {
    const [w, d] = g.userData.size, y = { up: 4.14, down: -2.54, sock: 8.6, bb: g.userData.top || 8.5, pad: 1.6 }[kind];
    return { p: H.pt(g, u - w / 2, y, v - d / 2), d: H.dir(g, 0, kind === 'down' ? -1 : 1, 0), side: H.dir(g, ...(side || [1, 0, 0])),
      kind: kind === 'up' || kind === 'down' ? 'F' : kind === 'pad' ? 'S' : 'M' };
  }
  const BB_ROWS = { a: 3.83, b: 6.33, c: 8.87, d: 11.4, e: 13.95, f: 21.57, g: 24.1, h: 26.64, i: 29.18, j: 31.72 };
  const bbU = col => 2.5 + (col - 1) * 2.54;
  // controller pin tables (picture coordinates, mm)
  const ESP_PIN = { V5: [0, 0], GND_T: [0, 5], IO33: [0, 11], IO32: [0, 12], IO35: [0, 13], IO34: [0, 14], V33: [0, 18],
    IO4: [1, 6], IO16: [1, 7], IO17: [1, 8], IO18: [1, 10], IO19: [1, 11], GND: [1, 12], IO21: [1, 13], IO22: [1, 16], IO23: [1, 17], GND_B: [1, 18] };
  const UNO_PIN = { D0: [64.3, 1.7], D1: [61.7, 1.7], D2: [59.0, 1.7], D4: [53.8, 1.7], D5: [50.8, 1.7], D8: [41.8, 1.7], D9: [39.26, 1.7], GND_T: [25.9, 1.7],
    SDA: [20.7, 1.7], SCL: [18.1, 1.7], IOREF: [30.9, 51.2], V33: [36.2, 51.2], V5: [38.7, 51.2], GND1: [41.2, 51.2], GND2: [43.7, 51.2],
    A0: [51.2, 51.2], A1: [53.8, 51.2], A2: [56.5, 51.2], A3: [59.0, 51.2] };
  const RPI_PIN = { V33: 1, V5: 2, SDA: 3, V5b: 4, SCL: 5, GND: 6, TXD: 8, GND9: 9, RXD: 10, GPIO18: 12, GND14: 14, GPIO23: 16, GPIO24: 18 };
  function ctrlPin(H, key, b, name) {
    if (key === 'esp32') { const [r, i] = ESP_PIN[name]; return pinEnd(H, b, 1.1 + 2.528 * i, r ? 26.4 : 1.1, 'down'); }
    if (key === 'uno') { const [u, v] = UNO_PIN[name]; return pinEnd(H, b, u, v, 'sock'); }
    const n = RPI_PIN[name]; return pinEnd(H, b, 8.47 + 2.54 * Math.floor((n - 1) / 2), n % 2 ? 4.82 : 2.28, 'up');
  }
  // USB port of each board: face centre, outward direction and plug width direction (board frame, mm)
  const USB_PORT = { esp32: [[-0.6, 2.9, 13.5 - 13.95], [-1, 0, 0], [0, 0, 1], 'micro'], uno: [[-6.4 - 34.3, 6.4, 14.25 - 26.65], [-1, 0, 0], [0, 0, 1], 'B'],
    rpiC: [[11.2 - 42.5, 3.2, 56.1 - 28], [0, 0, 1], [1, 0, 0], 'C'], rpiA: [[87.1 - 42.5, 5.7, 45.6 - 28], [1, 0, 0], [0, 0, 1], 'A'] };
  function usbPort(H, b, which) { const [p, d, s, t] = USB_PORT[which]; return { p: H.pt(b, ...p), d: H.dir(b, ...d), side: H.dir(b, ...s), type: t }; }
  // a loose jumper between two plugs: out along both plugs, a soft arch between them; pins under a raised board lead out sideways first
  function jumper(H, a, b, color, o) {
    o = o || {}; const U = H.U, via = [];
    const lead = e => e.p.clone().addScaledVector(e.d, (PLUG_LEN[e.kind] + (e.d.y < -0.5 ? 3 : 7)) * U);
    let pa = lead(a), pb = lead(b);
    if (a.d.y < -0.5) { pa = pa.clone().addScaledVector(o.outA || V3(0, 0, -1), (a.outLen || o.outLen || 16) * U); via.push(pa); }
    if (b.d.y < -0.5) { pb = pb.clone().addScaledVector(o.outB || V3(0, 0, -1), (b.outLen || o.outLen || 16) * U); }
    const m = pa.clone().lerp(pb, 0.5); m.y = Math.max(pa.y, pb.y) + (o.h != null ? o.h : 4 + Math.min(12, 0.1 * pa.distanceTo(pb) / U)) * U;
    if (o.shift) m.add(o.shift);
    via.push(m); if (b.d.y < -0.5) via.push(pb);
    return H.wire(a, b, via, color, { la: a.d.y < -0.5 ? 3 : 7, lb: b.d.y < -0.5 ? 3 : 7, r: o.r || 0.65 });
  }

  // ---------------- the rig's wiring: controller ↔ breadboard driver, motor, encoder, 24 V supply, USB power
  let rigH = null, cubeH = null, wiresReady = false;
  function rebuildWires() {
    if (!has3D || !wiresReady) return;
    scene.updateMatrixWorld(true);
    rebuildRigWires(); rebuildCubeWires();
    tuneEnv(scene); renderer.shadowMap.needsUpdate = true;
  }
  const RIG_SIG = { esp32: { STEP: 'IO18', DIR: 'IO19', EN: 'IO23', VDD: 'V33', GND: 'GND', SDA: 'IO21', SCL: 'IO22' },
    uno: { STEP: 'D2', DIR: 'D5', EN: 'D8', VDD: 'V5', GND: 'GND1', SDA: 'SDA', SCL: 'SCL' },
    rpi: { STEP: 'GPIO18', DIR: 'GPIO23', EN: 'GPIO24', VDD: 'V33', GND: 'GND14', SDA: 'SDA', SCL: 'SCL' } };
  function rebuildRigWires() {
    if (rigH) rigH.dispose();
    const H = rigH = new Harness(rigParts.rig, 0.001).begin(), U = 0.001, yP = yTop + 0.013;
    const key = sim.roles.top, b = boards[key], S = RIG_SIG[key], bb = rigParts.bb;
    const C = n => { const e = ctrlPin(H, key, b, n); if (key === 'esp32') { e.out = H.dir(b, 0, 0, 1); e.outLen = ESP_PIN[n][0] ? 8 : 34; } return e; };
    const BB = (col, row) => pinEnd(H, bb, bbU(col), BB_ROWS[row], 'bb');
    const J = (a, z, c, o) => jumper(H, a, z, c, Object.assign({ outA: a.out }, o || {}));
    if (sim.cubeAct) { rigStationWires(H, key, b, C, BB, J); return; }
    // controller → driver (through the breadboard strips)
    J(C(S.EN), BB(1, 'h'), 'gray');
    J(C(S.STEP), BB(7, 'h'), 'yellow');
    J(C(S.DIR), BB(8, 'h'), 'green');
    J(C(S.VDD), BB(7, 'c'), 'red', { h: 9 });
    J(C(S.GND), BB(8, 'c'), 'black', { h: 7 });
    if (sim.P.driver !== 'TMC2209') {               // RESET tied to SLEEP, as on every A4988 / DRV8825 breadboard
      const q = c => H.pt(bb, bbU(c) - 22.9, 8.5, BB_ROWS.i - 17.8);
      const a = q(5), z = q(6);
      H.tube([a.clone().add(V3(0, -2 * U, 0)), a.clone().add(V3(0, 2.4 * U, 0)), z.clone().add(V3(0, 2.4 * U, 0)), z.clone().add(V3(0, -2 * U, 0))], 0.36, 'orange');
    }
    // motor: four leads from the JST connector on the motor into the driver's 1A 1B 2A 2B strips
    const nm = rigParts.nema, len = CS.MOTORS[sim.P.motor].len;
    const conn = H.pt(nm, 27.2, len - 8, 0);
    H.bundle([['black', 5], ['green', 6], ['red', 4], ['blue', 3]].map(([c, col], k) =>
      [{ p: H.pt(nm, 27.2, len - 8, -2.25 + k * 1.5), d: H.dir(nm, 1, 0, 0), kind: 'N' }, BB(col, 'c'), c]),
      [conn.clone().add(V3(0.012, -0.003, 0)), V3(0.05, yP + 0.012, -0.008), V3(0.08, yP + 0.0035, -0.03), V3(0.17, yP + 0.0035, -0.057),
        V3(0.205, yP + 0.006, -0.056), V3(0.216, yP + 0.026, -0.05)], { r: 0.62, sp: 1.3, la: 4, lb: 6 });
    // encoder: AS5600 header (VIN, GND, SCL, SDA) → breadboard 3V3/GND strips and the controller's I²C pins
    const asb = rigParts.asb, aE = i => pinEnd(H, asb, [6.35, 8.91, 11.41, 13.97, 16.5, 19.04][i], 15.22, 'up');
    const aTop = H.pt(asb, 0, 24, 6.35).y;
    const enc = [[aE(0), BB(7, 'a'), 'red'], [aE(2), BB(8, 'a'), 'black'], [aE(3), C(S.SCL), 'purple'], [aE(4), C(S.SDA), 'blue']];
    enc.forEach(([a, z, c], k) => {
      const dx = (k - 1.5) * 1.5 * U, via = [V3(0.006 + dx, aTop + 0.004, 0.014), V3(0.03 + dx, aTop - 0.012, 0.02), V3(0.036 + dx, yP + 0.03, 0.024), V3(0.055 + dx, yP + 0.006, 0.03 - k * 0.0015)];
      const last = z.d.y < -0.5 ? [z.p.clone().addScaledVector(z.d, 17 * U).add(z.out ? z.out.clone().multiplyScalar(16 * U) : V3(0, 0, -0.016)), z.p.clone().addScaledVector(z.d, 17 * U)]
        : [z.p.clone().addScaledVector(z.d, 26 * U).add(V3(-0.01, 0.006, 0))];
      if (z.d.y < -0.5) z.out = z.out || V3(0, 0, -1);
      H.wire(a, z, via.concat(z.d.y < -0.5 ? [last[0]] : last), c, { la: 4, lb: z.d.y < -0.5 ? 3 : 6, r: 0.62 });
    });
    // HC-05 Bluetooth (only with the Uno on top): VCC/GND from the logic strips, TXD → D0, RXD ← D1
    if (key === 'uno') {
      jumper(H, BB(7, 'b'), BB(15, 'h'), 'red', { h: 12 }); jumper(H, BB(8, 'b'), BB(14, 'h'), 'black', { h: 10 });
      jumper(H, BB(13, 'h'), C('D0'), 'brown', { h: 14 }); jumper(H, BB(12, 'h'), C('D1'), 'orange', { h: 12 });
    }
    // 24 V supply → VMOT / GND strips, with the 100 µF capacitor already on the breadboard
    const term = k => ({ p: V3(0.526, 0.031, k ? 0.1 : 0.074), d: V3(-1, 0, 0), kind: 'N' });   // +V and −V screws
    const post = (x, y) => V3(x, y, 0.0122);
    H.bundle([[term(0), BB(1, 'c'), 'red'], [term(1), BB(2, 'c'), 'black']],
      [V3(0.5, 0.016, 0.085), V3(0.45, 0.005, 0.045), V3(0.405, 0.008, 0.016), post(0.405, 0.45), post(0.405, 0.95), post(0.405, yTop - 0.03),
        V3(0.4, yTop + 0.003, 0.0125), V3(0.33, yTop + 0.0115, 0.0125), V3(0.284, yP + 0.003, -0.015), V3(0.262, yP + 0.003, -0.057),
        V3(0.214, yP + 0.003, -0.057), V3(0.2155, yP + 0.024, -0.05)], { r: 0.95, sp: 1.95, la: 6, lb: 6 });
    rigUsbAndMains(H, key, b, true);
    H.finish();
  }
  // reaction-wheel method: the board on the frame is only the ground station (USB power; HC-05 for the Uno)
  function rigStationWires(H, key, b, C, BB, J) {
    if (key === 'uno') {
      const S = RIG_SIG.uno;
      J(C(S.VDD), BB(7, 'c'), 'red', { h: 9 }); J(C(S.GND), BB(8, 'c'), 'black', { h: 7 });
      jumper(H, BB(7, 'b'), BB(15, 'h'), 'red', { h: 12 }); jumper(H, BB(8, 'b'), BB(14, 'h'), 'black', { h: 10 });
      jumper(H, BB(13, 'h'), C('D0'), 'brown', { h: 14 }); jumper(H, BB(12, 'h'), C('D1'), 'orange', { h: 12 });
    }
    rigUsbAndMains(H, key, b, false);
    H.finish();
  }
  function rigUsbAndMains(H, key, b, psu) {
    const yP = yTop + 0.013;
    // USB power for the controller, from a 5 V charger on the power strip, up the same post
    const port = usbPort(H, b, key === 'rpi' ? 'rpiC' : key), cs = H.usb(port, port.type);
    const start = { esp32: [V3(0.19, yP + 0.018, 0.026), V3(0.235, yP + 0.004, 0.05), V3(0.272, yP + 0.004, 0.054)],
      uno: [V3(0.04, yP + 0.006, -0.008), V3(0.062, yP + 0.003, -0.054), V3(0.2, yP + 0.003, -0.0585), V3(0.272, yP + 0.003, -0.0585)],
      rpi: [V3(0.095, yP - 0.012, 0.09), V3(0.2, yP - 0.016, 0.072), V3(0.27, yP - 0.006, 0.05)] }[key];
    const charger = { p: V3(0.553, 0.058, 0.33), d: V3(-1, 0, 0), side: V3(0, 0, 1) }, cc = H.usb(charger, 'A');
    H.wire(cs, cc, start.concat([V3(0.29, yTop + 0.002, 0.02), V3(0.36, yTop + 0.004, 0.0145), V3(0.396, yTop - 0.025, 0.0145),
      V3(0.396, 0.9, 0.0145), V3(0.396, 0.35, 0.0145), V3(0.4, 0.02, 0.03), V3(0.45, 0.004, 0.2), V3(0.5, 0.004, 0.31)]), 'cable', { r: 1.75, la: 8, lb: 8 });
    for (const y of [0.25, 0.65, 1.05]) H.tie(V3(0.4, y, 0.0005), Y_UP, 17.5);
    for (const x of [0.33, 0.37]) H.tie(V3(x, yTop, 0.0005), V3(1, 0, 0), 15.5);
    // mains: supply and power strip cords
    if (psu) H.wire({ p: V3(0.526, 0.031, 0.132), d: V3(-1, 0, 0), kind: 'N' }, H.usb({ p: V3(0.63, 0.038, 0.33), d: V3(0, 1, 0), side: V3(1, 0, 0) }, 'AC'),
      [V3(0.5, 0.01, 0.15), V3(0.55, 0.004, 0.24), V3(0.63, 0.006, 0.3)], 'cord', { r: 2.4, la: 8, lb: 6 });
    H.wire({ p: V3(0.792, 0.019, 0.33), d: V3(1, 0, 0), kind: 'N' }, H.usb({ p: V3(2.588, 0.32, 0.62), d: V3(-1, 0, 0), side: V3(0, 0, 1) }, 'AC'),
      [V3(0.9, 0.004, 0.36), V3(1.6, 0.004, 0.5), V3(2.5, 0.004, 0.6), V3(2.57, 0.08, 0.62)], 'cord', { r: 2.6, la: 10, lb: 6 });
  }

  // ---------------- reaction wheel or servo on top of the CubeSat (assembly frame, mm; top panel outer face at Y 99.45)
  // A printed deck covers the open top frame. Wheel: the NEMA17 stands on four printed pillars, shaft up, with the
  // flywheel on the shaft; an AS5600 under the motor reads a magnet on the rear shaft; the driver sits on a perfboard
  // carrier on the −X side. Servo: an MG996R stands in a printed cradle with its output shaft on the spin axis and a
  // brass dumbbell on the horn; the carrier holds a 6 V UBEC and the servo's 3-pin header instead. Either way a yoke over
  // the top carries the sling stud on the spin axis, and the magnetometer moves to a printed pedestal under the cube,
  // as far as possible from the motor's magnet.
  const RW = { deck: 102.45, rear: 110.45, cross: 184.45, tip: 212.45 };
  // where each satellite's top and bottom faces are, and what the wheel deck has to make room for
  const SAT_GEO = {
    '2u': { top: 99.45, bot: -99.45, rod: 41, notch: false, slot: [-40, -14, -31, -2], padX: 0, carZ: -19 },
    ardusat: { top: 49.2, bot: -49.2, rod: 36, notch: true, slot: [-21, -11, -13, -1], padX: 18.5, liftMax: 22, carZ: -12 }
  };
  const geo = () => SAT_GEO[satKey];
  function buildWheelTop(asm, G, P) {
    const g = new THREE.Group(); g.position.y = G.top - 99.45; asm.add(g); P.rwTop = g;
    const sh = new THREE.Shape();                        // deck outline; on ArduSat the corners give way to the rail feet
    const outline = G.notch ? [[-41, -47], [41, -47], [41, -41], [47, -41], [47, 41], [41, 41], [41, 47], [-41, 47], [-41, 41], [-47, 41], [-47, -41], [-41, -41]]
      : [[-47, -47], [47, -47], [47, 47], [-47, 47]];
    outline.forEach(([x, z], i) => i ? sh.lineTo(x, z) : sh.moveTo(x, z)); sh.closePath();
    const hole = (x0, z0, x1, z1) => { const h = new THREE.Path(); h.moveTo(x0, z0); h.lineTo(x0, z1); h.lineTo(x1, z1); h.lineTo(x1, z0); h.lineTo(x0, z0); sh.holes.push(h); };
    hole(-9, 4, 9, 12);                                  // under the encoder header
    hole(...G.slot);                                     // harness slot (under the driver carrier on the 2U, between the top bars on ArduSat)
    const dg = new THREE.ExtrudeGeometry(sh, { depth: 3, bevelEnabled: false }); dg.rotateX(Math.PI / 2); dg.translate(0, RW.deck, 0);
    g.add(new THREE.Mesh(dg, mats.plate));
    const rwOnly = new THREE.Group(); g.add(rwOnly); P.rwOnly = rwOnly;                       // parts of the wheel only
    for (const [x, z] of [[17.15, 17.15], [-17.15, 17.15], [17.15, -17.15], [-17.15, -17.15]]) at(box(8, 8, 8, mats.pla), x, RW.deck + 4, z, rwOnly);
    // encoder on the deck, header through the hole, chip under the rear-shaft magnet
    const enc = buildAs5600(true); enc.position.set(0, RW.deck, 1.525); rwOnly.add(enc); P.encRW = enc;
    const rear = new THREE.Group(); rwOnly.add(rear); P.rwRear = rear;
    at(cyl(2.5, 2.5, 1.6, mats.steel, 14), 0, RW.rear - 0.8, 0, rear);
    at(box(1.2, 0.3, 5.6, mats.white), 0, -1.4, 0, at(cyl(3, 3, 2.5, mats.red, 20), 0, RW.rear - 1.6 - 1.25, 0, rear));   // diametric magnet
    const mount = new THREE.Group(); rwOnly.add(mount); P.wheelMount = mount;
    // Ø70 × 8 mm steel flywheel on a clamping hub, bolt heads and a paint mark so its turning shows
    const fly = new THREE.Group(); rwOnly.add(fly); P.flywheel = fly;
    at(cyl(2.5, 2.5, 17, mats.steel, 14), 0, 7.5, 0, fly);
    at(cyl(8, 8, 12, mats.steel, 24), 0, 8, 0, fly);
    at(cyl(35, 35, 8, mats.steel, 64), 0, 10, 0, fly);
    at(cyl(31, 31, 0.4, mats.alu, 64), 0, 14.2, 0, fly);
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; at(cyl(2.3, 2.3, 1.8, mats.black, 6), 25 * Math.cos(a), 15, 25 * Math.sin(a), fly); }
    at(box(20, 0.6, 3.2, mats.red), 21, 14.5, 0, fly);
    at(box(4, 3, 3, mats.black), 9, 4, 0, fly);                               // grub screw boss on the hub collar
    // yoke over the wheel: four rods and a cross carrying the sling stud on the spin axis
    const R = G.rod;
    for (const [x, z] of [[R, R], [-R, R], [R, -R], [-R, -R]]) {
      at(cyl(2.5, 2.5, RW.cross - 2 - RW.deck, mats.alu, 12), x, (RW.cross - 2 + RW.deck) / 2, z, g);
      at(cyl(4.2, 4.2, 3, mats.steel, 6), x, RW.deck + 1.5, z, g); at(cyl(4.2, 4.2, 3, mats.steel, 6), x, RW.cross + 3.5, z, g);
    }
    for (const a of [Math.PI / 4, -Math.PI / 4]) at(box(2 * (R * Math.SQRT2 + 5), 4, 10, mats.alu), 0, RW.cross, 0, g).rotation.y = a;
    at(cyl(6.5, 6.5, 4, mats.steel, 6), 0, RW.cross + 4, 0, g);
    at(cyl(3.5, 3.5, 24, mats.steel, 16), 0, RW.tip - 14, 0, g);
    at(cyl(2.6, 2.2, 6, mats.steel, 16), 0, RW.tip, 0, g);
    // a perfboard carrier (u along X, v along Z) on nylon stand-offs. Wheel: stepper driver, 100 µF on VMOT, JST-XH
    // socket for the motor cable. Servo: 6 V / 3 A UBEC from the pack, 470 µF across its output, 3-pin servo header.
    const car = new THREE.Group(); car.userData.size = [20, 36]; car.position.set(-36, RW.deck + 4, G.carZ); g.add(car); P.carrier = car;
    for (const [u, v] of [[2.5, 2.5], [17.5, 2.5], [2.5, 33.5], [17.5, 33.5]]) at(cyl(1.7, 1.7, 4, mats.white, 10), u - 10, -2, v - 18, car);
    const carRW = new THREE.Group(); carRW.userData.size = [20, 36]; car.add(carRW); P.carRW = carRW;
    carRW.add(pcb(20, 36, '#245e34', 'WHEEL DRV', 41));
    for (const u of [3.65, 16.35]) put(carRW, 'PinSocket_1x08_P2.54mm_Vertical', u, 19, 0);
    put(carRW, 'CP_Radial_D8.0mm_P3.50mm', 10, 32, 0);
    onBoard(box(9.9, 7, 5.75, M2('#f3efe2')), carRW, 7.5, 3, 1.6 + 3.5);
    onBoard(box(8.2, 0.3, 3.4, mats.black), carRW, 7.5, 3.3, 1.6 + 7.02);
    const dh = new THREE.Group(); dh.position.set(0, 1.6 + 7 + 2.54, 1); carRW.add(dh); P.drvRW = dh;
    const carSV = new THREE.Group(); carSV.userData.size = [20, 36]; car.add(carSV); P.carSV = carSV;
    carSV.add(pcb(20, 36, '#245e34', 'SERVO 6V', 43));
    onBoard(buildUbec(), carSV, 9, 12.5, 1.6);
    put(carSV, 'CP_Radial_D8.0mm_P3.50mm', 14.5, 30.5, 0, { s: 1.25 });
    onBoard(buildServoHeader(), carSV, 4, 31, 1.6);
    shade(g);
    P.svOnly = buildServoTop(g, G, P);
    // magnetometer pedestal under the bottom face (2U panel outer face at Y −99.45), on a solid bar of the frame
    const bot = new THREE.Group(); bot.position.set(G.padX, G.bot + 99.45, 0); asm.add(bot); P.rwBot = bot;
    at(box(5, 34, 8, mats.plate), 28, -116.45, -12, bot);
    at(box(32, 3, 24, mats.plate), 16, -134.95, -12, bot);
    for (const [x, z] of [[5, -18.4], [19, -18.4], [5, -5.6], [19, -5.6]]) at(cyl(1.6, 1.6, 4, mats.white, 10), x, -131.45, z, bot);
    shade(bot);
    return g;
  }

  // ---------------- servo method: MG996R in a printed cradle, shaft on the spin axis, brass dumbbell on the horn
  // MG996R (datasheet 40.7 × 19.7 × 42.9 mm): servo frame X along the case, origin on the output shaft, Y up from the
  // case bottom. Ears 2.5 mm thick, 26.5 mm up, 54 mm tip to tip; the lead leaves the far end near the bottom.
  const SVG = { x0: -10.2, x1: 30.5, w: 19.7, ear: 26.5, earL: 54, top: 36.5, spline: 42.9, base: 2 };
  const svY = () => RW.deck + SVG.base;                                  // case bottom on the cradle's base plate
  function servoLabel() {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 230; const g = cv.getContext('2d');
    g.fillStyle = '#1b1c20'; g.fillRect(0, 0, 512, 230);
    g.fillStyle = '#e8e8e4'; g.font = '700 76px "Chakra Petch", sans-serif'; g.fillText('MG996R', 30, 98);
    g.font = '500 34px "IBM Plex Sans Thai", sans-serif'; g.fillText('METAL GEAR  11 kgf·cm @ 6 V', 30, 160);
    g.fillRect(30, 182, 452, 3);
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
  }
  function buildServo() {
    const g = new THREE.Group(), cx = (SVG.x0 + SVG.x1) / 2, L = SVG.x1 - SVG.x0, case_ = M2('#141518');
    at(box(L, SVG.top, SVG.w, case_), cx, SVG.top / 2, 0, g);
    at(box(SVG.earL, 2.5, SVG.w - 1.5, case_), cx, SVG.ear + 1.25, 0, g);                       // mounting ears
    for (const x of [cx - 24.4, cx + 24.4]) for (const z of [-5, 5]) at(cyl(1.6, 1.6, 2.7, mats.white, 10), x, SVG.ear + 1.25, z, g);   // holes show the cradle
    at(cyl(6.5, 6.5, 3, case_, 28), 0, SVG.top + 1.5, 0, g);                                  // output boss
    at(cyl(5.2, 5.2, 1.4, case_, 24), 9.5, SVG.top + 0.7, 0, g);                               // gear dome
    at(cyl(2.95, 2.95, SVG.spline - SVG.top - 3, mats.brass, 25), 0, (SVG.spline + SVG.top + 3) / 2, 0, g);   // 25-tooth spline
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(30, 13.5), servoLabel()); at(lab, cx + 1, 15, SVG.w / 2 + 0.05, g);
    at(box(3, 4, 7, case_), SVG.x1 + 1.5, 4, 0, g);                                           // cable gland
    return shade(g);
  }
  function buildServoTop(g, G, P) {
    const sv = new THREE.Group(); g.add(sv);
    const y0 = svY(), cx = (SVG.x0 + SVG.x1) / 2;
    // printed cradle: base plate and two posts under the ears (the one at the lead end split for the lead), M3 screws
    at(box(SVG.earL + 4, SVG.base, SVG.w + 6, mats.pla), cx, RW.deck + SVG.base / 2, 0, sv);
    const postH = SVG.ear + SVG.base;
    for (const x of [cx - 24.4, cx + 24.4]) {
      if (x > cx) for (const z of [-6.925, 6.925]) at(box(7, postH, 5.85, mats.pla), x, RW.deck + postH / 2, z, sv);
      else at(box(7, postH, SVG.w, mats.pla), x, RW.deck + postH / 2, 0, sv);
      for (const z of [-5, 5]) at(cyl(2.7, 2.7, 1.8, mats.steel, 6), x, y0 + SVG.ear + 2.5 + 0.9, z, sv);
    }
    const servo = buildServo(); servo.position.y = y0; sv.add(servo); P.servo = servo;
    // horn, aluminium bar and the two brass weights turn together
    const arm = new THREE.Group(); arm.position.y = y0 + SVG.spline; sv.add(arm); P.svArm = arm;
    const R = CS.ARM[G === SAT_GEO.ardusat ? 'ardusat' : '2u'] * 1000, Lb = 2 * R + 24;
    at(cyl(4.5, 4.5, 5.4, mats.white, 20), 0, -0.7, 0, arm);                                  // horn hub over the spline
    at(cyl(10.5, 10.5, 2.5, mats.white, 32), 0, 0.75, 0, arm);                                 // round horn
    at(box(Lb, 4, 12, mats.alu), 0, 4, 0, arm);                                                // 12 × 4 mm bar
    for (const x of [-8, 0, 8]) at(cyl(2.7, 2.7, 1.6, mats.steel, 6), x, 6.8, 0, arm);
    at(box(14, 0.4, 3, mats.red), R - 22, 6.2, 0, arm);                                        // paint mark: which end is which
    const ws = [];
    for (const x of [-R, R]) {
      const w = new THREE.Group(); w.position.set(x, 6, 0); arm.add(w); ws.push(w);
      at(cyl(12, 12, 1, mats.brass, 36), 0, 0.5, 0, w).userData.wt = true;                     // scaled to the weight's height
      at(cyl(2.7, 2.7, 1.8, mats.steel, 6), 0, 1.9, 0, w).userData.cap = true;
    }
    P.svWeights = ws;
    shade(sv);
    return sv;
  }
  // brass cylinders Ø24 mm: height from the mass (8.5 g/cm³)
  function armWeights3D() {
    const P = satParts[satKey]; if (!P || !P.svWeights) return;
    const h = sim.P.armMass / (8500 * Math.PI * 0.012 * 0.012) * 1000;
    for (const w of P.svWeights) w.children.forEach(o => {
      if (o.userData.wt) { o.scale.y = h; o.position.y = h / 2; }
      if (o.userData.cap) o.position.y = h + 0.9;
    });
  }
  function buildUbec() {                             // 6 V / 3 A switching BEC in blue heat-shrink, 24 × 17 × 7 mm
    const g = new THREE.Group();
    at(box(17, 7, 24, M2('#2051b5')), 0, 3.5, 0, g);
    at(box(13, 0.2, 9, M2('#e9e9e4')), 0, 7.05, -3, g);
    return shade(g);
  }
  function buildServoHeader() {                      // 3-pin 2.54 mm header along v: signal, +6 V, GND
    const g = new THREE.Group();
    at(box(2.54, 2.5, 7.62, mats.black), 0, 1.25, 0, g);
    for (const z of [-2.54, 0, 2.54]) at(box(0.64, 8.5, 0.64, mats.tin), 0, 2.5 + 1.25, z, g);
    return shade(g);
  }

  // ---------------- mounts and small modules used by the wiring
  function buildBreadboard() {                       // Fritzing 170-point mini breadboard, 45.8 × 35.6 × 8.5 mm
    const tex = boardTex('bb'), g = new THREE.Group(); g.userData.size = [45.8, 35.6]; g.userData.tex = tex; g.userData.top = 8.5;
    const side = M2('#e9e9e6'), top = tex ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 }) : side;
    at(box(45.8, 8.5, 35.6, [side, side, top, M2('#c9c9c5'), side, side]), 0, 4.25, 0, g);
    return shade(g);
  }
  function buildHc05() {                             // HC-05 standing in the breadboard on its right-angle header
    const g = new THREE.Group(), board = texBoard('hc05', 'HC-05', { base: '#1b6fb3' });
    board.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(0, -1, 0), V3(0, 0, 1), V3(-1, 0, 0)));
    board.position.set(0, 2.54 + 18.1, 0); g.add(board);
    at(box(15.3, 2.54, 2.54, mats.black), -0.17, 1.27, 0.8, g);
    return shade(g);
  }
  function standoffs(g, holes, h) {                  // brass hex stand-offs under a board's mounting holes
    const [w, d] = g.userData.size;
    for (const [u, v] of holes) at(cyl(2.6, 2.6, h, mats.brass, 6), u - w / 2, -h / 2, v - d / 2, g);
    g.userData.lift = h;
  }

  // ---------------- the CubeSat harness (assembly frame, mm)
  // 2S pack → switch → INA219 shunt → LM2596 → 5 V to hub and OBC; one I²C loom spliced to MPU-6050, INA219 and
  // HMC5883L; four photodiodes and the DS18B20 to the hub; hub ↔ OBC by USB (or UART for the ESP32 OBC); camera FFC.
  const HUB_SIG = {
    uno: { SDA: 'SDA', SCL: 'SCL', VCC: 'V33', GND: 'GND_T', V5: 'V5', G5: 'GND1', GS: 'GND2', DS: 'D4', SUN: ['A0', 'A1', 'A2', 'A3'], TX: 'D1', RX: 'D0' },
    esp32: { SDA: 'IO21', SCL: 'IO22', VCC: 'V33', GND: 'GND', V5: 'V5', G5: 'GND_T', GS: 'GND_B', DS: 'IO4', SUN: ['IO32', 'IO33', 'IO34', 'IO35'] } };
  function rebuildCubeWires() {
    if (cubeH) cubeH.dispose();
    const H = cubeH = new Harness(asm, 1).begin(), ro = sim.roles, hubK = ro.hub, obcK = ro.obc, hub = boards[hubK], obc = boards[obcK];
    const HS = HUB_SIG[hubK];
    const P = (k, n) => { const b = boards[k], e = ctrlPin(H, k, b, n); if (k === 'esp32') e.out = H.dir(b, 0, 0, ESP_PIN[n][0] ? 1 : -1); return e; };
    if (satKey === 'ardusat') { cubeWiresArdusat(H, P); H.finish(); return; }
    const W = (a, b, via, c, o) => H.wire(a, b, via, c, Object.assign({ r: 0.7 }, o || {}));
    const endDown = e => e.d.y < -0.5;
    // approach point above a plug (or out from under a raised board for downward pins)
    const near = (e, up, out) => endDown(e) ? e.p.clone().addScaledVector(e.d, 17).addScaledVector(e.out || V3(1, 0, 0), out || 16)
      : e.p.clone().addScaledVector(e.d, PLUG_LEN[e.kind] + (up || 10));
    const lead = e => endDown(e) ? 3 : 6;
    const solder = (g, x, y, z, dx, dy, dz) => ({ p: H.pt(g, x, y, z), d: H.dir(g, dx, dy, dz), kind: 'S' });
    const term = (g, u, v) => { const [w, d] = g.userData.size; return { p: H.pt(g, u - w / 2, 4.6, v - d / 2), d: H.dir(g, 0, 0, -1), kind: 'N' }; };
    const pad = (g, u, v) => pinEnd(H, g, u, v, 'pad');
    const hdr = (g, u, v) => pinEnd(H, g, u, v, 'up');
    // --- power
    const bat = rigParts.battery, buck = rigParts.buck, ina = rigParts.ina, sw = rigParts.sw;
    const Ap = solder(bat, -10.6, 12, -39.6, 0, 0, -1), Am = solder(bat, -10.6, 12, 39.6, 0, 0, 1);
    const Bp = solder(bat, 10.6, 12, 39.6, 0, 0, 1), Bm = solder(bat, 10.6, 12, -39.6, 0, 0, -1);
    W(Am, Bp, [V3(-6, -76, 45), V3(6, -76, 45)], 'red', { r: 0.9, la: 3, lb: 3 });
    const sw1 = solder(sw, -3.2, 2.2, -2, -1, 0, 0), sw2 = solder(sw, -3.2, 2.2, 2, -1, 0, 0);
    W(Ap, sw1, [V3(-10.6, -82, -45), V3(10, -87, -46), V3(26, -88.5, -40)], 'red', { r: 0.9, la: 3, lb: 3 });
    W(sw2, term(ina, 14.33, 0.25), [V3(27, -87, -24), V3(21.5, -80, -4), V3(20, -84, 9)], 'red', { r: 0.9, la: 3, lb: 3 });
    W(term(ina, 10.93, 0.25), pad(buck, 1.4, 1.4), [V3(20.5, -80, 20), V3(16, -78, 44), V3(-20, -80, 45), V3(-40, -82, 31)], 'red', { r: 0.9, la: 3, lb: 6 });
    W(Bm, pad(buck, 1.4, 21.4), [V3(10.6, -83, -46), V3(-22, -80, -44), V3(-33, -76, -26), V3(-32, -76, 12)], 'black', { r: 0.9, la: 3, lb: 6 });
    // 5 V rail: up the west side through the adaptor plates' side openings
    const o5 = pad(buck, 46.5, 1.4), g5 = pad(buck, 46.5, 21.4);
    const hub5 = P(hubK, HS.V5), hubG = P(hubK, HS.G5);
    const obc5 = obcK === 'rpi' ? P('rpi', 'V5') : P('esp32', 'V5'), obcG = obcK === 'rpi' ? P('rpi', 'GND') : P('esp32', 'GND_T');
    const westUp = (k, y) => V3(-34 + k * 1.8, y, 2 + k * 1.8);
    W(o5, hub5, [V3(-42, -80, -30), westUp(0, -72), westUp(0, -50), near(hub5, 16, 14)], 'red', { r: 0.8, lb: lead(hub5) });
    W(g5, hubG, [V3(-24, -80, -30), westUp(1, -72), westUp(1, -50), near(hubG, 14, 14)], 'black', { r: 0.8, lb: lead(hubG) });
    W(o5, obc5, [V3(-42.5, -78, -31), westUp(2, -70), westUp(2, 0), westUp(2, 18), near(obc5, 12, 14)], 'red', { r: 0.8, la: 8, lb: lead(obc5) });
    W(g5, obcG, [V3(-23.5, -78, -31), westUp(3, -70), westUp(3, 0), westUp(3, 18), near(obcG, 12, 14)], 'black', { r: 0.8, la: 8, lb: lead(obcG) });
    // --- I²C loom: hub → heat-shrunk splice → MPU-6050, INA219 and HMC5883L
    const sp = hubK === 'uno' ? V3(-34, -34, 24) : V3(31, -30, -16);
    const spD = V3(0, 1, 0);
    H.cyl(sp.clone().addScaledVector(spD, -8), spD, 3.0, 3.0, 16, 'sleeve', 14);
    const loom = [['VCC', 'red'], ['GND', 'black'], ['SDA', 'blue'], ['SCL', 'yellow']];
    loom.forEach(([n, c], k) => {
      const e = P(hubK, HS[n]), q = sp.clone().add(V3((k - 1.5) * 1.3, -10, 0));
      W(e, { p: q, d: V3(0, 1, 0), kind: 'N' }, [near(e, 12, 14), e.p.clone().lerp(q, 0.5).add(V3(0, endDown(e) ? -4 : 18, 0))], c, { la: lead(e), lb: 0 });
    });
    const branch = (pins, via, dn) => pins.forEach(([e, c], k) => {
      const s = { p: sp.clone().add(V3((k - 1.5) * 1.3, dn ? -9 : 8, dn ? 1.4 : 0)), d: V3(0, dn ? -1 : 1, 0), kind: 'N' };
      W(s, e, via.map(v => v.clone().add(V3((k - 1.5) * 1.4, 0, (k - 1.5) * 0.6))).concat([near(e, 12)]), c, { la: 4, lb: 6 });
    });
    const imu = rigParts.imu, mag = rigParts.mag;
    const dn = (g, u, v) => Object.assign(pinEnd(H, g, u, v, 'down'), { out: V3(0, 0, 0) });
    branch([[dn(imu, 1.28, 1.27), 'red'], [dn(imu, 1.28, 3.81), 'black'], [dn(imu, 1.28, 8.89), 'blue'], [dn(imu, 1.28, 6.35), 'yellow']],
      hubK === 'uno' ? [V3(-30, -22, 18), V3(-12, -4, 14), V3(4, 16, 13)] : [V3(26, -18, -6), V3(14, -4, 6), V3(8, 16, 11)]);
    branch([[hdr(ina, 6.41, 17.78), 'red'], [hdr(ina, 8.94, 17.78), 'black'], [hdr(ina, 14.03, 17.78), 'blue'], [hdr(ina, 11.47, 17.78), 'yellow']],
      hubK === 'uno' ? [V3(-36, -52, 18), V3(-33, -66, 3), V3(-10, -74, 30), V3(30, -76, 30)] : [V3(32, -52, -8), V3(32, -65, -2), V3(42, -74, 6)], true);
    if (!sim.cubeAct) branch([[hdr(mag, 15.24, 16.65), 'red'], [hdr(mag, 12.68, 16.65), 'black'], [hdr(mag, 7.61, 16.65), 'blue'], [hdr(mag, 5.10, 16.65), 'yellow']],
      [hubK === 'uno' ? V3(-36, -20, 6) : V3(30, -18, -26), V3(-4, -4, -36), V3(-4, 19, -41), V3(-6, 52, -46), V3(-10, 84, -24), V3(-12, 98, -20), V3(-14, 108, -24)]);
    // --- photodiodes: signal + ground pair from each face, grounds joined at a second splice
    const gsp = hubK === 'uno' ? V3(30, -40, -8) : V3(-30, -36, -8), gHub = P(hubK, HS.GS);
    H.cyl(gsp.clone().add(V3(0, -6, 0)), Y_UP, 2.6, 2.6, 12, 'sleeve', 12);
    W({ p: gsp.clone().add(V3(0, -7, 0)), d: V3(0, -1, 0), kind: 'N' }, gHub, [near(gHub, 12, 14)], 'black', { la: 6, lb: lead(gHub) });
    sunFaces.forEach((s, i) => {
      const a = solder(s, -1.5, 0, 3.5, 0, -1, 0), g = solder(s, 1.5, 0, 3.5, 0, -1, 0), e = P(hubK, HS.SUN[i]);
      const inward = H.dir(s, 0, -1, 0), c0 = H.pt(s, 0, -12, 3).clone();
      const via = [c0, c0.clone().add(V3(0, -22, 0)).addScaledVector(inward, 8)];
      W(a, e, via.concat([near(e, 14, 14)]), 'white', { la: 3, lb: lead(e) });
      W(g, { p: gsp.clone().add(V3((i - 1.5) * 1.2, 6, 0)), d: Y_UP, kind: 'N' }, via.map(v => v.clone().add(V3(0.9, 0.4, 0.9))).concat([gsp.clone().add(V3((i - 1.5) * 1.2, 14, 0))]), 'black', { la: 3, lb: 2 });
    });
    // --- DS18B20 on the cells: GND to the ground splice, DQ to the hub, VDD to the loom splice
    const ds = rigParts.ds, dsE = x => solder(ds, x, 0.3, 0.54, 0, -1, 0), dq = P(hubK, HS.DS);
    W(dsE(-1.27), { p: gsp.clone().add(V3(2.5, 6, 1.5)), d: Y_UP, kind: 'N' }, [H.pt(ds, -1.27, -10, 0.5).add(V3(0, 4, 0)), gsp.clone().add(V3(2, 16, 4))], 'black', { la: 3, lb: 2 });
    W(dsE(0), dq, [H.pt(ds, 0, -10, 0.5).add(V3(0, 5, 0)), near(dq, 16, 14)], 'yellow', { la: 3, lb: lead(dq) });
    W(dsE(1.27), { p: sp.clone().add(V3(2.6, -9, 1.6)), d: V3(0, 1, 0), kind: 'N' }, [H.pt(ds, 1.27, -10, 0.5).add(V3(0, 6, 0)), sp.clone().add(V3(4, -20, 6))], 'red', { la: 3, lb: 1 });
    // --- hub ↔ OBC
    if (obcK === 'rpi') {
      const start = H.usb(usbPort(H, obc, 'rpiA'), 'A', V3(0, -1, 0));
      const hp = usbPort(H, hub, hubK), hs = H.usb(hp, hp.type, V3(0, 1, 0));
      W(start, hs, [start.p.clone().add(V3(0, -14, -2)), V3(start.p.x, -6, -47), V3(-8, -26, -40), V3(-14, -30, hs.p.z - 14), hs.p.clone().add(V3(0, 16, -4))], 'cable', { r: 1.75, la: 4, lb: 6 });
    } else {
      [['TX', 'IO16', 'green'], ['RX', 'IO17', 'orange']].forEach(([u, e2, c]) => {
        const a = P(hubK, HS[u]), z = P('esp32', e2); jumper(H, a, z, c, { outB: z.out, h: 20 });
      });
    }
    // --- Pi camera: 15-way FFC from the camera board down into the Pi's CSI socket
    if (obcK === 'rpi') {
      const cam = rigParts.piCam, p0 = H.pt(cam, 0, -1.3, 13.4), d0 = H.dir(cam, 0, 0, 1), w0 = H.dir(cam, 1, 0, 0);
      const csi = H.pt(obc, 47.4 - 42.5, 7.2, 45.2 - 28), w1 = H.dir(obc, 0, 0, 1);
      const pts = [p0, p0.clone().addScaledVector(d0, 8), p0.clone().addScaledVector(d0, 16).add(V3(-2, -8, 0)), V3(30, 52, 18), V3(csi.x + 2, csi.y + 18, csi.z + 4), csi.clone().add(V3(0, 9, 0)), csi];
      H.ribbon(pts, w0, w1, 16, 'ffc');
      H.block(p0, d0, 16, 9, 0.5, 'stiff', w0); H.block(csi.clone().add(V3(0, 9, 0)), V3(0, -1, 0), 16, 9, 0.5, 'stiff', w1);
    }
    // --- wheel or servo on top: carrier on the deck (driver, or UBEC + servo header), encoder under the wheel motor,
    // magnetometer on its pedestal
    if (sim.cubeAct) {
      const car = rigParts.carrier, stepK = obcK === 'esp32' ? 'esp32' : hubK;
      const RS = stepK === 'uno' ? { STEP: 'D2', DIR: 'D5', EN: 'D8', VDD: 'IOREF', SIG: 'D9' } : { STEP: 'IO18', DIR: 'IO19', EN: 'IO23', VDD: 'V33', SIG: 'IO18' };
      const col = (k, y) => V3(-36.25 + (k % 2) * 1.5, y, -4 - Math.floor(k / 2) * 1.7);     // harness column up the west side
      const upCol = (k, y0) => [col(k, 0), col(k, 40), col(k, 70), col(k, 93)].filter(q => q.y > y0 + 5);
      const cpad = k => { const c = col(k, 0); return { p: H.pt(car, c.x + 36, 0, c.z + 19), d: H.dir(car, 0, -1, 0), kind: 'S' }; };
      // VMOT (or the UBEC input) and GND straight from the pack (after the switch and the INA219 shunt): second wires on
      // the buck's input pads. The UBEC's output ground is its input ground, so the servo shares the boards' ground.
      const vm = pad(buck, 2.8, 1.4), vg = pad(buck, 2.8, 21.4);
      W(vm, cpad(0), [vm.p.clone().add(V3(0, 9, 0)), V3(-39, -77, 9), col(0, -72), col(0, -36)].concat(upCol(0, -36)), 'red', { r: 0.8, la: 3, lb: 3 });
      W(vg, cpad(1), [vg.p.clone().add(V3(0, 9, 0)), V3(-31, -77, 7), col(1, -72), col(1, -36)].concat(upCol(1, -36)), 'black', { r: 0.8, la: 3, lb: 3 });
      // STEP, DIR, EN and the driver's logic supply from the board that runs the wheel; for the servo only its signal
      const yj = stepK === obcK ? 56 : stepK === 'uno' ? -28 : -30;
      (sim.rw ? [['STEP', 'yellow'], ['DIR', 'green'], ['EN', 'gray'], ['VDD', 'orange']] : [['SIG', 'orange']]).forEach(([n, c], i) => {
        const k = i + 2, tap = n === 'VDD' && stepK === 'esp32' && hubK === 'esp32';   // the hub's 3V3 pin already feeds the I²C loom
        const a = tap ? { p: sp.clone().add(V3(2.8, 8, -1.8)), d: Y_UP, kind: 'N' } : P(stepK, RS[n]);
        let via;
        if (tap) via = [a.p.clone().add(V3(0, 8, 0)), col(k, -22)].concat(upCol(k, -22));
        else { const n0 = near(a, 12, 14); via = [n0].concat(endDown(a) ? [V3(n0.x, yj, n0.z)] : [], [col(k, yj)], upCol(k, yj)); }
        W(a, cpad(k), via, c, { la: tap ? 3 : lead(a), lb: 3 });
      });
      for (const y of [48, 82]) H.tie(V3(-35.5, y, -5.7), Y_UP, sim.rw ? 3.4 : 2.4);
      // wheel encoder (AS5600, I²C 0x36): down through the deck and the top frame, onto the I²C splice
      const enc = rigParts.encRW, eP = i => pinEnd(H, enc, [6.35, 8.89, 11.43, 13.97, 16.51, 19.05][i], 15.22, 'down');
      const up = k => ({ p: sp.clone().add(V3((k - 1.5) * 1.3, 8, 0)), d: Y_UP, kind: 'N' });
      const dnT = k => ({ p: sp.clone().add(V3((k - 1.5) * 1.3, -9, 1.4)), d: V3(0, -1, 0), kind: 'N' });
      if (sim.rw) [[eP(0), 'red'], [eP(2), 'black'], [eP(4), 'blue'], [eP(3), 'yellow']].forEach(([e, c], k) => {
        const o = (k - 1.5) * 1.4, sh = v => v.add(V3(o, 0, (k - 1.5) * 0.6));
        const via = [hubK === 'uno' ? V3(-36, -20, 6) : V3(30, -18, -26), V3(-4, -4, -36), V3(-4, 19, -41), V3(-6, 52, -44), V3(-4, 70, -12)].map(sh);
        via.push(e.p.clone().addScaledVector(e.d, 28));
        W(up(k), e, via, c, { la: 4, lb: 6 });
      });
      // magnetometer on the pedestal: down the east side and out through the bottom frame's side opening
      [[hdr(mag, 15.24, 16.65), 'red'], [hdr(mag, 12.68, 16.65), 'black'], [hdr(mag, 7.61, 16.65), 'blue'], [hdr(mag, 5.10, 16.65), 'yellow']].forEach(([e, c], k) => {
        const o = (k - 1.5) * 1.5, top = e.p.clone().addScaledVector(e.d, 14 + 8);
        const head = hubK === 'uno' ? [V3(-26 + o, -27, 8), V3(6, -32, -22 + o), V3(33 + o * 0.5, -40, -10 + o * 0.6)] : [V3(32 + o, -46, -12 + o * 0.6)];
        const via = head.concat([V3(34 + o * 0.5, -70, -5 + o * 0.6), V3(35 + o * 0.5, -95, -4 + o * 0.6), V3(33, -106, -4 + o * 0.6), V3(top.x + 9, -108, top.z + 2), top]);
        W(hubK === 'uno' ? up(k) : dnT(k), e, via, c, { la: 4, lb: 4 });
      });
      if (sim.rw) motorCable(H, W); else servoCable(H, W);
    }
    H.finish();
  }
  // servo lead (brown GND, red +6 V, orange signal) from the case end through the cradle's slot, round the cradle on the
  // deck, onto the carrier's 3-pin header from the +X side; the 30 cm lead is folded and tied on the deck
  function servoCable(H, W) {
    const sv = rigParts.servo, car = rigParts.carSV, oy = geo().top - 99.45, dz = geo().carZ + 19;
    const g0 = H.pt(sv, SVG.x1 + 3, 4, 0), gd = H.dir(sv, 1, 0, 0), gs = H.dir(sv, 0, 0, 1);
    const hp = H.pt(car, -6, 4.1, 13), hd = H.dir(car, 0, 1, 0), hs = H.dir(car, 0, 0, 1);
    H.block(hp, hd, 2.54, 14, 7.62, 'plug', hs);                         // female servo plug on the header
    const ha = hp.clone().addScaledVector(hd, 14), y1 = 106 + oy;       // y1: just above the deck
    const list = [['brown', -1], ['red', 0], ['orange', 1]].map(([c, k]) =>
      [{ p: g0.clone().addScaledVector(gs, k * 1.25), d: gd, kind: 'N' }, { p: ha.clone().addScaledVector(hs, -k * 2.54), d: hd, kind: 'N' }, c]);
    H.bundle(list, [V3(40, y1 + 1.5, 0), V3(43, y1 + 0.6, 5), V3(42, y1 + 0.3, 15), V3(36, y1, 17.5), V3(-18, y1, 17.5), V3(-25, y1 + 1, 13),
      V3(-26, 112 + oy, 9 + dz * 0.5), V3(-29, 128 + oy, 1 + dz), V3(-31.5, 133 + oy, -6 + dz), V3(-37.5, 134.5 + oy, -6 + dz)], { r: 0.55, la: 2, lb: 4, sp: 1.25 });
    for (const x of [26, -6]) H.tie(V3(x, y1, 17.5), V3(1, 0, 0), 2.6);
  }
  // wheel motor cable: JST-PH on the motor → JST-XH on the carrier (A+ black, A− green, B+ red, B− blue)
  function motorCable(H, W) {
    const car = rigParts.carrier, oy = geo().top - 99.45;
    const n2 = rigParts.nemaRW, len = CS.MOTORS[sim.P.motor].len;
    const jp = H.pt(n2, 27.15, len - 8, 0), jd = H.dir(n2, 1, 0, 0), js = H.dir(n2, 0, 0, 1);
    H.block(jp, jd, 10, 6, 5.2, 'jst', js);
    const xp = H.pt(car, -2.5, 1.6 + 7, -15), xd = H.dir(car, 0, 1, 0), xs = H.dir(car, 1, 0, 0);
    H.block(xp, xd, 9.6, 6, 4.6, 'jst', xs);
    const ja = jp.clone().addScaledVector(jd, 6), xa = xp.clone().addScaledVector(xd, 6);
    ['black', 'green', 'red', 'blue'].forEach((c, k) => {
      const off = (k - 1.5) * 1.5;
      const a = { p: ja.clone().addScaledVector(js, off), d: jd, kind: 'N' }, z = { p: xa.clone().addScaledVector(xs, off * 1.667), d: xd, kind: 'N' };
      const dz = geo().carZ + 19;                                          // 0 on the 2U; on ArduSat the carrier sits clear of the yoke rod
      W(a, z, [V3(-7 + off * 0.4, 120 + oy - off * 0.7, -39.5 + dz + off * 0.3), V3(-24, 124 + oy + off * 0.9, -38.5 + dz + off * 0.4), z.p.clone().add(V3(0, 11, 0))], c, { r: 0.55, la: 4, lb: 5 });
    });
  }

  // ---------------- ArduSat harness. Three printed cards: power (Z −40), sensor hub (Z −16) and OBC (Z 15). Wires change
  // bays through the gaps under (Y ≈ −42.5) and over (Y ≈ 41.5) the cards, and leave the cube through the open frames.
  function cubeWiresArdusat(H, P) {
    const ro = sim.roles, hubK = ro.hub, obcK = ro.obc, obc = boards[obcK], HS = HUB_SIG[hubK], uno = hubK === 'uno';
    const W = (a, b, via, c, o) => H.wire(a, b, via, c, Object.assign({ r: 0.7 }, o || {}));
    const down = e => e.kind === 'F' && e.d.z < -0.5;                // header under a board that stands on its card
    // approach point of a plug: straight out of it, or out from under a raised board for downward pins
    const near = (e, up, out) => down(e) ? e.p.clone().addScaledVector(e.d, 17).addScaledVector(e.out || V3(0, 0, 0), out == null ? 10 : out)
      : e.p.clone().addScaledVector(e.d, PLUG_LEN[e.kind] + (up == null ? (e.kind === 'M' ? 4.5 : 5) : up));
    const lead = e => down(e) ? 3 : 2;
    const solder = (g, x, y, z, dx, dy, dz) => ({ p: H.pt(g, x, y, z), d: H.dir(g, dx, dy, dz), kind: 'S' });
    const term = (g, u, v) => { const [w, d] = g.userData.size; return { p: H.pt(g, u - w / 2, 4.6, v - d / 2), d: H.dir(g, 0, 0, -1), kind: 'N' }; };
    const pad = (g, u, v) => pinEnd(H, g, u, v, 'pad');
    const hdr = (g, u, v) => pinEnd(H, g, u, v, 'up');
    const pt = (p, d) => ({ p, d, kind: 'N' });
    const YB = -42.5, YT = 41.5, DN = V3(0, -1, 0);
    const toPin = (e, o) => Object.assign({ la: 3, lb: lead(e) }, o || {});
    // --- power card: 2S pack, rocker switch, INA219 shunt, LM2596
    const bat = rigParts.battery, buck = rigParts.buck, ina = rigParts.ina, sw = rigParts.sw;
    const Ap = solder(bat, -10.6, 12, -39.6, 0, 0, -1), Am = solder(bat, -10.6, 12, 39.6, 0, 0, 1);
    const Bp = solder(bat, 10.6, 12, 39.6, 0, 0, 1), Bm = solder(bat, 10.6, 12, -39.6, 0, 0, -1);
    W(Am, Bp, [V3(44, 6, -26), V3(44, 22, -26)], 'red', { r: 0.9, la: 3, lb: 3 });
    const sw1 = solder(sw, -3.2, 2.2, -2, -1, 0, 0), sw2 = solder(sw, -3.2, 2.2, 2, -1, 0, 0);
    const vinP = term(ina, 14.33, 0.25), vinM = term(ina, 10.93, 0.25);
    W(Ap, sw1, [V3(-43, 1.5, -27.5), V3(-42, -9, -27), V3(30, -9.5, -27), V3(34, -15, -30), V3(34.3, -21, -34.5)], 'red', { r: 0.9, la: 3, lb: 1.5 });
    W(sw2, vinP, [V3(33.6, -27.5, -32), V3(31, -19, -27.5), V3(25.5, -10.5, -30)], 'red', { r: 0.9, la: 1.5, lb: 3 });
    W(vinM, pad(buck, 1.4, 1.4), [V3(17, -10, -31), V3(-10, -10, -30.5), V3(-38, -10.2, -30.5), V3(-41.6, -12, -31.5)], 'red', { r: 0.9, la: 3, lb: 6 });
    W(Bm, pad(buck, 1.4, 21.4), [V3(-43.5, 23.5, -28), V3(-44.2, 5, -30), V3(-44.4, -15, -31.5), V3(-44, -31, -32.5)], 'black', { r: 0.9, la: 3, lb: 6 });
    // --- 5 V from the LM2596 output: under the hub card to the hub, under both cards to the OBC
    const o5 = pad(buck, 46.5, 1.4), g5 = pad(buck, 46.5, 21.4), o5b = pad(buck, 46.5, 3.6), g5b = pad(buck, 46.5, 19.2);
    const hub5 = P(hubK, HS.V5), hubG = P(hubK, HS.G5);
    const obc5 = obcK === 'rpi' ? P('rpi', 'V5') : P('esp32', 'V5'), obcG = obcK === 'rpi' ? P('rpi', 'GND') : P('esp32', 'GND_T');
    const outOf = (e, k) => [e.p.clone().add(V3(0, 0, 7)), V3(6 + k * 1.6, e.p.y < -25 ? -38 : -21, -25.5), V3(7.5 + k * 1.6, -39.5, -24), V3(8.5 + k * 1.6, YB, -16)];
    const intoHub = (e, k) => uno ? [V3(11 + k * 1.6, -40, -9), V3(11.5 + k * 1.6, -30, 2), V3(e.p.x + 1.5, -21.5, 11.4), near(e)]
      : [V3(-12 - (1 - k) * 1.6, -44, -9), V3(-35 - (1 - k) * 1.5, -36, -9), V3(-36.5 - (1 - k) * 1.5, 24, -11), near(e)];
    W(o5, hub5, outOf(o5, 0).concat(intoHub(hub5, 0)), 'red', toPin(hub5, { r: 0.8, la: 4 }));
    W(g5, hubG, outOf(g5, 1).concat(intoHub(hubG, 1)), 'black', toPin(hubG, { r: 0.8, la: 4 }));
    const intoObc = (e, k) => obcK === 'rpi' ? [V3(12 + k * 1.6, -44, 0), V3(14 + k * 1.6, YB, 15), V3(e.p.x + 1, -38, 28), V3(e.p.x + 0.5, -26, 41), near(e)]
      : [V3(12 + k * 1.6, -44, 0), V3(14 + k * 1.6, YB, 15), V3(e.p.x, -30, 18.8), near(e)];
    W(o5b, obc5, outOf(o5b, 3).concat(intoObc(obc5, 3)), 'red', toPin(obc5, { r: 0.8, la: 4 }));
    W(g5b, obcG, outOf(g5b, 2).concat(intoObc(obcG, 2)), 'black', toPin(obcG, { r: 0.8, la: 4 }));
    // --- I²C: hub → heat-shrunk splice low on the left of the hub bay → MPU-6050, INA219, HMC5883L (and AS5600)
    const sp = V3(-30, -32, -4);
    H.cyl(sp.clone().add(V3(0, -8, 0)), Y_UP, 3.4, 3.4, 16, 'sleeve', 14);
    const sTop = (k, z) => pt(sp.clone().add(V3((k - 1.5) * 1.3, 8, z)), Y_UP);
    const sBot = (k, z) => pt(sp.clone().add(V3((k - 1.5) * 1.3, -8, z)), DN);
    const LOOM = [['VCC', 'red'], ['GND', 'black'], ['SDA', 'blue'], ['SCL', 'yellow']];
    const LA = -11.4, LB = -13.7;                                  // wiring layers under a raised board (card face at Z −15)
    // a row-1 pin of the ESP32 hub: drop to layer z, out to track y; returns the via start and the pin end
    const fan = (e, z, y) => [V3(e.p.x, e.p.y - 1.6, z), V3(e.p.x, y, z)];
    LOOM.forEach(([n, c], k) => {
      const e = P(hubK, HS[n]), o = (k - 1.5) * 1.3, lo = [V3(-33 + o, -44.5, -6), V3(sp.x + o, -43.5, -5.3)];
      let via;
      if (uno && n === 'VCC') via = [near(e), V3(-2, -18.6, 12.2), V3(-14, -21.5, 10.5), V3(-23, -28, 2), V3(-24, -42, -3)].concat(lo);
      else if (uno) via = [near(e), V3(e.p.x - 2, 32.4, 11.9), V3(-41 - k * 1.5, 32.6, 10.8), V3(-41 - k * 1.5, 10, 10.6), V3(-40 - k * 1.5, -30, 7)].concat(lo);
      if (uno) { W(e, sBot(k, -1.3), via, c, { la: lead(e), lb: 2 }); return; }
      // ESP32 hub: GND / SDA / SCL turn left on layer B (rightmost pin lowest track, turning down first), into the splice's top;
      // 3V3 comes off the top row, over the board and down its left end
      if (n === 'VCC') via = [V3(e.p.x, e.p.y + 5, -11), V3(e.p.x, 26.2, -3), V3(19, 25.6, 3), V3(-22, 25.6, 3), V3(-29.5, 20, 1), V3(-31.5, 0, -4), V3(sp.x + o, -17.5, -1.3)];
      else { const j = k - 1, ty = -12.8 - j * 1.6, tx = -24.5 + j * 1.5; via = fan(e, LB, ty).concat([V3(tx, ty, LB), V3(tx, -18, -8), V3(sp.x + o, -18.5, -1.3)]); }
      W(e, sTop(k, -1.3), via, c, { la: n === 'VCC' ? 3 : 0.5, lb: 2 });
    });
    const imu = rigParts.imu, mag = rigParts.mag;
    const dn = (g, u, v) => pinEnd(H, g, u, v, 'down');
    [[dn(imu, 1.28, 1.27), 'red'], [dn(imu, 1.28, 3.81), 'black'], [dn(imu, 1.28, 8.89), 'blue'], [dn(imu, 1.28, 6.35), 'yellow']].forEach(([e, c], k) => {
      const q = e.p.clone().addScaledVector(e.d, 17), r = [0, 1, 3, 2][k];      // rank by pin height: VCC top … SDA bottom
      if (uno) W(sTop(r, -1.3), e, [V3(-27 + (r - 1.5) * 1.3, -21.3, -4 - r * 1.4), V3(-20, q.y, LB), V3(q.x - 4, q.y, q.z)], c, { la: 3, lb: 3 });
      else W(sBot(r, -2.6), e, [V3(-26 + (r - 1.5) * 1.3, -44, -9), V3(-18 + r * 1.5, -34, LB), V3(-18 + r * 1.5, q.y - 2, LB), V3(q.x - 4, q.y, q.z)], c, { la: 3, lb: 3 });
    });
    [[pad(ina, 6.41, 17.78), 'red'], [pad(ina, 8.94, 17.78), 'black'], [pad(ina, 14.03, 17.78), 'blue'], [pad(ina, 11.47, 17.78), 'yellow']].forEach(([e, c], k) => {
      const r = [0, 1, 3, 2][k], o = (r - 1.5) * 1.4;
      W(sBot(r, 0), e, [V3(-25, -44.8 - o * 0.3, -6 + o), V3(-11, YB - 0.8 - o * 0.3, -16 + o * 0.2), V3(-1 + o, -41.5, -27), V3(e.p.x, -38, -32.5)], c, { la: 3, lb: 3 });
    });
    const magPins = [[hdr(mag, 15.24, 16.65), 'red'], [hdr(mag, 12.68, 16.65), 'black'], [hdr(mag, 7.61, 16.65), 'blue'], [hdr(mag, 5.10, 16.65), 'yellow']];
    // up the left side of the hub bay (shared by the AS5600 and the bridle magnetometer)
    const leftUp = o => [V3(-33.5, -21, 2.5 + o), V3(-43.6, -21.5, 4 + o), V3(-44.3, 10, 4.5 + o), V3(-43.6, 31, 5 + o)];
    if (!sim.cubeAct) magPins.forEach(([e, c], k) => {          // HMC5883L on the bridle: over the hub card, up through the top frame
      const o = (k - 1.5) * 1.3, top = e.p.clone().addScaledVector(e.d, 14);
      W(sTop(k, 1.3), e, leftUp(o).concat([V3(-38, YT + 1, -4 + o), V3(-28 + o, YT + 1.5, -24), V3(-22.5 + o * 0.4, 50, top.z - 1), V3(-21.5, 68, top.z), V3(-17.5, top.y + 4, top.z)]), c, { la: 3, lb: 3 });
    });
    // --- photodiodes: two leads down each panel's outer face, under the bottom frame, up into the hub bay
    const gsp = V3(29, -32, -4), gHub = P(hubK, HS.GS);
    H.cyl(gsp.clone().add(V3(0, -6, 0)), Y_UP, 2.8, 2.8, 12, 'sleeve', 12);
    const gBot = (i, z) => pt(gsp.clone().add(V3((i - 1.5) * 1.2, -6, z)), DN);
    W(pt(gsp.clone().add(V3(0, 6, 0)), Y_UP), gHub, uno ? [V3(27, -22, 6), V3(gHub.p.x + 1.5, -21.3, 11.4), near(gHub)] : [V3(28, -20, -8), V3(24, -12, LA), V3(gHub.p.x, -7.5, LA)], 'black', { la: 3, lb: uno ? lead(gHub) : 1.9 });
    [[1, 0], [-1, 0], [0, -1], [0, 1]].forEach(([fx, fz], i) => {
      const e = P(hubK, HS.SUN[i]), n = V3(fx, 0, fz), t = V3(-fz, 0, fx);
      const edge = V3(50.6 * fx, -34.5, 50.6 * fz).addScaledVector(n, 0.9);
      const zl = fx ? 4 * fx : 0;                                    // ±X pairs run under the cube on their own Z lanes
      const via = o => [edge.clone().addScaledVector(t, o).add(V3(0, -9, 0)).addScaledVector(n, 1.2), V3(51.8 * fx, -51, 51.8 * fz).addScaledVector(t, o),
        V3(40 * fx, -52.3, 40 * fz + zl).addScaledVector(t, o), (uno ? V3(16 * fx + (fz ? 8 + i : 0), -51.5, 16 * fz + zl) : V3(fx ? 34 + 2 * fx : 30 + i, -51.5, fz ? 14 * fz : zl)).addScaledVector(t, o)];
      const a = { p: edge.clone().addScaledVector(t, -1.5), d: DN, kind: 'S' }, g = { p: edge.clone().addScaledVector(t, 1.5), d: DN, kind: 'S' };
      const lane = [39.7, 41, 37.1, 38.4][i], track = [32.6, 34, 29.8, 31.2][i];   // IO32, IO33, IO34, IO35
      const up = uno ? [V3(13 + i * 1.6, -44, -2 + fz * 3), V3(e.p.x + 2, -30, 6), V3(e.p.x + 1.5, -21.2, 11.4), near(e)]
        : [V3(lane - 4, -45, -8), V3(lane, -30, LB), V3(lane, track - 1.5, LB), V3(e.p.x + 2, track, LB), V3(e.p.x, 23, -13.2)];
      W(a, e, via(-1.5).concat(up), 'white', { la: 3, lb: uno ? lead(e) : 3 });
      W(g, gBot(i, -1), via(1.5).concat([V3(gsp.x + (i - 1.5) * 1.2, -48, -2), V3(gsp.x + (i - 1.5) * 1.2, -43.5, -1)]), 'black', { la: 3, lb: 2 });
    });
    // --- DS18B20 in the groove between the cells: out over the holder's end wall, down the +X end, under the hub card
    const ds = rigParts.ds, dsE = x => solder(ds, x, 0.3, 0.54, 0, -1, 0), dq = P(hubK, HS.DS);
    const dsRun = y => { const f = (y - 14) / 1.27; return [V3(34, y, -20.3), V3(38.5, y, -18.6), V3(42.3, y - 1, -20.5), V3(43, 2, -21.5 + f * 1.45), V3(42.6, -10.5, -21.5 + f * 1.45),
      V3(41, -28, -21 + f * 1.45), V3(40 + f * 1.45, -40, -19.5), V3(39 + f * 1.45, YB, -16), V3(36 + f * 1.45, -43, -9)]; };
    W(dsE(-1.27), gBot(1.5, 1.4), dsRun(12.73).concat([V3(32, -46.3, -5), V3(gsp.x + 2, -46, -1), V3(gsp.x, -43.5, 1.4)]), 'black', { la: 3, lb: 2 });
    W(dsE(1.27), sBot(1.5, 2.7), dsRun(15.27).concat([V3(30, -42, -7.5), V3(10, -42.6, -6.5), V3(-22, -45.3, -3), V3(sp.x, -43.5, -1.3)]), 'red', { la: 3, lb: 2 });
    W(dsE(0), dq, dsRun(14).concat(uno ? [V3(42, -20, -3), V3(42, 22, -1), V3(37, 34.6, 12.4), V3(dq.p.x + 1.5, 34.4, 12.6), near(dq)]
      : [V3(38.5, -20, -6), V3(37, 18, 2), V3(30, 23.3, 3), V3(-26, 23.3, 3), V3(-28, 0, -2), V3(-21, -7.4, LA), V3(dq.p.x - 1.7, -6.8, -12)]), 'yellow', { la: 3, lb: uno ? lead(dq) : 2.6 });
    // --- hub ↔ OBC over UART (no room for a USB plug inside 1U). A 5 V Uno TX goes through a 1 kΩ / 2 kΩ divider,
    // soldered inline under heat-shrink, with its ground leg on the receiving board.
    const divider = (txA, rx, gnd, a0, dir, viaIn, viaOut, viaG, c) => {
      const len = 13, b0 = a0.clone().addScaledVector(dir, len);
      H.cyl(a0, dir, 2.1, 2.1, len, 'sleeve', 12);
      W(txA, pt(a0.clone().addScaledVector(dir, 0.5), dir.clone().negate()), viaIn, c, { la: lead(txA), lb: 3 });
      W(pt(b0.clone().addScaledVector(dir, -0.5).add(V3(0, 0, -0.6)), dir), rx, viaOut, c, { la: 3, lb: lead(rx) });
      W(pt(b0.clone().addScaledVector(dir, -0.5).add(V3(0, 0, 0.8)), dir), gnd, viaG, 'black', { la: 3, lb: lead(gnd) });
    };
    if (obcK === 'rpi') {
      const RX = P('rpi', 'RXD'), TX = P('rpi', 'TXD'), G9 = P('rpi', 'GND9');
      const upPi = (e, x) => [V3(x, -38, 30), V3(e.p.x + 1.2, -26.5, 41.5), near(e)];
      if (uno) {
        const d1 = P('uno', 'D1'), d0 = P('uno', 'D0');
        const right = (e, k) => [near(e), V3(e.p.x + 0.5, 35.5 - k * 1.5, 11.6), V3(39.4 - k * 1.4, 35.2 - k * 1.5, 10.5), V3(40.9 - k * 1.4, 0, 8), V3(40.4 - k * 1.4, -36, 5), V3(38.4 - k * 1.4, YB, 15)];
        divider(d1, RX, G9, V3(20, -41, 31), Y_UP, right(d1, 0).concat([V3(30, -44.6, 24), V3(23, -45, 29)]), [V3(20.5, -24, 35), V3(RX.p.x + 1, -24.5, 41.5), near(RX)],
          [V3(21, -24.5, 36.5), V3(G9.p.x + 1.5, -23.5, 43), near(G9)], 'green');
        W(TX, d0, [near(TX), V3(TX.p.x + 1.5, -26.5, 42), V3(33, -38, 33)].concat(right(d0, 1).reverse()), 'orange', { la: lead(TX), lb: lead(d0) });
      } else {
        const t2 = P('esp32', 'IO17'), r2 = P('esp32', 'IO16');
        // IO16 / IO17 drop to layer A, step right of the MPU-6050's plugs, run down under it and under the OBC card
        const low = (e, k) => [V3(e.p.x, e.p.y - 1.6, LA), V3(1.2 + k * 1.4, -10.4 + k * 0.6, LA), V3(1.2 + k * 1.4, -38, LA), V3(6 + k * 1.4, -44, -6), V3(9.5 + k * 1.4, YB, 15)];
        W(t2, RX, low(t2, 1).concat([V3(20, -38, 28), V3(RX.p.x + 1.2, -26.5, 41.5), near(RX)]), 'green', { la: 0.5, lb: lead(RX) });
        W(TX, r2, [near(TX), V3(TX.p.x + 1.2, -26.5, 41.5), V3(21.4, -38, 32)].concat(low(r2, 0).reverse()), 'orange', { la: lead(TX), lb: 0.5 });
      }
    } else {                                              // Uno hub → ESP32 OBC, over the top of the OBC card
      const d1 = P('uno', 'D1'), d0 = P('uno', 'D0'), r2 = P('esp32', 'IO16'), t2 = P('esp32', 'IO17'), eg = P('esp32', 'GND');
      const over = (e, k) => [near(e), V3(e.p.x - 1, 35.5, 11.4), V3(24 - k * 1.5, YT, 13), V3(20 - k * 1.5, YT, 17.5)];
      divider(d1, r2, eg, V3(17, 36, 24), V3(-1, 0, 0), over(d1, 0), [V3(1.5, 35, 22.5), V3(r2.p.x + 1, 31.5, 19.5), near(r2)], [V3(1.5, 37, 25), V3(eg.p.x + 1.5, 33, 22), near(eg)], 'green');
      W(t2, d0, [near(t2), V3(t2.p.x + 1, 32, 19), V3(10, 38.5, 18)].concat(over(d0, 1).reverse()), 'orange', { la: lead(t2), lb: lead(d0) });
    }
    // --- Pi camera: FFC from the camera's top edge, over the Pi into its CSI socket
    if (obcK === 'rpi') {
      const cam = rigParts.piCam, p0 = H.pt(cam, 0, -1.3, 13.4), d0 = H.dir(cam, 0, 0, 1), w0 = H.dir(cam, 1, 0, 0);
      const csi = H.pt(obc, 47.4 - 42.5, 7.2, 45.2 - 28), w1 = H.dir(obc, 0, 0, 1), cd = H.dir(obc, 0, 1, 0);
      const pts = [p0, p0.clone().addScaledVector(d0, 3), V3(p0.x - 2, p0.y + 6, p0.z + 3), V3(28, 28, 41.5), V3(8, 25, 42.5), csi.clone().addScaledVector(cd, 15).add(V3(2, 0, 0)), csi.clone().addScaledVector(cd, 9), csi];
      H.ribbon(pts, w0, w1, 16, 'ffc');
      H.block(p0, d0, 16, 9, 0.5, 'stiff', w0); H.block(csi.clone().addScaledVector(cd, 9), cd.clone().negate(), 16, 9, 0.5, 'stiff', w1);
    }
    // --- wheel or servo on top: six wires (three for the servo) up through the top frame and the deck slot to the carrier;
    // wheel encoder; magnetometer pedestal
    if (sim.cubeAct) {
      const car = rigParts.carrier, stepK = obcK === 'esp32' ? 'esp32' : hubK;
      const RS = stepK === 'uno' ? { STEP: 'D2', DIR: 'D5', EN: 'D8', VDD: 'IOREF', SIG: 'D9' } : { STEP: 'IO18', DIR: 'IO19', EN: 'IO23', VDD: 'V33', SIG: 'IO18' };
      const slot = (k, y) => V3(-17.75, y, -1.8 - k * 1.55);
      const cpad = k => ({ p: H.pt(car, 7, 0, 14 - k * 2.54), d: H.dir(car, 0, -1, 0), kind: 'S' });
      const upper = k => { const c = cpad(k).p; return [slot(k, 39.5).add(V3(-5, 0, 0)), slot(k, 44), slot(k, 50.5), V3(-21.5, 53.6, (slot(k, 0).z + c.z) / 2), V3(c.x + 3, 54, c.z)]; };
      const vm = pad(buck, 1.4, 3.6), vg = pad(buck, 1.4, 19.2);     // second wires on the LM2596 input pads
      [[vm, 'red', 0], [vg, 'black', 1]].forEach(([e, c, k]) => W(e, cpad(k), [e.p.clone().add(V3(0, 0, 6)), V3(-44.6 - k * 0.2, e.p.y + 2, -25),
        V3(-45.3, 0, -21.6 + k * 1.7), V3(-45.2, 30, -21 + k * 1.7), V3(-43.5, YT, -19 + k * 1.7), V3(-31 + k * 1.5, YT + 1, -10 + k)].concat(upper(k)), c, { r: 0.8, la: 3, lb: 1.8 }));
      (sim.rw ? [['STEP', 'yellow'], ['DIR', 'green'], ['EN', 'gray'], ['VDD', 'orange']] : [['SIG', 'orange']]).forEach(([n, c], i) => {
        const k = i + 2, tap = n === 'VDD' && stepK === 'esp32' && hubK === 'esp32';   // the hub's 3V3 pin already feeds the I²C loom
        const a = tap ? sTop(1.5, 2.6) : P(stepK, RS[n]);
        let via;
        if (tap) via = leftUp(4.6).concat([V3(-38, 38, 8), V3(-26, YT, 0)]);
        else if (stepK === 'uno' && n === 'VDD') via = [near(a), V3(-8, -18.4, 12.6), V3(-22, -19, 12), V3(-45.3, -19.5, 8.5), V3(-45.4, 10, 8), V3(-44, 32, 8), V3(-36, 38.5, 4)];
        else if (stepK === 'uno') via = [near(a), V3(a.p.x, 35.6, 10.4), V3(a.p.x - 3, 39.5 + i * 1.4, 2.5), V3(-10, YT + i * 0.3, -1 - i)];
        else if (stepK === obcK) via = [near(a), V3(a.p.x, 35, 18.8), V3(-12 - i * 1.5, YT, 16), V3(-16 - i * 1.5, YT, 4)];
        else if (n === 'EN') via = fan(a, LB, -9.6).concat([V3(32.5, -9.6, LB), V3(32.5, -6, LA), V3(32.5, 30, LA), V3(32, 36, -3), V3(20, 39, 0), V3(-10, YT, -2)]);
        else { const ty = -9.6 - i * 1.6, tx = -27.5 - i * 1.5; via = fan(a, LB, ty).concat([V3(tx, ty, LB), V3(tx, 30, -12.5), V3(-26 + i * 1.5, YT, -6)]); }
        W(a, cpad(k), via.concat(upper(k)), c, { la: tap ? 3 : lead(a), lb: 1.8 });
      });
      H.tie(V3(-17.75, 45, sim.rw ? -5.7 : -3.4), Y_UP, sim.rw ? 5.2 : 3.2);
      // encoder: header down through the deck hole; its wires turn under the top frame and run down the left side
      const enc = rigParts.encRW, eP = i => pinEnd(H, enc, [6.35, 8.89, 11.43, 13.97, 16.51, 19.05][i], 15.22, 'down');
      if (sim.rw) [[eP(0), 'red'], [eP(2), 'black'], [eP(4), 'blue'], [eP(3), 'yellow']].forEach(([e, c], k) => {
        const r = [0, 1, 3, 2][k], b = e.p.clone().addScaledVector(e.d, 14), z = b.z - 1.5 * r;     // VIN nearest … SDA farthest
        W(sTop(3 - r, 1.3), e, leftUp(z - 5.6).concat([V3(-38, 34.4, z), V3(b.x - 2.5, 34.4, z)]), c, { la: 3, lb: 0.8 });
      });
      // magnetometer on the pedestal: out through the bottom frame
      magPins.forEach(([e, c], k) => {
        const o = (k - 1.5) * 1.4, top = e.p.clone().addScaledVector(e.d, 14);
        W(sBot(k, 1.3), e, [V3(-26, -45, 1.5 + o * 0.8), V3(-15, -50, 1.5 + o), V3(-6, -56, top.z * 0.4 + o * 0.3), V3(16, -56.5, top.z), V3(top.x - 2.5, top.y + 6, top.z)], c, { la: 3, lb: 3 });
      });
      if (sim.rw) motorCable(H, W); else servoCable(H, W);
    }
  }

  // ---------------- room, floor, compass rose
  function wallTex(letter, sub, deg) {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 560; const g = cv.getContext('2d');
    const dk = dark();
    g.fillStyle = dk ? '#151b28' : '#f3f5f9'; g.fillRect(0, 0, 1024, 560);
    g.strokeStyle = dk ? 'rgba(255,255,255,0.05)' : 'rgba(10,30,80,0.06)'; g.lineWidth = 2;
    for (let x = 0; x <= 1024; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 560); g.stroke(); }
    for (let y = 0; y <= 560; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
    g.fillStyle = dk ? '#7094ff' : '#1240e0'; g.textAlign = 'center';
    g.font = '700 150px "Chakra Petch", sans-serif'; g.fillText(letter, 512, 395);
    g.font = '600 34px "IBM Plex Sans Thai", sans-serif'; g.fillText(`${sub} ${deg}°`, 512, 445);
    g.globalAlpha = 0.35; g.fillRect(0, 500, 1024, 4); g.globalAlpha = 1;
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; return t;
  }
  function roseTex() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const g = cv.getContext('2d'), c = 512, dk = dark();
    const ink = dk ? '#cfd7ea' : '#1b2233', acc = dk ? '#7094ff' : '#1240e0';
    g.clearRect(0, 0, 1024, 1024);
    g.strokeStyle = ink; g.lineWidth = 4; g.beginPath(); g.arc(c, c, 470, 0, TAU); g.stroke();
    for (let d = 0; d < 360; d += 5) {
      const a = d * D2R, l = d % 30 === 0 ? 46 : 22, s = Math.sin(a), co = -Math.cos(a);
      g.lineWidth = d % 30 === 0 ? 5 : 2.5; g.beginPath(); g.moveTo(c + s * 470, c + co * 470); g.lineTo(c + s * (470 - l), c + co * (470 - l)); g.stroke();
    }
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 40px "Chakra Petch", sans-serif';
    for (let d = 30; d < 360; d += 30) if (d % 90) { const a = d * D2R; g.fillText(String(d), c + Math.sin(a) * 380, c - Math.cos(a) * 380); }
    g.font = '700 74px "Chakra Petch", sans-serif';
    [['N', 0], ['E', 90], ['S', 180], ['W', 270]].forEach(([s, d]) => { const a = d * D2R; g.fillStyle = d === 0 ? acc : ink; g.fillText(s, c + Math.sin(a) * 375, c - Math.cos(a) * 375); });
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t;
  }
  function floorTex() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d'), dk = dark();
    g.fillStyle = dk ? '#121826' : '#d9dee6'; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = dk ? 'rgba(255,255,255,0.06)' : 'rgba(0,20,60,0.10)'; g.lineWidth = 3; g.strokeRect(0, 0, 512, 512);
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 10); return t;
  }
  function buildRoom() {
    const R = 2.6, H = 2.8;
    floorMat = new THREE.MeshStandardMaterial({ map: floorTex(), roughness: 0.85 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, 2 * R), floorMat); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    T('walls').forEach(([l, s, d]) => {
      const m = new THREE.MeshStandardMaterial({ map: wallTex(l, s, d), roughness: 0.95 }); wallMats.push(m);
      const w = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, H), m); w.receiveShadow = true;
      const a = d * D2R; w.position.set(Math.sin(a) * R, H / 2, -Math.cos(a) * R); w.rotation.y = -a; scene.add(w);
    });
    roseMat = new THREE.MeshBasicMaterial({ map: roseTex(), transparent: true, depthWrite: false });
    const rose = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.46), roseMat); rose.rotation.x = -Math.PI / 2; rose.position.y = 0.003; scene.add(rose);
  }
  function retheme() {
    if (!has3D) return;
    T('walls').forEach(([l, s, d], i) => { wallMats[i].map.dispose(); wallMats[i].map = wallTex(l, s, d); wallMats[i].needsUpdate = true; });
    roseMat.map.dispose(); roseMat.map = roseTex(); roseMat.needsUpdate = true;
    floorMat.map.dispose(); floorMat.map = floorTex(); floorMat.needsUpdate = true;
  }

  // ---------------- rig: frame, motor head, controller plate, sling
  function buildRig() {
    const rig = new THREE.Group(); scene.add(rig); rigParts.rig = rig;
    const ext = (w, h, d) => box(w, h, d, mats.alu);
    for (const x of [-0.4, 0.4]) {
      at(ext(0.02, yTop, 0.02), x, yTop / 2, 0, rig);
      at(ext(0.02, 0.02, 0.5), x, 0.01, 0, rig);
      at(box(0.03, 0.03, 0.03, mats.dark), x, yTop - 0.025, 0, rig);
    }
    at(ext(0.84, 0.02, 0.02), 0, yTop, 0, rig);
    const sdHead = new THREE.Group(); rig.add(sdHead); rigParts.sdHead = sdHead;       // sling method: stepper twists the sling
    at(box(0.07, 0.004, 0.07, mats.alu), 0, yTop + 0.012, 0, sdHead);
    const head = new THREE.Group(); head.position.set(0, yTop + 0.014, 0); sdHead.add(head); rigParts.head = head;
    const gearbox = at(cyl(0.018, 0.018, 0.03, mats.dark, 32), 0, 0.015, 0, head); rigParts.gearbox = gearbox;
    const motorHolder = new THREE.Group(); head.add(motorHolder); rigParts.motorHolder = motorHolder;
    const below = new THREE.Group(); below.position.set(0, yTop - 0.01, 0); sdHead.add(below);
    const coupling = at(cyl(0.0095, 0.0095, 0.025, mats.alu, 24), 0, -0.0125, 0, below);
    at(box(0.004, 0.026, 0.002, mats.dark), 0.0095, 0, 0, coupling);
    const flange = at(cyl(0.024, 0.024, 0.006, mats.dark, 6), 0, -0.03, 0, below); flange.scale.z = 0.5;
    at(cyl(0.012, 0.012, 0.012, mats.dark, 24), 0, -0.036, 0, below);
    const shaft = at(cyl(0.004, 0.004, 0.03, mats.steel, 16), 0, -0.05, 0, below);
    const clamp = at(cyl(0.0075, 0.0075, 0.018, mats.alu, 24), 0, -0.07, 0, below);
    at(box(0.003, 0.004, 0.004, mats.black), 0.0075, 0.003, 0, clamp);
    rigParts.coupling = coupling; rigParts.clamp = clamp; rigParts.shaft = shaft;
    rigParts.yClampSD = yTop - 0.01 - 0.079; rigParts.yClamp = rigParts.yClampSD;
    // reaction-wheel method: the sling just hangs from an eye bolt and a fishing swivel under the crossbar
    const hook = new THREE.Group(); rig.add(hook); rigParts.rwHook = hook;
    at(cyl(0.0042, 0.0042, 0.0035, mats.steel, 6), 0, yTop + 0.0118, 0, hook);
    at(cyl(0.0024, 0.0024, 0.034, mats.steel, 12), 0, yTop - 0.004, 0, hook);
    at(new THREE.Mesh(new THREE.TorusGeometry(0.0055, 0.0014, 8, 20), mats.steel), 0, yTop - 0.0265, 0, hook);
    at(cyl(0.0026, 0.0026, 0.011, mats.brass, 12), 0, yTop - 0.0385, 0, hook);
    at(new THREE.Mesh(new THREE.TorusGeometry(0.0022, 0.0007, 6, 14), mats.steel), 0, yTop - 0.0462, 0, hook).rotation.y = Math.PI / 2;
    rigParts.yClampRW = yTop - 0.049;
    // 3D-printed controller plate on the crossbar: controller on stand-offs, mini breadboard carrying the stepper driver
    at(box(0.22, 0.003, 0.12, mats.plate), 0.165, yTop + 0.0115, 0, rig);
    const top = new THREE.Group(); top.position.set(0.12, yTop + 0.013, 0.022); top.scale.setScalar(0.001); rig.add(top); slots.top = top;
    const bb = buildBreadboard(); bb.position.set(0.235, yTop + 0.013, -0.032); bb.scale.setScalar(0.001); rig.add(bb); rigParts.bb = bb;
    const drv = new THREE.Group(); drv.position.set(bbU(4.5) - 22.9, 8.5 + 2.54, 17.75 - 17.8); drv.rotation.y = Math.PI / 2; bb.add(drv); rigParts.tmc = drv;
    rigParts.bbCap = put(bb, 'CP_Radial_D8.0mm_P3.50mm', (bbU(1) + bbU(2)) / 2, BB_ROWS.a, 0, { y: 8.5 });   // 100 µF across VMOT–GND
    const hc = buildHc05(); hc.position.set(bbU(16) - 22.9 - 6.21, 8.5, BB_ROWS.j - 17.8 - 0.8); bb.add(hc); rigParts.hc05 = hc;
    rebuildDriver();
    // floor: 24 V switching supply, power strip with a USB charger, wall socket
    const psu = at(box(0.16, 0.041, 0.098, mats.tin), 0.62, 0.0205, 0.1, rig); rigParts.psu = psu;
    for (let i = 0; i < 9; i++) at(box(0.004, 0.0008, 0.07, mats.dark), -0.05 + i * 0.011, 0.0206, 0, psu);
    at(box(0.05, 0.0006, 0.028, M2('#f3f3ef')), 0.04, 0.0206, 0.026, psu);
    const ts = at(box(0.014, 0.012, 0.092, mats.black), -0.087, -0.0085, 0, psu);
    for (let i = 0; i < 7; i++) at(cyl(0.0019, 0.0019, 0.0024, mats.steel, 10), 0, 0.0068, -0.039 + i * 0.013, ts);
    const strip = at(box(0.26, 0.038, 0.055, M2('#f1f1ee')), 0.66, 0.019, 0.33, rig);
    for (let i = 0; i < 4; i++) at(box(0.034, 0.0015, 0.04, M2('#d6d6d2')), -0.09 + i * 0.06, 0.0195, 0, strip);
    at(box(0.014, 0.008, 0.022, M2('#d23a26')), 0.112, 0.021, 0, strip);
    at(box(0.034, 0.032, 0.046, M2('#f5f5f3')), 0.57, 0.054, 0.33, rig);
    at(box(0.012, 0.08, 0.07, M2('#f1f1ee')), 2.594, 0.32, 0.62, rig);
    // sling, twist flags and stripe
    const wire = cyl(1, 1, 1, mats.steel, 10); rig.add(wire); rigParts.wire = wire;
    rigParts.flags = [0.25, 0.5, 0.75].map(f => {
      const g = new THREE.Group(); const geo = new THREE.PlaneGeometry(0.03, 0.016); geo.translate(0.016, 0, 0);
      g.add(new THREE.Mesh(geo, mats.cobalt)); rig.add(g); return { g, f };
    });
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(41 * 3), 3));
    rigParts.stripe = new THREE.Line(sg, new THREE.LineBasicMaterial({ color: 0xd23a26 })); rigParts.stripe.frustumCulled = false; rig.add(rigParts.stripe);
    shade(rig, true, false); wire.castShadow = true;
  }
  function rebuildDriver() {
    if (!rigParts.tmc || !rigParts.drvRW) return;
    for (const H of [rigParts.tmc, rigParts.drvRW]) while (H.children.length) H.remove(H.children[0]);
    (sim.cubeAct ? rigParts.drvRW : rigParts.tmc).add(buildDriver()); rebuildWires(); if (renderer) renderer.shadowMap.needsUpdate = true;
  }
  // show the parts of the chosen way of turning the CubeSat
  function applyMethod3D() {
    if (!has3D) return;
    if (satKey !== sim.P.sat) { useSat(sim.P.sat); rebuildMotor(); }
    const top = sim.cubeAct;                         // wheel or servo on the CubeSat: the frame only holds the sling
    rigParts.sdHead.visible = !top; rigParts.rwHook.visible = top;
    rigParts.sdTop.visible = !top; rigParts.rwTop.visible = top;
    rigParts.rwOnly.visible = sim.rw; rigParts.carRW.visible = sim.rw;
    rigParts.svOnly.visible = sim.servo; rigParts.carSV.visible = sim.servo;
    rigParts.yClamp = top ? rigParts.yClampRW : rigParts.yClampSD;
    rigParts.psu.visible = !top; if (rigParts.bbCap) rigParts.bbCap.visible = !top;
    rigParts.rwBot.visible = top;
    // magnetometer: on the bridle arm, or on its pedestal under the cube, far from the motor's magnet
    rigParts.mag.position.set(...satParts[satKey].magPos[top ? 'rw' : 'sd']);
    armWeights3D();
    rigVis(); updateGeometry(); rebuildDriver();
  }
  function rigVis() {
    rigParts.hc05.visible = sim.roles.top === 'uno';
    rigParts.bb.visible = !sim.cubeAct || sim.roles.top === 'uno';
  }
  let motorKey = '';
  function rebuildMotor() {
    const mk = sim.P.motor + '|' + (sim.P.gear > 1); if (mk === motorKey) return; motorKey = mk;
    const H = rigParts.motorHolder; while (H.children.length) H.remove(H.children[0]);
    const M = CS.MOTORS[sim.P.motor], gb = sim.P.gear > 1 ? 0.03 : 0;
    const n = buildNema(M.len); n.scale.setScalar(0.001); n.position.y = gb + 0.001; H.add(n); rigParts.nema = n;
    const as = new THREE.Group(); as.position.y = gb + M.len * 0.001 + 0.006; H.add(as);
    const asb = buildAs5600(); asb.scale.setScalar(0.001); as.add(asb); asb.position.set(0, 0.004, 0.0015); rigParts.asb = asb;   // chip over the shaft
    for (const [x, z] of [[-0.01016, -0.00485], [0.01016, -0.00485], [-0.01016, 0.00785], [0.01016, 0.00785]]) at(cyl(0.0016, 0.0016, 0.01, mats.white, 10), x, -0.001, z, as);   // nylon stand-offs
    const mag = at(cyl(0.003, 0.003, 0.0025, mats.red, 20), 0, -0.0015, 0, as); rigParts.magnet = mag;
    at(box(0.006, 0.0026, 0.0015, mats.white), 0.0016, 0, 0, mag);
    rigParts.as5600 = as; rigParts.gearbox.visible = gb > 0;
    rigParts.motorTop = gb + M.len * 0.001;
    // the same motor standing on top of the CubeSat, shaft up, carrying the flywheel
    const wm = rigParts.wheelMount; while (wm.children.length) wm.remove(wm.children[0]);
    const n2 = buildNema(M.len); n2.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(0, 0, -1), V3(0, -1, 0), V3(-1, 0, 0)));
    n2.position.set(0, RW.rear + M.len, 0); wm.add(n2); rigParts.nemaRW = n2;
    n2.traverse(o => { if (o.userData.label) o.rotation.z = Math.PI; });                     // keep the label upright
    rigParts.flywheel.position.y = RW.rear + M.len + 1;
    rebuildWires();
  }

  // ---------------- the CubeSat: real STL parts + components
  function buildCube() {
    cube = new THREE.Group(); scene.add(cube);
    asm = new THREE.Group(); asm.rotation.y = Math.PI / 2; asm.scale.setScalar(0.001); cube.add(asm); asms['2u'] = asm;
    const P2 = satParts['2u'] = { slots: {} };
    const md = window.CUBESAT_MODEL;
    if (md && md.data) {
      const raw = atob(md.data), bin = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bin[i] = raw.charCodeAt(i);
      const geos = {};
      for (const p of md.parts) {
        const v = new Int16Array(bin.buffer, p.vOff, p.vCount * 3), pos = new Float32Array(v.length);
        for (let i = 0; i < v.length; i++) pos[i] = v[i] * md.unit;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin.buffer, p.iOff, p.iCount).slice(), 1));
        g.computeBoundingSphere(); geos[p.name] = g;
      }
      const ASM = [
        ['RasbiCamPanel', [0, 0, -1, 50, 0, 1, 0, 0, 1, 0, 0, 0]],
        ['PlainPanel', [0, 0, 1, -50, 0, 1, 0, 0, -1, 0, 0, 0]],
        ['TopBottomPanel', [1, 0, 0, 0, 0, 0, 1, -99.45, 0, -1, 0, 0]],
        ['TopBottomPanel', [1, 0, 0, 0, 0, 0, -1, 99.45, 0, 1, 0, 0]],
        ['MiddleSection', [1, 0, 0, 0, 0, 0, -1, 5.6, 0, 1, 0, 0]],
        ['MCU_AdaptorPlate', [0, -1, 0, 0, 0, 0, 1, 17.6, -1, 0, 0, 0]],
        ['MCU_AdaptorPlate', [0, -1, 0, 0, 0, 0, 1, -66.45, -1, 0, 0, 0]]
      ];
      for (const [name, m] of ASM) {
        const mesh = new THREE.Mesh(geos[name], mats.frame); mesh.matrixAutoUpdate = false;
        mesh.matrix.set(...m, 0, 0, 0, 1); mesh.castShadow = true; asm.add(mesh);
      }
    }
    // stand-offs under the adaptor plates
    for (const [x, z] of [[32.85, 32.85], [-32.85, 32.85], [32.85, -32.85], [-32.85, -32.85]]) {
      at(cyl(2.6, 2.6, 12, mats.steel, 6), x, 11.6, z, asm);
      at(cyl(2.6, 2.6, 25, mats.steel, 6), x, -78.9, z, asm);
    }
    P2.slots.upper = at(new THREE.Group(), 0, 20.6, 0, asm); P2.slots.upper.rotation.y = Math.PI / 2;      // on the adaptor plates
    P2.slots.lower = at(new THREE.Group(), 0, -63.45, 0, asm); P2.slots.lower.rotation.y = Math.PI / 2;
    P2.imu = at(buildGy521(), 18, 6.6, 18, asm);
    // HMC5883L outside, on nylon spacers on the bridle arm, away from the motor and battery wiring; X arrow to the camera face
    P2.mag = at(buildHmc(), -7.2, 107.45, -32, asm); P2.mag.rotation.y = -Math.PI / 2;
    const sdTop = P2.sdTop = new THREE.Group(); asm.add(sdTop);
    for (const z of [-38.6, -25.4]) at(cyl(2.0, 2.0, 5, mats.white, 12), 0, 104.95, z, sdTop);
    buildWheelTop(asm, SAT_GEO['2u'], P2);
    const faces = [[1, 0], [-1, 0], [0, -1], [0, 1]];   // front(+X), back, left(−Z), right(+Z)
    P2.sunFaces = faces.map(([x, z]) => {
      const s = buildSun();
      s.position.set(x * 50.6, 0.5, z * 50.6);
      s.rotation.z = x ? -x * Math.PI / 2 : 0; s.rotation.x = z ? z * Math.PI / 2 : 0;
      asm.add(s); return s;
    });
    P2.battery = at(buildBattery(), 0, -91.45, 0, asm);
    P2.buck = at(buildBuck(), -33, -91.45, 0, asm); P2.buck.rotation.y = Math.PI / 2;
    P2.ina = at(buildIna(), 33, -91.45, 14, asm); P2.ina.rotation.y = Math.PI / 2;
    P2.sw = at(buildSwitch(), 36, -91.45, -30, asm);                                             // battery switch (rocker)
    P2.ds = at(buildDs(), 0, -74.2, -18, asm); P2.ds.rotation.x = -Math.PI / 2;                     // DS18B20 taped between the cells
    P2.piCam = at(buildPiCam(), 40.4, 73, 0, asm); P2.piCam.rotation.z = -Math.PI / 2;
    P2.camView = [0, 0.073, -0.052];
    P2.magPos = { sd: [-7.2, 107.45, -32], rw: [12, -129.45, -12] };
    // bridle plate and swaged wire stud on top (sling method)
    const sdT = sdTop;
    at(box(100, 3, 12, mats.alu), 0, 100.95, 0, sdT); at(box(12, 3, 100, mats.alu), 0, 100.95, 0, sdT);
    at(cyl(6.5, 6.5, 4, mats.steel, 6), 0, 104.5, 0, sdT);
    at(cyl(3.5, 3.5, 24, mats.steel, 16), 0, 114.5, 0, sdT);
    at(cyl(2.6, 2.2, 6, mats.steel, 16), 0, 128.5, 0, sdT);
    shade(asm, true, false);
    buildArdusat();
    // Pi camera view, mounted with the camera board, looking out of the +X face (cube −Z)
    piCam = new THREE.PerspectiveCamera(48.8, 4 / 3, 0.02, 12); piCam.position.set(0, 0.073, -0.052); cube.add(piCam);
    boards = { uno: buildUno(), esp32: buildEsp32(), rpi: buildRpi() };
  }
  function buildSwitch() {
    const sw = new THREE.Group();
    at(box(6.4, 7, 11, mats.black), 0, 3.5, 0, sw); const rk = at(box(4.6, 1.6, 8, mats.red), 0, 7.6, 0, sw); rk.rotation.x = 0.18;
    return sw;
  }
  // ---------------- ArduSat 1U: thing:27300 by MAKERFAM (CC BY-SA). Frame, rails, tie rods and solar panels from the model;
  // inside, our boards on three vertical cards the way the real ArduSat stacked its boards: power, sensor hub, OBC
  function buildArdusat() {
    const A = new THREE.Group(); A.rotation.y = Math.PI / 2; A.scale.setScalar(0.001); A.visible = false; cube.add(A); asms.ardusat = A;
    const P = satParts.ardusat = { slots: {} }, G = SAT_GEO.ardusat;
    const md = window.ARDUSAT_MODEL, geos = {};
    if (md && md.data) {
      const raw = atob(md.data), bin = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bin[i] = raw.charCodeAt(i);
      for (const p of md.parts) {
        const v = new Int16Array(bin.buffer, p.vOff, p.vCount * 3), pos = new Float32Array(v.length);
        for (let i = 0; i < v.length; i++) pos[i] = v[i] * md.unit;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin.buffer, p.iOff, p.iCount).slice(), 1));
        g.computeBoundingSphere(); geos[p.name] = g;
      }
      const mesh = (name, mat, rotY) => { const m = new THREE.Mesh(geos[name], mat); m.rotation.y = rotY || 0; A.add(m); return m; };
      mesh('plateTop', mats.frameA); mesh('plateBot', mats.frameA);
      for (let k = 0; k < 4; k++) {
        mesh('rail', mats.frameA, k * Math.PI / 2);
        const pan = mesh(k ? 'panel' : 'panelCam', mats.acrylic, k * Math.PI / 2);
        pan.renderOrder = 2; pan.userData.acrylic = true;
      }
      for (const [x, z] of [[40.6, 42.76], [-39.39, 42.76], [-36.88, -42.9], [36.78, -42.9]]) at(mesh('rod', mats.frameA), x, 0, z);
    }
    // camera window: black bezel round the hole cut in the +X panel
    for (const y of [8 - 6.2, 8 + 6.2]) at(box(0.8, 1.4, 13.8, mats.black), 50.9, y, 34, A);
    for (const z of [34 - 6.2, 34 + 6.2]) at(box(0.8, 11, 1.4, mats.black), 50.9, 8, z, A);
    // three printed cards held by guides glued to the ±X panels
    const card = z => { at(box(92, 74, 2, mats.pla), 0, 0, z, A).userData.card = true; for (const x of [-47.1, 47.1]) at(box(2.2, 74, 6, mats.pla), x, 0, z, A).userData.card = true; };
    card(-40); card(-16); card(15);
    const onCard = (obj, x, y, zFace, lift) => { obj.rotation.x = Math.PI / 2; obj.position.set(x, y, zFace + (lift || 0)); A.add(obj); return obj; };
    // power card: 2S pack, LM2596, INA219 and the rocker switch; DS18B20 taped between the cells
    P.battery = buildBattery(); P.battery.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(0, 1, 0), V3(0, 0, 1), V3(1, 0, 0)));
    P.battery.position.set(0, 14, -39); A.add(P.battery);
    P.ds = at(buildDs(), 0, 17.25, 28, P.battery); P.ds.rotation.x = -Math.PI / 2;      // in the groove, leads towards the +X end
    P.buck = onCard(buildBuck(), -19, -24, -39);
    P.ina = onCard(buildIna(true), 20.5, -24, -39);
    P.sw = onCard(buildSwitch(), 39.5, -25, -39);
    // sensor hub card and OBC card: the boards go in these slots
    P.slots.lower = at(new THREE.Group(), 0, 7, -15, A); P.slots.lower.rotation.x = Math.PI / 2;
    P.slots.upper = at(new THREE.Group(), 0, 6, 16, A);
    P.slots.upper.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(-1, 0, 0), V3(0, 0, 1), V3(0, 1, 0)));
    P.imu = onCard(buildGy521(), 0, -30, -15, 22);
    // Pi camera behind the window, lens out of the +X face, FFC socket towards the OBC card
    P.piCam = buildPiCam(); P.piCam.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(0, 0, 1), V3(1, 0, 0), V3(0, 1, 0)));   // FFC out of its +Y edge
    P.piCam.position.set(43, 8, 34); A.add(P.piCam);                        // lens through the panel window
    P.camView = [0.034, 0.008, -0.0512];
    // photodiodes low on each solar panel; their leads run down and under the bottom plate
    const faces = [[1, 0], [-1, 0], [0, -1], [0, 1]];
    P.sunFaces = faces.map(([x, z]) => {
      const s = buildSun(); s.position.set(x * 50.6, -28, z * 50.6);
      s.rotation.z = x ? -x * Math.PI / 2 : 0; s.rotation.x = z ? z * Math.PI / 2 : 0; A.add(s); return s;
    });
    // HMC5883L: on the bridle (sling method) or on the pedestal under the cube (reaction wheel)
    P.mag = at(buildHmc(), 0, 0, 0, A); P.mag.rotation.y = -Math.PI / 2;
    const off = G.top - 99.45;
    P.magPos = { sd: [-7.2, 107.45 + off, -32], rw: [12 + G.padX, -129.45 + (G.bot + 99.45), -12] };
    const sdTop = P.sdTop = new THREE.Group(); sdTop.position.y = off; A.add(sdTop);
    for (const z of [-38.6, -25.4]) at(cyl(2.0, 2.0, 5, mats.white, 12), 0, 104.95, z, sdTop);
    at(box(100, 3, 12, mats.alu), 0, 100.95, 0, sdTop); at(box(12, 3, 100, mats.alu), 0, 100.95, 0, sdTop);
    at(cyl(6.5, 6.5, 4, mats.steel, 6), 0, 104.5, 0, sdTop);
    at(cyl(3.5, 3.5, 24, mats.steel, 16), 0, 114.5, 0, sdTop);
    at(cyl(2.6, 2.2, 6, mats.steel, 16), 0, 128.5, 0, sdTop);
    buildWheelTop(A, G, P);
    shade(A, true, false);
    A.traverse(o => { if (o.userData.acrylic) o.castShadow = false; });
  }
  // show one satellite: its parts become rigParts / slots / sunFaces for the rest of the page
  function useSat(key) {
    satKey = key;
    for (const k in asms) asms[k].visible = k === key;
    asm = asms[key];
    const P = satParts[key];
    for (const k of ['imu', 'mag', 'sdTop', 'rwTop', 'rwBot', 'encRW', 'rwRear', 'wheelMount', 'flywheel', 'carrier', 'drvRW',
      'rwOnly', 'carRW', 'carSV', 'svOnly', 'servo', 'svArm',
      'battery', 'buck', 'ina', 'sw', 'ds', 'piCam']) rigParts[k] = P[k];
    slots.upper = P.slots.upper; slots.lower = P.slots.lower; sunFaces = P.sunFaces;
    if (piCam) piCam.position.set(...P.camView);
    motorKey = null;
  }
  function placeBoards() {
    const ro = sim.roles;
    const lmax = geo().liftMax || 99;                                            // ArduSat's cards sit closer together
    for (const k in boards) { const b = boards[k]; if (b.parent) b.parent.remove(b); b.position.set(0, Math.min(b.userData.lift || 0, lmax), 0); b.rotation.set(0, 0, 0); }
    slots.top.add(boards[ro.top]); if (ro.top === 'esp32') boards.esp32.rotation.y = Math.PI;
    rigVis();
    slots.upper.add(boards[ro.obc]);
    slots.lower.add(boards[ro.hub]);
    rigParts.piCam.visible = sim.camOn;
    wiresReady = true; rebuildWires();
  }

  const attachY = () => ((sim.cubeAct ? RW.tip : 128.5) + geo().top - 99.45) / 1000;   // sling stud tip above the cube centre
  function cubeY() { return rigParts.yClamp - sim.P.wl - attachY(); }
  function updateGeometry() {
    if (!has3D) return;
    rebuildMotor();
    const yc = cubeY(), p = sim.P;
    cube.position.set(0, yc, 0);
    const r = Math.max(p.wd / 2000, 0.00045), y0 = yc + attachY(), y1 = rigParts.yClamp;
    rigParts.wire.scale.set(r, y1 - y0, r); rigParts.wire.position.set(0, (y0 + y1) / 2, 0);
  }

  // ---------------- per-frame scene update
  function updateScene(t) {
    const S = sim.S, p = sim.P, phi = sim.phi();
    cube.rotation.y = -S.thc;
    rigParts.coupling.rotation.y = -phi; rigParts.clamp.rotation.y = -phi; rigParts.shaft.rotation.y = -phi;
    rigParts.magnet.rotation.y = -(S.thm - S.thm0);
    const yc = cube.position.y, y0 = yc + attachY(), y1 = rigParts.yClamp, L = y1 - y0;
    if (sim.rw) rigParts.flywheel.rotation.y = rigParts.rwRear.rotation.y = -sim.wheel();
    if (sim.servo) rigParts.svArm.rotation.y = S.sv - Math.PI / 2;            // servo angle grows counter-clockwise seen from above
    for (const f of rigParts.flags) { const ang = S.thc + (phi - S.thc) * f.f; f.g.position.set(0, y0 + L * f.f, 0); f.g.rotation.y = Math.PI / 2 - ang; }
    const r = Math.max(p.wd / 2000, 0.00045) * 1.25, pos = rigParts.stripe.geometry.attributes.position;
    for (let i = 0; i <= 40; i++) { const f = i / 40, ang = S.thc + (phi - S.thc) * f; pos.setXYZ(i, Math.sin(ang) * r, y0 + L * f, -Math.cos(ang) * r); }
    pos.needsUpdate = true;
    const blink = (b, on) => { if (b && b.userData.led) b.userData.led.material.emissiveIntensity = on || b.userData.steady ? 2.2 : 0.08; };
    const ro = sim.roles;
    blink(boards[ro.top], S.stepRate > 0 && (t % 0.25) < 0.12 || (S.recv && (t * 7 % 1) < 0.1));
    blink(boards[ro.hub], (t * 9 % 1) < 0.45);
    blink(boards[ro.obc], Math.sin(t * 13) + Math.sin(t * 5.3) > 1.1);
  }

  // ---------------- camera views
  let viewAnim = null;
  const VIEWS = {
    all: () => ({ pos: new THREE.Vector3(-0.55, 1.08, 1.78), tgt: new THREE.Vector3(0.28, 0.84, 0) }),
    cube: () => { const y = cubeY(), k = satKey === 'ardusat' ? 0.72 : 1; return { pos: new THREE.Vector3(-0.27 * k, y + 0.13 * k, 0.4 * k), tgt: new THREE.Vector3(0, y + 0.01, 0) }; },
    head: () => sim.cubeAct ? (() => { const y = cubeY() + (geo().top - 99.45) / 1000; return { pos: new THREE.Vector3(-0.2, y + 0.34, 0.27), tgt: new THREE.Vector3(0, y + 0.15, 0) }; })()
      : { pos: new THREE.Vector3(-0.22, yTop + 0.1, 0.34), tgt: new THREE.Vector3(0.05, yTop - 0.01, 0) }
  };
  function setView(name, instant) {
    const v = VIEWS[name]();
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (instant || reduce) { camera.position.copy(v.pos); controls.target.copy(v.tgt); controls.update(); viewAnim = null; return; }
    viewAnim = { t: 0, p0: camera.position.clone(), t0: controls.target.clone(), p1: v.pos, t1: v.tgt };
  }
  function stepView(dt) {
    if (!viewAnim) return;
    viewAnim.t = Math.min(1, viewAnim.t + dt / 0.6); const k = viewAnim.t * viewAnim.t * (3 - 2 * viewAnim.t);
    camera.position.lerpVectors(viewAnim.p0, viewAnim.p1, k); controls.target.lerpVectors(viewAnim.t0, viewAnim.t1, k);
    if (viewAnim.t >= 1) viewAnim = null;
  }

  // ---------------- labels
  const LBL = [            // text, object, offset (m), tab, show-when, near (true = only close to the cube)
    ['NEMA17 + AS5600', () => rigParts.as5600, [0, 0.02, 0], 'mot', () => !sim.cubeAct, false],
    [() => CS.BOARDS[sim.roles.top].short + ' + ' + sim.P.driver, () => rigParts.tmc, [-0.04, 0.03, 0], 'brd', () => !sim.cubeAct, false],
    [() => CS.BOARDS[sim.roles.top].short + ' (' + T('lblGround') + ')', () => slots.top, [0, 0.045, 0], 'brd', () => sim.cubeAct, false],
    [() => T('lblWheel') + ' NEMA17 + ' + sim.P.driver, () => rigParts.flywheel, [0, 0.014, 0], 'mot', () => sim.rw, false],
    [() => T('lblServo') + ' MG996R', () => rigParts.svArm, [0, 0.03, 0], 'mot', () => sim.servo, false],
    [() => T('lblSling'), () => rigParts.flags[1].g, [0.03, 0.03, 0], 'wire', null, false],
    [() => satKey === 'ardusat' ? 'ArduSat 1U' : 'CubeSat 2U', () => cube, () => [0, satKey === 'ardusat' ? 0.1 : 0.15, 0], 'sen', () => !sim.cubeAct, 'far'],
    [() => satKey === 'ardusat' ? 'ArduSat 1U' : 'CubeSat 2U', () => cube, () => [0, satKey === 'ardusat' ? 0.2 : 0.25, 0], 'sen', () => sim.cubeAct, 'far'],
    // on ArduSat the cards stand one behind another, so their labels go to different heights
    [() => CS.BOARDS[sim.roles.obc].short + ' (OBC)', () => slots.upper, () => [0, satKey === 'ardusat' ? 0.041 : 0.03, 0], 'brd', null, true],
    [() => CS.BOARDS[sim.roles.hub].short + ' (' + T('lblHub') + ')', () => slots.lower, () => [0, satKey === 'ardusat' ? -0.006 : 0.024, 0], 'brd', null, true],
    ['MPU-6050', () => rigParts.imu, [0, 0.004, 0], 'sen', null, true],
    ['HMC5883L', () => rigParts.mag, [0, 0.012, 0], 'sen', null, true],
    ['Pi Camera V2', () => rigParts.piCam, () => satKey === 'ardusat' ? [0, -0.018, 0] : [0, 0.016, 0], 'sen', () => sim.camOn && camFacing(), true],
    [() => T('lblBat'), () => rigParts.battery, () => [0, satKey === 'ardusat' ? 0.028 : 0.004, 0], 'sen', null, true],
    [() => T('lblSun'), () => sunFaces[0], [0, -0.012, 0], 'sen', null, true]
  ];
  // the camera looks out of the cube's −Z face: label it only when that face turns towards the viewer
  function camFacing() {
    const c = rigParts.piCam; if (!c) return false;
    const p = c.getWorldPosition(V3(0, 0, 0)), n = V3(0, 0, -1).applyQuaternion(cube.quaternion);
    return camera.position.clone().sub(p).dot(n) > 0;
  }
  function buildLabels() {
    const host = $('labels'); host.innerHTML = '';
    labels = LBL.map(([text, obj, off, tab, show, near]) => {
      const el = document.createElement('div'); el.className = 'lbl';
      el.addEventListener('click', () => openTab(tab)); host.appendChild(el);
      return { el, text, obj, off: typeof off === 'function' ? off : new THREE.Vector3(...off), show, near, last: '' };
    });
  }
  let showLabels = window.innerWidth > 700;
  function updateLabels() {
    const host = $('labels'); host.style.display = showLabels ? '' : 'none';
    if (!showLabels) return;
    const W = $('gl').clientWidth, H = $('gl').clientHeight, v = new THREE.Vector3();
    const close = camera.position.distanceTo(cube.position) < 0.75;
    for (const l of labels) {
      const o = l.obj(), want = l.near === true ? close : l.near === 'far' ? !close : true;
      if (!o || !want || (l.show && !l.show())) { l.el.style.display = 'none'; continue; }
      o.getWorldPosition(v); if (typeof l.off === 'function') v.add(V3(...l.off())); else v.add(l.off); v.project(camera);
      if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) { l.el.style.display = 'none'; continue; }
      const txt = typeof l.text === 'function' ? l.text() : l.text;
      if (txt !== l.last) { l.el.textContent = txt; l.last = txt; }
      l.el.style.display = ''; l.el.style.left = ((v.x * 0.5 + 0.5) * W).toFixed(1) + 'px'; l.el.style.top = ((-v.y * 0.5 + 0.5) * H).toFixed(1) + 'px';
    }
  }

  // ---------------- render with the Pi-camera inset
  function resize() {
    const c = $('gl'), w = c.clientWidth, h = c.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  function render() {
    const c = $('gl'), w = c.clientWidth, h = c.clientHeight;
    renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h);
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
    const iw = Math.round(Math.min(w * (w < 600 ? 0.38 : 0.29), 300)), ih = Math.round(iw * 0.75), x = w - iw - 10, y = 10;
    const tag = $('camtag'), no = $('nocam');
    if (sim.camOn) {
      renderer.setScissorTest(true); renderer.setScissor(x, y, iw, ih); renderer.setViewport(x, y, iw, ih);
      renderer.render(scene, piCam); renderer.setScissorTest(false);
      tag.style.display = ''; tag.style.left = (x + 4) + 'px'; tag.style.top = (h - y - ih + 4) + 'px';
      const hd = Math.round(CS.wrap360(sim.S.thc * R2D)) % 360;
      tag.textContent = iw < 220 ? T('camShort', hd) : T('camLong', hd);
      no.style.display = 'none';
    } else {
      tag.style.display = 'none'; no.style.display = 'grid';
      Object.assign(no.style, { left: x + 'px', top: (h - y - ih) + 'px', width: iw + 'px', height: ih + 'px' });
    }
  }

  // ================================================================== UI
  function openTab(name) {
    document.querySelectorAll('#ctabs .tab').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
    document.querySelectorAll('.console .panel').forEach(p => { p.hidden = p.id !== 'tab-' + name; });
    if (name === 'brd') renderBoards();
    if (name === 'mot') drawTorque();
  }
  function showMode() {
    const m = sim.S.mode === 'calmag' || sim.S.mode === 'calgyro' ? 'hold' : sim.S.mode;
    document.querySelectorAll('#modeSeg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
    document.querySelectorAll('#tab-ctl [data-for]').forEach(el => { el.hidden = !el.dataset.for.split(' ').includes(m); });
    $('modeNote').textContent = sim.servo ? (T('modeNoteSv.' + m, fx(sim.ratio, 1)) || '') : sim.rw ? (T('modeNoteRw.' + m, fx(sim.ratio, 1)) || '') : (T('modeNote.' + m) || '');
    const ob = document.querySelector('#modeSeg button[data-mode=orbit]');
    if (ob) { ob.disabled = sim.servo; ob.title = sim.servo ? T('orbitOffSv') : ''; }
    $('qBtns').hidden = sim.servo; $('svBtns').hidden = !sim.servo; $('reachNote').hidden = !sim.servo;
    svTargetRange();
  }
  // servo: the open-loop target can only go as far as the arm's two ends, counted from the reference set on entering
  const svEnds = () => { const r = sim.S.svRef, k = R2D / sim.ratio; return [-r * k, (Math.PI - r) * k, (Math.PI / 2 - r) * k]; };
  function svTargetRange() {
    const el = $('topTarget'); if (!el) return;
    if (sim.servo) { const [lo, hi] = svEnds(); el.min = Math.ceil(lo); el.max = Math.floor(hi); }
    else { el.min = Math.min(-360, sim.P.topTarget); el.max = Math.max(360, sim.P.topTarget); }
    el.value = sim.P.topTarget;
  }
  const stepKey = () => sim.cubeAct ? (sim.roles.obc === 'esp32' ? 'esp32' : sim.roles.hub) : sim.roles.top;   // board that makes the STEP (or servo) pulses
  // all the words and controls that depend on how the CubeSat is turned
  function applyMethodUI() {
    const rw = sim.rw, sv = sim.servo, top = sim.cubeAct, B = CS.BOARDS, tx = (id, t) => { const el = $(id); if (el) el.textContent = t; };
    const pick = (a, b, c) => sv ? a : rw ? b : c;                // servo, wheel, sling
    document.querySelectorAll('#actSeg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.act === sim.P.act)));
    const one = sim.P.sat === 'ardusat', r = fx(sim.ratio, 1), range = Math.round(180 / sim.ratio);
    document.querySelectorAll('#satSeg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sat === sim.P.sat)));
    tx('satNote', one ? T('satNoteArdu', B[sim.roles.hub].short, B[sim.roles.obc].short, fx(CS.SATS.ardusat.mass, 2)) : T('satNote2u', fx(CS.SATS['2u'].mass, 2)));
    tx('actNote', pick(T('actNoteSv', r, range), T('actNoteRw', r), T('actNoteSling')));
    tx('modePos', pick(T('modePosSv'), T('modePosRw'), T('modePosSling')));
    tx('lblTopTarget', pick(T('lblTargetSv'), T('lblTargetRw'), T('lblTargetSling')));
    tx('orbitNote', rw ? T('orbitNoteRw', fx(sim.ratio * 60 / sim.P.orbitT, 1)) : T('orbitNoteSling'));
    tx('offNote', pick(T('offNoteSv'), T('offNoteRw'), T('offNoteSling')));
    tx('kPhi', pick(T('kPhiSv'), T('kPhiRw'), T('kPhiSling'))); tx('kRpm', pick(T('kRpmSv'), T('kRpmRw'), T('kRpmSling')));
    tx('kAmp', sv ? T('kAmpSv') : T('hudAmp')); tx('kSlip', sv ? T('kSlipSv') : T('hudSlip'));
    tx('viewHead', pick(T('viewHeadSv'), T('viewHeadRw'), T('viewHeadSling')));
    tx('calMag', sv ? T('calMagSv') : T('calMag'));
    tx('chMot', sv ? T('chMotSv') : T('chMot')); tx('chScope', sv ? T('chScopeSv') : T('chScope'));
    $('svGrp').hidden = !sv; $('svLive').hidden = !sv; $('motGrp').hidden = sv; $('motLive').hidden = sv;
    tx('curveHead', sv ? T('svCurve') : T('curveHead')); tx('curveNote', sv ? T('svCurveNote') : T('curveNote'));
    tx('svNote', T('svNote', r, range, fx(sim.Ja * 1e4, 2)));
    $('VsRow').hidden = rw; $('gearRow').hidden = rw; $('rwMotNote').hidden = !rw;
    tx('lblVmax', rw ? T('lblVmaxRw') : T('lblVmaxSling'));
    tx('rwMotNote', T('rwMotNote', Math.round(sim.wMax * 60 / TAU)));
    tx('slingNote', pick(T('slingNoteSv'), T('slingNoteRw'), T('slingNoteSling')));
    tx('hmcWhere', pick(T(one ? 'hmcWhereSvArdu' : 'hmcWhereSv'), T(one ? 'hmcWhereRwArdu' : 'hmcWhereRw'), T('hmcWhereSling')));
    $('encCard').hidden = sv;
    tx('encSub', rw ? T('encSubRw') : T('encSubSling'));
    tx('encWhat', rw ? T('encWhatRw') : T('encWhatSling'));
    tx('topHead', top ? T('topHeadRw') : T('topHeadSling'));
    const sk = stepKey();
    tx('topNote', pick(T('topNoteSv', B[sk].short, sk === sim.roles.obc), T('topNoteRw', B[sk].short, sk === sim.roles.obc), T('topNoteSling')));
    tx('wtNote', one ? T(pick('wtNoteSvArdu', 'wtNoteRwArdu', 'wtNoteSlingArdu')) : T(pick('wtNoteSv', 'wtNoteRw', 'wtNoteSling')));
    tx('codeTopHead', top ? T('codeTopHeadRw') : T('codeTopHeadSling'));
    $('wheelCode').hidden = !top;
    tx('sys1', pick(T('sys1Sv'), T('sys1Rw'), T('sys1Sling')));
    tx('sys2', pick(T('sys2Sv'), T('sys2Rw'), T('sys2Sling')));
    $('eqSling').hidden = top; $('eqRw1').hidden = !rw; $('eqRw2').hidden = !rw;
    $('eqStep1').hidden = sv; $('eqStep2').hidden = sv; for (const id of ['eqSv1', 'eqSv2', 'eqSv3']) $(id).hidden = !sv;
    lastLeg = ''; kdHint(); showMode();
  }
  // switch satellite model: same boards and sensors, rearranged; the mass goes to that model's own
  function setSat(key) {
    if (key === sim.P.sat || !CS.SATS[key]) return;
    sim.set('sat', key); sim.set('mass', CS.SATS[key].mass);
    if (has3D) applyMethod3D();
    placeBoards3D(); syncAll(); applyMethodUI(); renderBoards(); drawTorque(); save();
  }
  // switch between the reaction wheel and the sling: each gets the line it needs, then the whole page follows
  function setMethod(act) {
    if (act === sim.P.act) return;
    sim.set('act', act);
    const L = CS.SLING_FOR[act]; sim.set('wire', L.wire); sim.set('wd', L.wd);
    if (has3D) applyMethod3D();
    placeBoards3D(); syncAll(); fillMs(); applyMethodUI(); renderBoards(); drawTorque(); save();
  }
  function bindRange(id, key, fmtv, after) {
    const el = $(id), out = $(id + 'Out');
    const show = () => { if (out) out.textContent = fmtv(+el.value); };
    el.value = sim.P[key]; show();
    el.addEventListener('input', () => { sim.set(key, +el.value); show(); save(); if (after) after(); });
    return { el, show, sync: () => { el.value = sim.P[key]; show(); } };
  }
  function bindSelect(id, key, opts, num, after) {
    const el = $(id);
    if (opts) el.innerHTML = opts.map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
    el.value = String(sim.P[key]);
    el.addEventListener('change', () => { sim.set(key, num ? +el.value : el.value); save(); if (after) after(); });
    return { el, sync: () => { el.value = String(sim.P[key]); } };
  }
  let binds = [];
  function bindAll() {
    binds = [
      bindRange('topTarget', 'topTarget', v => sgn(v, 0) + '°'),
      bindRange('orbitT', 'orbitT', v => v + ' ' + T('sec'), () => applyMethodUI()),
      bindRange('headingRef', 'headingRef', v => v + '° (' + compass(v) + ')'),
      bindRange('kp', 'kp', v => fx(v, 2)), bindRange('ki', 'ki', v => fx(v, 2)), bindRange('kd', 'kd', v => fx(v, 1) + ' ' + T('sec'), kdHint), bindRange('cfTau', 'cfTau', v => fx(v, 1) + ' ' + T('sec')),
      bindRange('air', 'air', v => fx(v * 1000, 2) + ' mN·m'),
      bindRange('Ipk', 'Ipk', v => { const mx = CS.DRIVERS[sim.P.driver].Ipk; return v > mx ? fx(mx, 2) + ' A (' + T('drvLimit') + ')' : fx(v, 2) + ' A (rms ' + fx(v / Math.SQRT2, 2) + ')'; }, motorChanged),
      bindRange('vmax', 'vmax', v => v + ' ' + T('degPerSec'), motorChanged), bindRange('amax', 'amax', v => v + ' ' + T('degPerSec2')),
      bindRange('ihold', 'ihold', v => Math.round(v * 100) + '%'),
      bindRange('wd', 'wd', v => fx(v, 2) + ' ' + T('mm'), updateGeometry), bindRange('wl', 'wl', v => fx(v, 2) + ' ' + T('m'), updateGeometry),
      bindRange('zeta', 'zeta', v => fx(v, 3)), bindRange('mass', 'mass', v => fx(v, 2) + ' ' + T('kg'), () => applyMethodUI()),
      bindRange('gyroBias', 'gyroBias', v => sgn(v, 1) + ' ' + T('degPerSec')), bindRange('imuR', 'imuR', v => v + ' ' + T('mm')),
      bindRange('magHard', 'magHard', v => fx(v, 1) + ' µT'), bindRange('magCur', 'magCur', v => fx(v, 1) + ' µT/A'),
      bindRange('earthH', 'earthH', v => v + ' µT'),
      bindSelect('motor', 'motor', Object.entries(CS.MOTORS).map(([k, m]) => [k, I18N.simLabel('MOTORS', k, m.label)]), false, () => { updateGeometry(); motorChanged(); }),
      bindSelect('driver', 'driver', Object.entries(CS.DRIVERS).map(([k, d]) => [k, d.label]), false, () => { fillMs(); binds.forEach(b => b.el && b.el.id === 'Ipk' && b.sync()); motorChanged(); if (has3D) rebuildDriver(); }),
      bindSelect('ms', 'ms', null, true, motorChanged),
      bindSelect('Vs', 'Vs', null, true, motorChanged),
      bindSelect('gear', 'gear', null, true, () => { updateGeometry(); motorChanged(); }),
      bindSelect('wire', 'wire', Object.entries(CS.WIRES).map(([k, w]) => [k, I18N.simLabel('WIRES', k, w.label)]), false),
      bindSelect('gyroFs', 'gyroFs', null, true), bindSelect('dlpf', 'dlpf', null, true),
      bindRange('armMass', 'armMass', v => Math.round(v * 1000) + ' g', () => { armWeights3D(); applyMethodUI(); }),
      bindRange('svRate', 'svRate', v => v + ' ' + T('degPerSec')),
      bindSelect('svV', 'svV', null, true, () => { applyMethodUI(); drawTorque(); })
    ];
    fillMs(); kdHint();
    document.querySelectorAll('#actSeg button').forEach(b => b.addEventListener('click', () => setMethod(b.dataset.act)));
    document.querySelectorAll('#satSeg button').forEach(b => b.addEventListener('click', () => setSat(b.dataset.sat)));
    document.querySelectorAll('#modeSeg button').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.mode === 'pos') sim.stopHere();
      // the servo only reaches a few degrees either way: start holding where the CubeSat points now
      if (sim.servo && b.dataset.mode === 'hold' && sim.S.mode !== 'hold') sim.P.headingRef = Math.round(CS.wrap360(sim.S.psiHatU * R2D)) % 360;
      sim.setMode(b.dataset.mode); syncAll(); showMode();
    }));
    document.querySelectorAll('.q').forEach(b => b.addEventListener('click', () => {
      const d = b.dataset.deg, v = d[0] === '+' ? sim.P.topTarget + parseFloat(d) : parseFloat(d);
      if (sim.S.mode !== 'pos') { sim.setMode('pos'); showMode(); }
      sim.set('topTarget', Math.max(-1800, Math.min(1800, v))); const t = $('topTarget'); t.min = Math.min(-360, sim.P.topTarget); t.max = Math.max(360, sim.P.topTarget); binds[0].sync(); save();
    }));
    document.querySelectorAll('.qs').forEach(b => b.addEventListener('click', () => {
      if (sim.S.mode !== 'pos') { sim.stopHere(); sim.setMode('pos'); }
      const [lo, hi, mid] = svEnds(), k = b.dataset.sv;
      const v = k === 'lo' ? lo : k === 'hi' ? hi : k === 'mid' ? mid : Math.max(lo, Math.min(hi, sim.P.topTarget + parseFloat(k)));
      sim.set('topTarget', v); showMode(); binds[0].show(); save();
    }));
    $('pushL').addEventListener('click', () => sim.push(-1));
    $('pushR').addEventListener('click', () => sim.push(1));
    $('calGyro').addEventListener('click', () => { sim.setMode('calgyro'); showMode(); });
    $('calMag').addEventListener('click', () => { sim.setMode('calmag'); showMode(); });
    $('reset').addEventListener('click', () => { sim.reset(); placeBoards3D(); syncAll(); showMode(); });
    $('defaults').addEventListener('click', () => {
      try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
      const sat = sim.P.sat;                         // keep the satellite model that is on screen, with its own mass
      sim.P = Object.assign({}, CS.DEFAULTS, { sat, mass: CS.SATS[sat].mass }); sim.reset(); if (has3D) applyMethod3D(); placeBoards3D(); updateGeometry(); syncAll(); fillMs(); applyMethodUI(); renderBoards();
    });
    $('play').addEventListener('click', () => { paused = !paused; $('play').textContent = paused ? T('play') : T('pause'); $('play').setAttribute('aria-pressed', String(paused)); });
    $('timeScale').addEventListener('change', e => sim.set('timeScale', +e.target.value));
    document.querySelectorAll('.view').forEach(b => b.addEventListener('click', () => {
      document.querySelectorAll('.view').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      if (has3D) setView(b.dataset.view);
    }));
    $('tLabels').setAttribute('aria-pressed', String(showLabels));
    $('tLabels').addEventListener('click', () => { showLabels = !showLabels; $('tLabels').setAttribute('aria-pressed', String(showLabels)); });
    $('tXray').addEventListener('click', () => {
      const on = $('tXray').getAttribute('aria-pressed') !== 'true'; $('tXray').setAttribute('aria-pressed', String(on));
      if (has3D) for (const m of [mats.frame, mats.frameA, mats.solar]) { m.transparent = on; m.opacity = on ? 0.28 : 1; m.depthWrite = !on; m.needsUpdate = true; }
    });
    document.querySelectorAll('#ctabs .tab').forEach(b => b.addEventListener('click', () => openTab(b.dataset.tab)));
    document.querySelectorAll('#topSeg button').forEach(b => b.addEventListener('click', () => {
      sim.set('topBoard', b.dataset.board); save(); placeBoards3D(); applyMethodUI(); renderBoards();
    }));
    document.querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', async () => {
      const txt = $(b.dataset.copy).textContent;
      try { await navigator.clipboard.writeText(txt); b.textContent = T('copied'); } catch (e) { b.textContent = T('copyFail'); }
      setTimeout(() => { b.textContent = T('copy'); }, 1800);
    }));
    document.querySelectorAll('#chTabs .tab').forEach(b => b.addEventListener('click', () => {
      chart = b.dataset.chart;
      document.querySelectorAll('#chTabs .tab').forEach(x => x.setAttribute('aria-selected', String(x === b)));
      $('win').hidden = chart === 'scope'; $('scopeWin').hidden = chart !== 'scope';
    }));
  }
  function syncAll() { binds.forEach(b => b.sync()); $('timeScale').value = String(sim.P.timeScale); }
  function fillMs() {
    const D = CS.DRIVERS[sim.P.driver], el = $('ms');
    el.innerHTML = D.ms.map(m => `<option value="${m}">${m === 1 ? T('fullStep') : '1/' + m}</option>`).join('');
    el.value = String(sim.P.ms);
    $('iholdRow').hidden = !D.ihold;
    $('drvNote').textContent = I18N.simField('DRIVERS', sim.P.driver, 'note', D.note);
  }
  function kdHint() {
    if (sim.servo) {
      $('kdHint').textContent = T('kdHintSv', fx(sim.ratio, 1));
      const [lo, hi] = sim.svReach().map(a => Math.round(CS.wrap360(a * R2D)));
      setText('reachNote', T('reachNote', lo, hi)); return;
    }
    if (sim.rw) { $('kdHint').textContent = T('kdHintRw', fx(sim.ratio, 1)); return; }
    const kd2 = 2 * Math.sqrt(sim.Jc / sim.kw) * Math.sqrt(1 + sim.P.kp) * 0.7;
    $('kdHint').textContent = T('kdHintSling', fx(kd2, 1));
  }
  function motorChanged() { drawTorque(); }
  function placeBoards3D() { if (has3D) placeBoards(); document.querySelectorAll('#topSeg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.board === sim.P.topBoard))); }

  // ---------------- HUD and live panels
  function setText(id, v) { const el = $(id); if (el && el.textContent !== v) el.textContent = v; }
  function updateHud() {
    const S = sim.S, phi = sim.phi() * R2D;
    setText('hHead', Math.round(CS.wrap360(S.thc * R2D)) % 360 + '°');
    setText('hEst', fx(CS.wrap360(S.psiHatU * R2D), 1) + '°');
    setText('hPhi', sim.cubeAct ? sgn(S.wc * R2D, 1) + ' ' + T('degPerSec') : sgn(phi, 1) + '°');
    setText('hTwist', sgn(phi - S.thc * R2D, 1) + '°');
    if (sim.servo) {
      setText('hRpm', fx(S.sv * R2D, 1) + '°'); setText('hAmp', fx(S.svI, 2) + ' A'); setText('hSlip', S.svOn ? S.svUs + ' µs' : '–');
    } else {
      setText('hRpm', sgn(S.wm * 60 / TAU, sim.rw ? 0 : 1) + ' rpm');
      setText('hAmp', fx(Math.hypot(S.ia, S.ib), 2) + ' A');
      setText('hSlip', String(S.slipEvents));
    }
    setText('hTime', fx(S.t, 1) + ' ' + T('sec'));
  }
  let lastAlerts = '';
  function updateAlerts() {
    const S = sim.S, a = [];
    if (S.slipNow) a.push([T('alerts.slip'), '']);
    if (S.starved) a.push([T('alerts.starved', CS.BOARDS[stepKey()].short, sim.bStep.stepMax.toLocaleString()), '']);
    if (sim.rw && sim.closed() && Math.abs(S.wcmd) >= sim.wMax * 0.98) a.push([T('alerts.sat', Math.round(sim.wMax * 60 / TAU)), '']);
    if (sim.servo && S.svSat) a.push([T('alerts.svSat'), '']);
    if (S.cal) a.push([(S.cal.type === 'gyro' ? T('alerts.calGyro', Math.round((S.cal.prog || 0) * 100)) : T('alerts.calMag', Math.round((S.cal.prog || 0) * 100))), 'info']);
    if (S.t - S.msgT < 4) a.push([S.msg === 'gyro' ? T('alerts.doneGyro') : T('alerts.doneMag'), 'info']);
    if (S.Tm > 80) a.push([T('alerts.hot'), '']);
    const st = stress(); if (st > sim.W.allow) a.push([T('alerts.stress'), '']);
    const html = a.map(([t, c]) => `<span class="${c}">${t}</span>`).join('');
    if (html !== lastAlerts) { $('alerts').innerHTML = html; lastAlerts = html; }
  }
  function stress() { const tw = Math.abs(sim.phi() - sim.S.thc); return sim.W.G * (sim.P.wd * 5e-4) * tw / sim.P.wl * (sim.P.wire === 'rope' ? 0.35 : 1); }
  function bar(id, v, max) { const el = $(id); const f = Math.max(-1, Math.min(1, v / max)); el.style.left = (f < 0 ? 50 + f * 50 : 50) + '%'; el.style.width = Math.abs(f * 50) + '%'; }
  function updatePanels() {
    const S = sim.S, p = sim.P, vis = id => !$(id).hidden;
    if (vis('tab-ctl')) {
      kdHint();
      const uncal = !S.gyroCal || !S.magCal;
      setText('calState', T('calState', S.gyroCal, fx(S.gyroBiasEst, 2), S.magCal, uncal ? fx(Math.abs(CS.wrapPi(S.psiHatU - S.thc)) * R2D, 0) : null));
    }
    if (vis('tab-mot') && sim.servo) {
      setText('svAng', fx(S.sv * R2D, 1) + '° (' + T('kSlipSv') + ' → ' + fx(S.svTarget * R2D, 1) + '°)');
      setText('svUs', S.svOn ? S.svUs + ' µs' : '–');
      setText('svSpd', sgn(S.svW * R2D, 0) + ' ' + T('degPerSec'));
      setText('svTq', fx(S.svTau, 3) + ' N·m (' + Math.round(Math.abs(S.svTau) / sim.svTq * 100) + '%)');
      setText('svCur', fx(S.svI, 2) + ' A · ' + fx(S.svI * sim.P.svV, 1) + ' W');
      setText('svRatio', fx(sim.ratio, 2) + ' : 1');
      setText('svRange', '±' + fx(90 / sim.ratio, 1) + '°');
      setText('svBoard', CS.BOARDS[stepKey()].short + (stepKey() === 'uno' ? ' · Timer1 (Servo.h)' : ' · LEDC (ESP32Servo)'));
    } else if (vis('tab-mot')) {
      const Ip = sim.Iset;
      setText('mIa', fx(S.ia, 3) + ' A'); setText('mIb', fx(S.ib, 3) + ' A'); bar('bIa', S.ia, Ip * 1.1); bar('bIb', S.ib, Ip * 1.1);
      setText('mRpm', sgn(S.wm * 60 / TAU, 1) + (sim.rw ? T('rpmWheel') : T('rpmHead', sgn(S.wm * 60 / TAU / p.gear, 1))));
      setText('mLag', sgn(CS.wrapPi(S.eApplied - CS.NR * S.thm) * R2D, 1) + '°');
      setText('mTe', fx(S.Te * 1000, 1) + ' mN·m');
      setText('mBemf', fx(sim.Km * Math.abs(S.wm), 2) + ' V');
      setText('mPcu', fx(S.pcu, 2) + ' W' + (S.holdCut ? T('holdCut') : ''));
      setText('mTemp', fx(S.Tm, 1) + ' °C');
      setText('mSps', Math.round(S.stepRate).toLocaleString() + ' ' + T('spsUnit'));
      setText('mMax', sim.bStep.stepMax.toLocaleString() + ' ' + T('spsUnit') + ' (' + CS.BOARDS[stepKey()].short + ')');
      setText('mErr', sgn(S.encErr, 2) + ' ' + T('fullSteps'));
      setText('mSlip', String(S.slipEvents));
    }
    if (vis('tab-wire')) {
      setText('kOut', (sim.kw * 1000).toFixed(3) + ' mN·m/rad');
      setText('jOut', ((sim.servo ? sim.JcSV + sim.Ja : sim.rw ? sim.JcRW + sim.Jw : sim.Jc) * 1e4).toFixed(2) + ' × 10⁻⁴ kg·m²');
      setText('tnOut', fx(sim.Tn, 2) + ' ' + T('sec'));
      setText('twOut', sgn((sim.phi() - S.thc) * R2D, 1) + '°');
      setText('tqOut', fx(S.tauS * 1000, 2) + ' mN·m');
      const st = stress(); setText('stOut', fx(st / 1e6, 1) + ' MPa (' + T('stressPct', Math.round(st / sim.W.allow * 100)) + ')');
    }
    if (vis('tab-sen')) {
      const k = S.pkt;
      if (k) {
        const gz = k.imu.gz / sim.gyroSens;
        setText('sGz', sgn(gz, 2) + ' ' + T('degPerSec')); setText('sGzRaw', String(k.imu.gz) + ' LSB'); setText('sRate', sgn(-S.wc * R2D, 2) + T('rateUp'));
        setText('sAcc', [k.imu.ax, k.imu.ay, k.imu.az].map(v => fx(v / 16384, 3)).join(', ') + ' g');
        setText('sImuT', fx(k.imu.tr / 340 + 36.53, 1) + ' °C');
        setText('sMag', k.mag.map(v => fx(v / CS.MAG_LSB, 1)).join(', ') + ' µT');
        setText('sMagH', fx(CS.wrap360(S.psiMag * R2D), 1) + '°' + (S.magCal ? T('calAfter') : T('calBefore')));
        setText('sMagE', sgn(CS.wrapPi(S.psiMag - S.thc) * R2D, 1) + '°');
        const names = T('sunNames'), mx = sim.adcMax;
        $('sun4').innerHTML = k.sun.map((c, i) => `<span>${names[i]}</span><div class="bar"><i style="width:${(c / mx * 100).toFixed(1)}%"></i></div><span class="num">${c} (${fx(sim.adcToV(c), 2)} V)</span>`).join('');
        setText('sSunB', fx(k.sun.reduce((a, c) => a + sim.adcToV(c), 0) / 4, 2) + T('sunRoom'));
        setText('sDs', fx(k.temp, 4) + ' °C');
        setText('sV', fx(k.inaV, 3) + ' V'); setText('sI', fx(k.inaI, 1) + ' mA'); setText('sP', fx(k.inaV * k.inaI / 1000, 2) + ' W');
        setText('sSoc', Math.round(S.soc * 100) + '%'); setText('sRun', fx(S.soc * 3.0 / Math.max(0.05, S.ibatt), 1) + ' ' + T('hr'));
      }
      setText('adcInfo', sim.bHub.adc.esp ? T('adcEsp') : T('adcUno'));
      setText('sEnc', S.enc + ' / 4096 (' + fx(S.enc / 4096 * 360, 1) + '°)');
      setText('sEncE', sgn(S.encErr, 2) + ' ' + T('fullSteps'));
      setText('sCam', sim.camOn ? T('camOn') : T('camOff'));
    }
    if (vis('tab-brd')) updateLinkKv();
  }

  // ---------------- torque–speed curve
  function fitCanvas(cv) {
    const r = cv.parentElement.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.max(10, Math.round(r.width)), H = Math.max(10, Math.round(r.height));
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); return { g, W, H };
  }
  function drawTorque() {
    const cv = $('tsCurve'); if (!cv || $('tab-mot').hidden) return;
    const { g, W, H } = fitCanvas(cv), ink = css('--ink'), mute = css('--mute'), line = css('--line'), cob = css('--cobalt'), red = css('--red');
    const ml = 46, mr = 10, mt = 8, mb = 26, pw = W - ml - mr, ph = H - mt - mb;
    if (sim.servo) {                                 // straight line from stall torque to no-load speed
      const w0 = sim.svW0 * R2D, xmax = Math.ceil(w0 / 100) * 100, ymax = Math.ceil(sim.svTq * 4) / 4;
      g.font = '13px "IBM Plex Sans Thai", sans-serif'; g.fillStyle = mute; g.strokeStyle = line; g.lineWidth = 1;
      for (let k = 0; k <= 4; k++) { const y = mt + ph - ph * k / 4; g.beginPath(); g.moveTo(ml, y); g.lineTo(ml + pw, y); g.stroke(); g.textAlign = 'right'; g.fillText(fx(ymax * k / 4, 2), ml - 6, y + 4); }
      for (let k = 0; k <= 4; k++) { const x = ml + pw * k / 4; g.textAlign = 'center'; g.fillText(String(xmax * k / 4), x, H - 8); }
      g.textAlign = 'left'; g.fillText('N·m', ml + 6, mt + 12); g.textAlign = 'right'; g.fillText(T('svTorqueX'), ml + pw, mt + 12);
      g.strokeStyle = cob; g.lineWidth = 2.5; g.beginPath();
      g.moveTo(ml, mt + ph - ph * sim.svTq / ymax); g.lineTo(ml + pw * w0 / xmax, mt + ph); g.stroke();
      const S = sim.S, v = Math.abs(S.svW) * R2D, tq = Math.abs(S.svTau), x = ml + pw * Math.min(1, v / xmax), y = mt + ph - ph * Math.min(1, tq / ymax);
      g.fillStyle = red; g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill();
      g.fillStyle = ink; g.textAlign = v / xmax > 0.6 ? 'right' : 'left'; g.fillText(T('torqueNow'), x + (v / xmax > 0.6 ? -9 : 9), y - 7);
      return;
    }
    const xmax = 20, ymax = Math.ceil(sim.Km * sim.Iset * 1000 / 50) * 50 || 50;
    g.font = '13px "IBM Plex Sans Thai", sans-serif'; g.fillStyle = mute; g.strokeStyle = line; g.lineWidth = 1;
    for (let k = 0; k <= 4; k++) { const y = mt + ph - ph * k / 4; g.beginPath(); g.moveTo(ml, y); g.lineTo(ml + pw, y); g.stroke(); g.textAlign = 'right'; g.fillText(String(Math.round(ymax * k / 4)), ml - 6, y + 4); }
    for (let k = 0; k <= 4; k++) { const x = ml + pw * k / 4; g.textAlign = 'center'; g.fillText(String(xmax * k / 4), x, H - 8); }
    g.textAlign = 'left'; g.fillText('mN·m', 4, mt + 10); g.textAlign = 'right'; g.fillText(T('torqueX'), ml + pw, mt + 12);
    g.strokeStyle = cob; g.lineWidth = 2.5; g.beginPath();
    for (let i = 0; i <= 120; i++) { const v = xmax * i / 120, tq = sim.pullout(v) * 1000, x = ml + pw * v / xmax, y = mt + ph - ph * Math.min(1, tq / ymax); i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
    const S = sim.S, v = Math.abs(S.wm) / TAU, tq = Math.abs(S.Te) * 1000;
    const x = ml + pw * Math.min(1, v / xmax), y = mt + ph - ph * Math.min(1, tq / ymax);
    g.fillStyle = red; g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill();
    g.fillStyle = ink; g.textAlign = v / xmax > 0.6 ? 'right' : 'left'; g.fillText(T('torqueNow'), x + (v / xmax > 0.6 ? -9 : 9), y - 7);
  }

  // ---------------- boards tab
  function boardCard(key, role) {
    const en = I18N.getLang() === 'en', b = CS.BOARDS[key];
    const cpu = I18N.simField('BOARDS', key, 'cpu', b.cpu), radio = I18N.simField('BOARDS', key, 'radio', b.radio), stepLib = I18N.simField('BOARDS', key, 'stepLib', b.stepLib);
    const rows = en
      ? [['CPU', cpu], ['RAM', b.ram], ['ADC', b.adc ? b.adc.bits + '-bit ' + b.adc.vref + ' V' : 'None (requires ADS1115)'], ['Wireless', radio], ['I/O Level', b.io], ['Power', b.power]]
      : [['ซีพียู', cpu], ['แรม', b.ram], ['ADC', b.adc ? b.adc.bits + ' บิต ' + b.adc.vref + ' V' : 'ไม่มี (ต้องใช้ ADS1115)'], ['สัญญาณไร้สาย', radio], ['ระดับขา I/O', b.io], ['กำลังไฟ', b.power]];
    if (sim.servo && key === stepKey() && role !== 'top') {
      const esp = key === 'esp32';
      rows.push(
        [en ? 'Servo Pulses' : 'พัลส์เซอร์โว', esp ? (en ? 'LEDC hardware PWM, 50 Hz, 16-bit (ESP32Servo)' : 'PWM ฮาร์ดแวร์ LEDC 50 Hz 16 บิต (ESP32Servo)') : (en ? 'Timer1 interrupt, 50 Hz, 0.5 µs ticks (Servo.h)' : 'อินเทอร์รัปต์ Timer1 50 Hz ละเอียด 0.5 µs (Servo.h)')],
        [en ? 'Pulse Jitter' : 'จังหวะพัลส์สั่น', esp ? (en ? '< 0.5 µs' : 'ต่ำกว่า 0.5 µs') : (en ? 'Mostly < 1 µs; a few µs now and then when another interrupt holds up Timer1' : 'ส่วนใหญ่ต่ำกว่า 1 µs บางครั้งคลาดไม่กี่ µs เมื่ออินเทอร์รัปต์อื่นมาขวาง Timer1')]
      );
    } else if (sim.rw ? key === stepKey() && role !== 'top' : !sim.cubeAct && role === 'top') {
      rows.push(
        [en ? 'STEP Generation' : 'สร้างพัลส์ STEP', (en ? 'Up to ~' : 'สูงสุดราว ') + b.stepMax.toLocaleString() + ' ' + T('spsUnit')],
        [en ? 'Pulse Method' : 'วิธีสร้างพัลส์', stepLib],
        [en ? 'Pulse Jitter' : 'จังหวะพัลส์สั่น', b.jit.p ? (en ? `~${Math.round(b.jit.base * 1e6)} µs, spikes up to ${Math.round(b.jit.spike * 1e6)} µs` : 'ราว ' + Math.round(b.jit.base * 1e6) + ' µs บางครั้งถึง ' + Math.round(b.jit.spike * 1e6) + ' µs') : (en ? '< 1 µs' : 'ต่ำกว่า 1 µs')]
      );
    }
    if (role === 'obc') rows.push([en ? 'PID Loop Rate' : 'รอบคำนวณ PID', b.obcHz + (en ? ' Hz (jitter ~' : ' ครั้ง/วิ (สั่นราว ') + fx(b.obcJit * 1000, 1) + ' ms)']);
    if (role === 'hub') rows.push([en ? 'Sensor Read Rate' : 'อ่านเซนเซอร์', b.hubHz + (en ? ' Hz' : ' ครั้ง/วิ')]);
    const wheel = sim.rw && key === stepKey() && role !== 'top';
    const servo = sim.servo && key === stepKey() && role !== 'top';
    const roleTxt = sim.servo ? (en ? {
          top: 'On rig: Ground station, sends mode and target heading up and receives telemetry over wireless link.',
          obc: 'In CubeSat: OBC fuses sensors and runs the attitude loop' + (servo ? ', and sends the servo its PWM pulses itself' : ', then sends servo angles to the Sensor Hub') + (key === 'rpi' ? ', plus runs Pi Camera.' : '.'),
          hub: 'In CubeSat: Reads all sensors and streams packets to OBC' + (servo ? ', and sends the servo its PWM pulses as OBC commands.' : '.')
        }[role] : {
          top: 'บนแท่น: สถานีภาคพื้น ส่งโหมดและทิศเป้าหมายขึ้นไป รับข้อมูลกลับทางลิงก์ไร้สาย',
          obc: 'ในดาวเทียม: OBC รวมค่าเซนเซอร์ คุมทิศ' + (servo ? ' แล้วส่งพัลส์ PWM ให้เซอร์โวเอง' : ' แล้วส่งมุมเซอร์โวให้บอร์ดอ่านเซนเซอร์') + (key === 'rpi' ? ' และต่อกล้อง' : ''),
          hub: 'ในดาวเทียม: อ่านเซนเซอร์ทุกตัว ส่งแพ็กเก็ตให้ OBC' + (servo ? ' และส่งพัลส์ PWM ให้เซอร์โวตามที่ OBC สั่ง' : '')
        }[role]) : en
      ? (sim.rw ? {
          top: 'On rig: Ground station, sends mode and target heading up and receives telemetry over wireless link.',
          obc: 'In CubeSat: OBC fuses sensors and runs PID' + (wheel ? ', and generates STEP pulses for the wheel ' + sim.P.driver : ', then sends wheel speed to the Sensor Hub') + (key === 'rpi' ? ', plus runs Pi Camera.' : '.'),
          hub: 'In CubeSat: Reads all sensors including wheel AS5600 and streams packets to OBC' + (wheel ? ', and drives wheel ' + sim.P.driver + ' per OBC speed commands.' : '.')
        }[role]
        : {
          top: 'On rig: Generates STEP pulses for ' + sim.P.driver + ' and reads AS5600.',
          obc: 'In CubeSat: OBC fuses sensors, runs PID, and sends angle commands up to the rig' + (key === 'rpi' ? ', plus runs Pi Camera.' : '.'),
          hub: 'In CubeSat: Reads all sensors and streams packets to OBC.'
        }[role])
      : (sim.rw ? {
          top: 'บนแท่น: สถานีภาคพื้น ส่งโหมดและทิศเป้าหมายขึ้นไป รับข้อมูลกลับทางลิงก์ไร้สาย',
          obc: 'ในดาวเทียม: OBC รวมค่าเซนเซอร์ คำนวณ PID' + (wheel ? ' แล้วสร้างพัลส์ STEP ให้ ' + sim.P.driver + ' ของล้อเอง' : ' แล้วส่งความเร็วล้อให้บอร์ดอ่านเซนเซอร์') + (key === 'rpi' ? ' และต่อกล้อง' : ''),
          hub: 'ในดาวเทียม: อ่านเซนเซอร์ทุกตัวรวม AS5600 ของล้อ ส่งแพ็กเก็ตให้ OBC' + (wheel ? ' และสร้างพัลส์ STEP ให้ ' + sim.P.driver + ' ตามความเร็วล้อที่ OBC สั่ง' : '')
        }[role]
        : {
          top: 'บนแท่น: สร้างพัลส์ให้ ' + sim.P.driver + ' และอ่าน AS5600',
          obc: 'ในดาวเทียม: OBC รวมค่าเซนเซอร์ คำนวณ PID ส่งคำสั่งขึ้นแท่น' + (key === 'rpi' ? ' และต่อกล้อง' : ''),
          hub: 'ในดาวเทียม: อ่านเซนเซอร์ทุกตัวแล้วส่งแพ็กเก็ตให้ OBC'
        }[role]);
    return `<div class="card"><h3>${b.label}</h3><p class="note">${roleTxt}</p><dl class="kv">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></div>`;
  }
  // the connections drawn in 3D, as a build table
  function wireTable() {
    const en = I18N.getLang() === 'en', ro = sim.roles, drv = sim.P.driver, B = CS.BOARDS;
    const pinLabel = en ? 'pin' : 'ขา';
    const pinName = { esp32: { IO18: 'GPIO18', IO19: 'GPIO19', IO23: 'GPIO23', V33: '3V3', GND: 'GND', IO21: 'GPIO21', IO22: 'GPIO22', V5: '5V', GND_T: 'GND', GND_B: 'GND',
        IO4: 'GPIO4', IO32: 'GPIO32', IO33: 'GPIO33', IO34: 'GPIO34', IO35: 'GPIO35', IO16: 'GPIO16 (RX2)', IO17: 'GPIO17 (TX2)' },
      uno: { D2: 'D2', D5: 'D5', D8: 'D8', D9: 'D9', IOREF: 'IOREF (5V)', V5: '5V', GND1: 'GND', GND_T: 'GND', GND2: 'GND', SDA: 'SDA', SCL: 'SCL', V33: '3.3V', D4: 'D4', D0: 'D0 (RX)', D1: 'D1 (TX)', A0: 'A0', A1: 'A1', A2: 'A2', A3: 'A3' },
      rpi: { GPIO18: `GPIO18 (${pinLabel} 12)`, GPIO23: `GPIO23 (${pinLabel} 16)`, GPIO24: `GPIO24 (${pinLabel} 18)`, V33: `3V3 (${pinLabel} 1)`, GND14: `GND (${pinLabel} 14)`, SDA: `GPIO2 SDA (${pinLabel} 3)`, SCL: `GPIO3 SCL (${pinLabel} 5)`, V5: `5V (${pinLabel} 2)`, GND: `GND (${pinLabel} 6)` } };
    const nm = (k, p) => B[k].short + ' ' + (pinName[k][p] || p);
    const col = en
      ? { red: ['#d42a20', 'Red'], black: ['#1e1e21', 'Black'], blue: ['#2766d8', 'Blue'], yellow: ['#efc21a', 'Yellow'], green: ['#22994a', 'Green'],
          gray: ['#8e949c', 'Gray'], orange: ['#ef7b18', 'Orange'], purple: ['#7c45bd', 'Purple'], brown: ['#7b4b26', 'Brown'], white: ['#ecebe6', 'White'], cable: ['#2b2d32', 'USB Cable'], ffc: ['#efede3', '15-pin FFC'] }
      : { red: ['#d42a20', 'แดง'], black: ['#1e1e21', 'ดำ'], blue: ['#2766d8', 'น้ำเงิน'], yellow: ['#efc21a', 'เหลือง'], green: ['#22994a', 'เขียว'],
          gray: ['#8e949c', 'เทา'], orange: ['#ef7b18', 'ส้ม'], purple: ['#7c45bd', 'ม่วง'], brown: ['#7b4b26', 'น้ำตาล'], white: ['#ecebe6', 'ขาว'], cable: ['#2b2d32', 'สาย USB'], ffc: ['#efede3', 'สายแพ 15 เส้น'] };
    const R = [], head = t => R.push(`<tr><th colspan="3">${t}</th></tr>`);
    const row = (a, b, c) => R.push(`<tr><td>${a}</td><td>${b}</td><td><i style="background:${col[c][0]}"></i>${col[c][1]}</td></tr>`);
    const T_sig = RIG_SIG[ro.top], k = ro.top;
    if (sim.servo) {
      const sk = stepKey(), pin = sk === 'uno' ? 'D9' : 'IO18';
      head((en ? 'On Rig · ' : 'บนแท่น · ') + B[k].label + (en ? ' (Ground Station)' : ' (สถานีภาคพื้น)'));
      if (k === 'uno') { row('HC-05 TXD', nm('uno', 'D0'), 'brown'); row('HC-05 RXD', nm('uno', 'D1') + (en ? ' (via 5 → 3.3 V divider)' : ' (ผ่านตัวต้านทานแบ่งแรงดัน 5 → 3.3 V)'), 'orange'); row('HC-05 VCC / GND', nm('uno', 'V5') + (en ? ' / GND via breadboard' : ' / GND ผ่านเบรดบอร์ด'), 'red'); }
      row(B[k].short + (en ? ' USB Port' : ' ช่อง USB'), en ? '5 V USB charger' : 'ที่ชาร์จ 5 V บนปลั๊กพ่วง', 'cable');
      head((en ? 'CubeSat Top · MG996R Servo + Weighted Arm (pulses from ' : 'บนหัวดาวเทียม · เซอร์โว MG996R + แขนถ่วง (พัลส์จาก ') + B[sk].short + ')');
      row(nm(sk, pin), (en ? 'Servo header signal pin' : 'ขาสัญญาณของหัวเซอร์โว') + (sk === 'esp32' ? (en ? ' (3.3 V logic is enough for the MG996R)' : ' (ลอจิก 3.3 V สั่ง MG996R ได้)') : ''), 'orange');
      row(en ? '2S Batt after switch & INA219 (LM2596 IN+)' : 'แบต 2S หลังสวิตช์และ INA219 (ขา IN+ ของ LM2596)', en ? 'UBEC IN+ (output jumper set to 6 V)' : 'UBEC ขาเข้า + (จัมเปอร์ขาออกตั้งที่ 6 V)', 'red');
      row(en ? '2S Batt− (LM2596 IN−)' : 'แบต 2S ขั้วลบ (ขา IN− ของ LM2596)', en ? 'UBEC IN− (also the boards’ ground, so the signal has its return)' : 'UBEC ขาเข้า − (เป็นกราวด์เดียวกับบอร์ด สัญญาณจึงมีทางไหลกลับ)', 'black');
      row(en ? 'UBEC OUT+ 6 V / OUT−' : 'UBEC ขาออก + 6 V / −', en ? 'Servo header + / − with 470 µF across' : 'หัวเซอร์โวขา + / − คร่อมตัวเก็บประจุ 470 µF', 'red');
      row(en ? 'Servo lead: brown / red / orange' : 'สายเซอร์โว น้ำตาล / แดง / ส้ม', en ? 'Header GND / +6 V / signal' : 'หัวเซอร์โว GND / +6 V / สัญญาณ', 'brown');
    } else if (sim.rw) {
      const sk = stepKey(), W = sk === 'uno' ? { STEP: 'D2', DIR: 'D5', EN: 'D8', VDD: 'IOREF' } : { STEP: 'IO18', DIR: 'IO19', EN: 'IO23', VDD: 'V33' };
      head((en ? 'On Rig · ' : 'บนแท่น · ') + B[k].label + (en ? ' (Ground Station)' : ' (สถานีภาคพื้น)'));
      if (k === 'uno') { row('HC-05 TXD', nm('uno', 'D0'), 'brown'); row('HC-05 RXD', nm('uno', 'D1') + (en ? ' (via 5 → 3.3 V divider)' : ' (ผ่านตัวต้านทานแบ่งแรงดัน 5 → 3.3 V)'), 'orange'); row('HC-05 VCC / GND', nm('uno', 'V5') + (en ? ' / GND via breadboard' : ' / GND ผ่านเบรดบอร์ด'), 'red'); }
      row(B[k].short + (en ? ' USB Port' : ' ช่อง USB'), en ? '5 V USB charger' : 'ที่ชาร์จ 5 V บนปลั๊กพ่วง', 'cable');
      head((en ? 'CubeSat Top · Reaction Wheel + ' : 'บนหัวดาวเทียม · ล้อปฏิกิริยา + ') + drv + (en ? ' (from ' : ' (สั่งจาก ') + B[sk].short + ')');
      row(nm(sk, W.STEP), drv + ' STEP', 'yellow'); row(nm(sk, W.DIR), drv + ' DIR', 'green'); row(nm(sk, W.EN), drv + ' EN', 'gray');
      row(sk === 'esp32' && sk === ro.hub ? (en ? 'I²C heat-shrink 3.3 V rail (from ' : 'ท่อหด I²C เส้น 3.3 V (มาจาก ') + nm('esp32', 'V33') + ')' : nm(sk, W.VDD), drv + (en ? ' VDD (logic)' : ' VDD (ไฟเลี้ยงลอจิก)'), 'orange');
      row(en ? '2S Batt after switch & INA219 (LM2596 IN+)' : 'แบต 2S หลังสวิตช์และ INA219 (ขา IN+ ของ LM2596)', drv + (en ? ' VMOT (with 100 µF cap)' : ' VMOT (คร่อมตัวเก็บประจุ 100 µF)'), 'red');
      row(en ? '2S Batt− (LM2596 IN−)' : 'แบต 2S ขั้วลบ (ขา IN− ของ LM2596)', drv + (en ? ' GND (shared ground)' : ' GND (กราวด์ร่วมกับบอร์ด)'), 'black');
      if (drv !== 'TMC2209') row(drv + ' RESET', drv + (en ? ' SLEEP (bridged under PCB)' : ' SLEEP (เชื่อมใต้แผ่นวงจร)'), 'orange');
      row(en ? 'Motor A+ / A− (JST-PH)' : 'มอเตอร์ A+ / A− (JST-PH)', (en ? 'PCB JST-XH → ' : 'JST-XH บนแผ่นวงจร → ') + drv + ' 1A / 1B', 'black');
      row(en ? 'Motor B+ / B−' : 'มอเตอร์ B+ / B−', 'JST-XH → ' + drv + ' 2A / 2B', 'red');
      row(en ? 'AS5600 VIN / GND (under motor)' : 'AS5600 VIN / GND (ใต้มอเตอร์)', en ? 'I²C heat-shrink 3.3 V / GND' : 'ท่อหด I²C เส้น 3.3 V / GND', 'red');
      row('AS5600 SDA / SCL', en ? 'I²C heat-shrink SDA / SCL' : 'ท่อหด I²C เส้น SDA / SCL', 'blue');
    } else {
      head((en ? 'On Rig · ' : 'บนแท่น · ') + B[k].label + ' + ' + drv);
      row(nm(k, T_sig.STEP), drv + ' STEP', 'yellow'); row(nm(k, T_sig.DIR), drv + ' DIR', 'green'); row(nm(k, T_sig.EN), drv + ' EN', 'gray');
      row(nm(k, T_sig.VDD), drv + (en ? ' VDD & AS5600 VIN' : ' VDD และ AS5600 VIN'), 'red'); row(nm(k, T_sig.GND), drv + (en ? ' GND & AS5600 GND' : ' GND และ AS5600 GND'), 'black');
      row(nm(k, T_sig.SDA), 'AS5600 SDA', 'blue'); row(nm(k, T_sig.SCL), 'AS5600 SCL', 'purple');
      if (drv !== 'TMC2209') row(drv + ' RESET', drv + (en ? ' SLEEP (breadboard jumper)' : ' SLEEP (จัมเปอร์บนเบรดบอร์ด)'), 'orange');
      row(en ? 'Motor A+ / A−' : 'มอเตอร์ A+ / A−', drv + ' 1A / 1B', 'black'); row(en ? 'Motor B+ / B−' : 'มอเตอร์ B+ / B−', drv + ' 2A / 2B', 'red');
      row(en ? '24 V Supply +V' : 'แหล่งจ่าย 24 V +V', drv + (en ? ' VMOT (with 100 µF cap)' : ' VMOT (คร่อมตัวเก็บประจุ 100 µF)'), 'red'); row(en ? '24 V Supply −V' : 'แหล่งจ่าย 24 V −V', drv + ' GND', 'black');
      if (k === 'uno') { row('HC-05 TXD', nm('uno', 'D0'), 'brown'); row('HC-05 RXD', nm('uno', 'D1') + (en ? ' (via 5 → 3.3 V divider)' : ' (ผ่านตัวต้านทานแบ่งแรงดัน 5 → 3.3 V)'), 'orange'); row('HC-05 VCC / GND', en ? '5V / GND on breadboard' : '5V / GND บนเบรดบอร์ด', 'red'); }
      row(B[k].short + (en ? ' USB Port' : ' ช่อง USB'), en ? '5 V USB charger' : 'ที่ชาร์จ 5 V บนปลั๊กพ่วง', 'cable');
    }
    const H = HUB_SIG[ro.hub], h = ro.hub;
    head((en ? 'In CubeSat · ' : 'ในดาวเทียม · ') + B[ro.obc].short + ' (OBC) + ' + B[h].short + (en ? ' (Sensor Hub)' : ' (อ่านเซนเซอร์)'));
    row(en ? '2S Batt+' : 'แบต 2S ขั้วบวก', en ? 'Switch → INA219 Vin+' : 'สวิตช์ → INA219 Vin+', 'red'); row('INA219 Vin−', 'LM2596 IN+', 'red'); row(en ? '2S Batt−' : 'แบต 2S ขั้วลบ', 'LM2596 IN−', 'black');
    row(en ? 'LM2596 OUT+ (set 5.1 V)' : 'LM2596 OUT+ (ตั้งไว้ 5.1 V)', nm(h, H.V5) + (en ? ' & ' : ' และ ') + (ro.obc === 'rpi' ? nm('rpi', 'V5') : nm('esp32', 'V5')), 'red');
    row('LM2596 OUT−', nm(h, H.G5) + (en ? ' & OBC GND' : ' และ GND ของ OBC'), 'black');
    const one = sim.P.sat === 'ardusat';
    row(nm(h, H.SDA) + ' / ' + nm(h, H.SCL), (en ? 'SDA / SCL of MPU-6050, INA219, HMC5883L' : 'SDA / SCL ของ MPU-6050, INA219, HMC5883L') + (sim.rw ? (en ? ' & AS5600' : ' และ AS5600') : '')
      + (one ? (en ? ' (heat-shrink bus; INA219 wires soldered straight into its holes)' : ' (ต่อรวมในท่อหด สาย INA219 บัดกรีเข้ารูบนบอร์ดโดยตรง)') : (en ? ' (heat-shrink bus)' : ' (ต่อรวมในท่อหด)')), 'blue');
    row(nm(h, H.VCC) + ' / ' + nm(h, H.GND), en ? 'VCC / GND of I²C sensors & DS18B20' : 'VCC / GND ของเซนเซอร์ I²C และ DS18B20', 'red');
    row(en ? 'Photodiodes F, B, L, R' : 'โฟโตไดโอด หน้า หลัง ซ้าย ขวา', H.SUN.map(p => pinName[h][p]).join(', ') + (en ? ' of ' : ' ของ ') + B[h].short + (en ? ' (common GND to ' : ' (กราวด์รวมไปที่ ') + nm(h, H.GS) + ')', 'white');
    row('DS18B20 DQ', nm(h, H.DS), 'yellow');
    // ArduSat: no room for a USB plug between the cards, so the hub talks to the OBC over UART
    const div = en ? ' via a 1 kΩ / 2 kΩ divider (5 → 3.3 V), heat-shrunk inline' : ' ผ่านตัวแบ่งแรงดัน 1 kΩ / 2 kΩ (5 → 3.3 V) หุ้มท่อหดกลางสาย';
    const rxd = `Raspberry Pi GPIO15 RXD (${pinLabel} 10)`, txd = `Raspberry Pi GPIO14 TXD (${pinLabel} 8)`, divG = en ? 'Divider ground leg' : 'ขากราวด์ของตัวแบ่งแรงดัน';
    if (ro.obc === 'rpi' && !one) row(en ? 'Raspberry Pi USB-A' : 'Raspberry Pi ช่อง USB-A', B[h].short + (en ? ' USB (serial)' : ' ช่อง USB (ซีเรียล)'), 'cable');
    else if (ro.obc === 'rpi' && h === 'uno') { row(nm('uno', 'D1'), rxd + div, 'green'); row(divG, `Raspberry Pi GND (${pinLabel} 9)`, 'black'); row(txd, nm('uno', 'D0'), 'orange'); }
    else if (ro.obc === 'rpi') { row(nm('esp32', 'IO17'), rxd + (en ? ', both 3.3 V, wired directly' : ' ไฟ 3.3 V ทั้งคู่ ต่อตรงได้'), 'green'); row(txd, nm('esp32', 'IO16'), 'orange'); }
    else { row(nm('uno', 'D1'), nm('esp32', 'IO16') + (one ? div : (en ? ' (via 5 → 3.3 V divider)' : ' (ผ่านตัวต้านทานแบ่งแรงดัน 5 → 3.3 V)')), 'green'); if (one) row(divG, nm('esp32', 'GND'), 'black'); row(nm('uno', 'D0'), nm('esp32', 'IO17'), 'orange'); }
    if (ro.obc === 'rpi') row('Pi Camera V2', en ? 'Raspberry Pi CSI port' : 'ช่อง CSI ของ Raspberry Pi', 'ffc');
    return `<table class="wt">${R.join('')}</table>`;
  }
  function renderBoards() {
    const en = I18N.getLang() === 'en', ro = sim.roles, B = CS.BOARDS, A = T('arch');
    $('boardCards').innerHTML = boardCard(ro.top, 'top') + boardCard(ro.obc, 'obc') + boardCard(ro.hub, 'hub');
    const boxR = (x, y, w, h, t, sub, hot) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="${hot ? 'var(--cobalt)' : 'var(--zone)'}" stroke="var(--line)"/><text x="${x + w / 2}" y="${y + (sub ? h / 2 - 3 : h / 2 + 4)}" text-anchor="middle" style="${hot ? 'fill:#fff;stroke:none' : ''}">${t}</text>` + (sub ? `<text x="${x + w / 2}" y="${y + h / 2 + 13}" text-anchor="middle" style="font-size:11px;${hot ? 'fill:#fff;stroke:none' : ''}">${sub}</text>` : '');
    const ln = (x1, y1, x2, y2, t, dash, tx, ty) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="var(--mute)" stroke-width="1.6" ${dash ? 'stroke-dasharray="5 4"' : ''}/>` + (t ? `<text x="${tx}" y="${ty}" style="font-size:11.5px">${t}</text>` : '');
    let s;
    if (sim.cubeAct) {
      const sk = stepKey(), fromObc = sk === ro.obc, sx = fromObc ? 70 : 220;
      s = `<text x="6" y="16" style="font-weight:600">${A.onRig}</text><text x="182" y="16" style="font-weight:600">${A.onHead}</text><text x="6" y="176" style="font-weight:600">${A.inCube}</text>`;
      if (sim.servo) {
        s += ln(sx, 190, 360, 66, A.pwm, false, fromObc ? 196 : 300, 140) + ln(282, 46, 320, 46, '6 V', false, 289, 39);
        s += boxR(10, 26, 110, 40, B[ro.top].short, A.gs) + boxR(182, 26, 100, 40, A.ubec) + boxR(320, 26, 110, 40, A.svArm);
      } else {
        s += ln(sx, 190, 232, 66, 'STEP/DIR', false, fromObc ? 162 : 232, 150) + ln(282, 46, 320, 46, 'A/B', false, 290, 39) + ln(375, 66, 375, 86, '', false);
        s += boxR(10, 26, 110, 40, B[ro.top].short, A.gs) + boxR(182, 26, 100, 40, CS.DRIVERS[sim.P.driver].label, A.wDrv) + boxR(320, 26, 110, 40, A.motorWheel) + boxR(320, 86, 110, 30, A.encWheel);
      }
      s += ln(40, 66, 40, 190, '', true) + `<text x="46" y="112" style="font-size:11.5px">${ro.link.label}</text><text x="46" y="128" id="archLink" style="font-size:11.5px"></text>`;
      s += boxR(10, 190, 120, 40, B[ro.obc].short, 'OBC', fromObc) + boxR(170, 190, 100, 40, B[ro.hub].short, A.hub, !fromObc);
    } else {
      s = `<text x="6" y="16" style="font-weight:600">${A.onRig}</text><text x="6" y="176" style="font-weight:600">${A.inCube}</text>`;
      s += ln(120, 46, 182, 46, 'STEP/DIR', false, 124, 39) + ln(272, 46, 320, 46, 'A/B', false, 285, 39) + ln(375, 66, 375, 86, '', false) + ln(120, 58, 320, 101, 'I²C', false, 215, 90);
      s += boxR(10, 26, 110, 40, B[ro.top].short, A.ctrlMotor, true) + boxR(182, 26, 90, 40, CS.DRIVERS[sim.P.driver].label, A.drv) + boxR(320, 26, 110, 40, 'NEMA17') + boxR(320, 86, 110, 30, 'AS5600');
      s += ln(100, 66, 100, 190, '', true) + `<text x="108" y="128" style="font-size:11.5px">${ro.link.label}</text><text x="108" y="144" id="archLink" style="font-size:11.5px"></text>`;
      s += boxR(10, 190, 120, 40, B[ro.obc].short, 'OBC') + boxR(170, 190, 100, 40, B[ro.hub].short, A.hub);
    }
    s += ln(130, 210, 170, 210, ro.serial.baud >= 900000 ? 'UART' : A.serial, false, 133, 204);
    const sens = [['MPU-6050', 'I²C'], ['HMC5883L', 'I²C'], ['INA219', 'I²C'], [A.sun4, 'ADC'], ['DS18B20', '1-Wire']];
    sens.forEach(([n, bus], i) => { const y = 180 + i * 28; s += ln(270, 210, 310, y + 11, i === 0 || i === 3 || i === 4 ? bus : '', false, 278, y + 6) + boxR(310, y, 120, 22, n); });
    if (sim.camOn) s += ln(70, 230, 70, 262, 'CSI', false, 76, 250) + boxR(10, 262, 120, 30, 'Pi Camera V2');
    $('arch').innerHTML = s;
    $('wireTable').innerHTML = wireTable();
    $('codeTop').textContent = sim.cubeAct ? codeStation() : codeTop(); $('codeHub').textContent = codeHub();
    if (sim.servo) {
      $('codeWheel').textContent = codeServo();
      const sk = stepKey();
      setText('codeTopNote', en
        ? `${B[ro.top].label} acts as Ground Station, sending mode & target heading to OBC (${B[ro.obc].short})` + (ro.top === 'uno' ? '' : ' and printing returned telemetry.')
        : `${B[ro.top].label} เป็นสถานีภาคพื้น ส่งโหมดและทิศเป้าหมายไปที่ OBC (${B[ro.obc].short})` + (ro.top === 'uno' ? '' : ' และพิมพ์ข้อมูลที่ดาวเทียมส่งกลับ'));
      setText('codeWheelHead', en
        ? (sk === ro.obc ? `Sample Code for ${B[sk].short} (OBC) Driving the Servo` : `Servo Addition for ${B[sk].short} (Sensor Hub)`)
        : (sk === ro.obc ? `โค้ดตัวอย่างสำหรับ ${B[sk].short} (OBC) ที่คุมเซอร์โวเอง` : `ส่วนที่เพิ่มในโค้ด ${B[sk].short} (อ่านเซนเซอร์) เพื่อสั่งเซอร์โว`));
      setText('codeWheelNote', en
        ? (sk === ro.obc
          ? `${B[sk].label} receives sensor packets from ${B[ro.hub].short} over UART, fuses gyro & compass, and swings the MG996R arm (${fx(sim.ratio, 2)} servo degrees per CubeSat degree).`
          : `${B[sk].label} receives servo pulse widths (S lines) from OBC (${B[ro.obc].short}) over the shared serial link and sends them to the MG996R every 20 ms.`)
        : (sk === ro.obc
          ? `${B[sk].label} รับแพ็กเก็ตเซนเซอร์จาก ${B[ro.hub].short} ทาง UART รวมไจโรกับเข็มทิศ แล้วแกว่งแขน MG996R (เซอร์โวหมุน ${fx(sim.ratio, 2)} องศาต่อดาวเทียม 1 องศา)`
          : `${B[sk].label} รับความกว้างพัลส์เป็นบรรทัด S จาก OBC (${B[ro.obc].short}) ทางสายซีเรียลเดียวกับที่ส่งค่าเซนเซอร์ แล้วส่งให้ MG996R ทุก 20 ms`));
    } else if (sim.rw) {
      $('codeWheel').textContent = codeWheel();
      const sk = stepKey();
      setText('codeTopNote', en
        ? `${B[ro.top].label} acts as Ground Station, sending mode & target heading to OBC (${B[ro.obc].short})` + (ro.top === 'uno' ? '' : ' and printing returned telemetry.')
        : `${B[ro.top].label} เป็นสถานีภาคพื้น ส่งโหมดและทิศเป้าหมายไปที่ OBC (${B[ro.obc].short})` + (ro.top === 'uno' ? '' : ' และพิมพ์ข้อมูลที่ดาวเทียมส่งกลับ'));
      setText('codeWheelHead', en
        ? (sk === ro.obc ? `Sample Code for ${B[sk].short} (OBC) Driving the Wheel` : `Wheel Addition for ${B[sk].short} (Sensor Hub)`)
        : (sk === ro.obc ? `โค้ดตัวอย่างสำหรับ ${B[sk].short} (OBC) ที่คุมล้อเอง` : `ส่วนที่เพิ่มในโค้ด ${B[sk].short} (อ่านเซนเซอร์) เพื่อหมุนล้อ`));
      setText('codeWheelNote', en
        ? (sk === ro.obc
          ? `${B[sk].label} receives sensor packets from ${B[ro.hub].short} over UART, fuses gyro & compass, runs PID, and drives ${CS.DRIVERS[sim.P.driver].label} (1/${sim.P.ms} microstep).`
          : `${B[sk].label} receives wheel speed lines (W) from OBC (${B[ro.obc].short}) over the shared serial link and drives ${CS.DRIVERS[sim.P.driver].label} (1/${sim.P.ms} microstep).`)
        : (sk === ro.obc
          ? `${B[sk].label} รับแพ็กเก็ตเซนเซอร์จาก ${B[ro.hub].short} ทาง UART รวมไจโรกับเข็มทิศ คำนวณ PID แล้วสั่งความเร็วล้อให้ ${CS.DRIVERS[sim.P.driver].label} (ไมโครสเต็ป 1/${sim.P.ms})`
          : `${B[sk].label} รับคำสั่งความเร็วล้อเป็นบรรทัด W จาก OBC (${B[ro.obc].short}) ทางสายซีเรียลเดียวกับที่ส่งค่าเซนเซอร์ แล้วสร้างพัลส์ให้ ${CS.DRIVERS[sim.P.driver].label} (ไมโครสเต็ป 1/${sim.P.ms})`));
    } else {
      setText('codeTopNote', en
        ? `${B[ro.top].label} receives mount angle from OBC and drives ${CS.DRIVERS[sim.P.driver].label} (1/${sim.P.ms} microstep, ${sim.P.vmax} °/s, ${sim.P.amax} °/s²).`
        : `${B[ro.top].label} รับมุมหัวแขวนจาก OBC แล้วสั่ง ${CS.DRIVERS[sim.P.driver].label} ตามค่าในหน้านี้ (ไมโครสเต็ป 1/${sim.P.ms}, ${sim.P.vmax} °/วิ, ${sim.P.amax} °/วิ²)`);
    }
    setText('codeHubNote', en
      ? `${B[ro.hub].label} reads MPU-6050, HMC5883L, and 4 photodiodes, streaming CSV to OBC at ${B[ro.hub].hubHz} Hz (use DallasTemperature & Adafruit_INA219${sim.rw ? '; AS5600 at reg 0x0C–0x0D' : ''}).`
      : `${B[ro.hub].label} อ่าน MPU-6050, HMC5883L และเซนเซอร์แสง 4 ช่อง ส่งเป็นบรรทัด CSV ให้ OBC ${B[ro.hub].hubHz} ครั้งต่อวินาที (DS18B20 และ INA219 ใช้ไลบรารี DallasTemperature และ Adafruit_INA219${sim.rw ? ' ส่วน AS5600 อ่านได้ที่รีจิสเตอร์ 0x0C–0x0D' : ''})`);
    updateLinkKv();
  }
  function updateLinkKv() {
    const en = I18N.getLang() === 'en', S = sim.S, ro = sim.roles, serLabel = en ? (ro.serial.labelEn || ro.serial.label) : ro.serial.label;
    const kv = en
      ? (sim.servo ? [['Ground Station Link', ro.link.label], ['Servo Command Bus', stepKey() === ro.obc ? 'On same board as OBC' : serLabel],
          ['Latest Servo Cmd Latency', fx(S.lastLat * 1000, 2) + ' ms'], ['Servo Cmds Sent / Recv', S.sent + ' / ' + S.recv],
          ['Serial Bandwidth Used', Math.round(S.serialUse * 100) + '%'], ['Sensor Packets at OBC', S.pktN.toLocaleString()]]
        : sim.rw ? [['Ground Station Link', ro.link.label], ['Wheel Command Bus', stepKey() === ro.obc ? 'On same board as OBC' : serLabel],
          ['Latest Wheel Cmd Latency', fx(S.lastLat * 1000, 2) + ' ms'], ['Wheel Cmds Sent / Recv', S.sent + ' / ' + S.recv],
          ['Serial Bandwidth Used', Math.round(S.serialUse * 100) + '%'], ['Sensor Packets at OBC', S.pktN.toLocaleString()]]
        : [['Uplink to Rig', ro.link.label], ['Latest Latency', fx(S.lastLat * 1000, 1) + ' ms'], ['Cmds Sent / Recv / Lost', S.sent + ' / ' + S.recv + ' / ' + S.lost],
          ['CubeSat Internal Serial', serLabel], ['Serial Bandwidth Used', Math.round(S.serialUse * 100) + '%'], ['Sensor Packets at OBC', S.pktN.toLocaleString()]])
      : (sim.servo ? [['ลิงก์กับสถานีภาคพื้น', ro.link.label], ['ทางส่งคำสั่งเซอร์โว', stepKey() === ro.obc ? 'อยู่ในบอร์ดเดียวกับ OBC' : ro.serial.label],
          ['หน่วงคำสั่งเซอร์โวล่าสุด', fx(S.lastLat * 1000, 2) + ' ms'], ['คำสั่งเซอร์โว ส่ง / ถึง', S.sent + ' / ' + S.recv],
          ['ใช้แบนด์วิดท์ซีเรียล', Math.round(S.serialUse * 100) + '%'], ['แพ็กเก็ตเซนเซอร์ที่ OBC ได้', S.pktN.toLocaleString()]]
        : sim.rw ? [['ลิงก์กับสถานีภาคพื้น', ro.link.label], ['ทางส่งคำสั่งล้อ', stepKey() === ro.obc ? 'อยู่ในบอร์ดเดียวกับ OBC' : ro.serial.label],
          ['หน่วงคำสั่งล้อล่าสุด', fx(S.lastLat * 1000, 2) + ' ms'], ['คำสั่งล้อ ส่ง / ถึง', S.sent + ' / ' + S.recv],
          ['ใช้แบนด์วิดท์ซีเรียล', Math.round(S.serialUse * 100) + '%'], ['แพ็กเก็ตเซนเซอร์ที่ OBC ได้', S.pktN.toLocaleString()]]
        : [['ลิงก์ขึ้นแท่น', ro.link.label], ['หน่วงล่าสุด', fx(S.lastLat * 1000, 1) + ' ms'], ['คำสั่งส่ง / ถึง / หาย', S.sent + ' / ' + S.recv + ' / ' + S.lost],
          ['ซีเรียลในดาวเทียม', ro.serial.label], ['ใช้แบนด์วิดท์ซีเรียล', Math.round(S.serialUse * 100) + '%'], ['แพ็กเก็ตเซนเซอร์ที่ OBC ได้', S.pktN.toLocaleString()]]);
    const html = kv.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
    const el = $('linkKv'); if (el.innerHTML !== html) el.innerHTML = html;
    const al = document.getElementById('archLink'); if (al) al.textContent = sim.cubeAct ? T('arch.rwLink') : T('arch.slingLink', fx(S.lastLat * 1000, 1), S.lost);
  }
  function codeTop() {
    const p = sim.P, k = `200.0 * ${p.ms} * ${p.gear} / 360.0`, b = sim.roles.top;
    if (b === 'uno') return `#include <AccelStepper.h>
// Arduino Uno + CNC Shield V3 (แกน X) + ไดรเวอร์ ${CS.DRIVERS[p.driver].label}
// รับมุมหัวแขวน (องศา) ทีละบรรทัดจาก HC-05 ที่ต่อขา 0/1 (ถอด HC-05 ตอนอัปโหลด)
const int STEP_PIN = 2, DIR_PIN = 5, EN_PIN = 8;
const float STEPS_PER_DEG = ${k};
AccelStepper stepper(AccelStepper::DRIVER, STEP_PIN, DIR_PIN);
char buf[24];
byte len = 0;

void setup() {
  Serial.begin(115200);                          // ตั้ง HC-05 เป็น 115200 ด้วยคำสั่ง AT ไว้ก่อน
  stepper.setEnablePin(EN_PIN);
  stepper.setPinsInverted(false, false, true);   // EN ของไดรเวอร์ทำงานที่ LOW
  stepper.enableOutputs();
  stepper.setMaxSpeed(STEPS_PER_DEG * ${p.vmax});     // Uno ทำได้ราว 4000 สเต็ป/วินาที
  stepper.setAcceleration(STEPS_PER_DEG * ${p.amax});
}

void loop() {
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\\n') {
      buf[len] = 0;
      stepper.moveTo(lround(atof(buf) * STEPS_PER_DEG));
      len = 0;
    } else if (len < sizeof(buf) - 1) {
      buf[len++] = c;
    }
  }
  stepper.run();                                 // ต้องเรียกถี่ ๆ ห้ามใช้ delay()
}`;
    if (b === 'rpi') return `# Raspberry Pi 4 + ไดรเวอร์ ${CS.DRIVERS[p.driver].label} รับมุมหัวแขวน (องศา) ทาง UDP พอร์ต 4210
import socket, threading, time
import RPi.GPIO as GPIO

STEP, DIR, EN = 18, 23, 24                      # หมายเลขขาแบบ BCM
STEPS_PER_DEG = ${k}
VMAX, ACC = STEPS_PER_DEG * ${p.vmax}, STEPS_PER_DEG * ${p.amax}
GPIO.setmode(GPIO.BCM)
GPIO.setup([STEP, DIR, EN], GPIO.OUT, initial=GPIO.LOW)   # EN = LOW คือเปิดไดรเวอร์
target = 0

def listen():
    global target
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.bind(("0.0.0.0", 4210))
    while True:
        data, _ = sock.recvfrom(32)
        target = round(float(data) * STEPS_PER_DEG)

threading.Thread(target=listen, daemon=True).start()
pos, v = 0, 0.0
while True:                                     # พัลส์จากซอฟต์แวร์ จังหวะจึงสั่นตามการสลับงานของ Linux
    d = target - pos
    if d == 0:
        v = 0.0
        time.sleep(0.001)
        continue
    stop = v * v / (2 * ACC)
    dt = 1.0 / max(v, 50.0)
    v = min(VMAX, v + ACC * dt) if abs(d) > stop else max(50.0, v - ACC * dt)
    GPIO.output(DIR, d > 0)
    GPIO.output(STEP, GPIO.HIGH)
    time.sleep(0.000005)
    GPIO.output(STEP, GPIO.LOW)
    pos += 1 if d > 0 else -1
    time.sleep(1.0 / v)`;
    return `#include <WiFi.h>
#include <WiFiUdp.h>
#include <FastAccelStepper.h>
// ESP32 + ไดรเวอร์ ${CS.DRIVERS[p.driver].label} รับมุมหัวแขวน (องศา) ทาง UDP พอร์ต 4210
const int STEP_PIN = 18, DIR_PIN = 19, EN_PIN = 23;   // GPIO21/22 ใช้เป็น I²C ของ AS5600
const float STEPS_PER_DEG = ${k};
FastAccelStepperEngine engine;
FastAccelStepper *stepper = nullptr;
WiFiUDP udp;

void setup() {
  WiFi.begin("lab-wifi", "password");
  while (WiFi.status() != WL_CONNECTED) delay(200);
  udp.begin(4210);
  engine.init();
  stepper = engine.stepperConnectToPin(STEP_PIN);
  stepper->setDirectionPin(DIR_PIN);
  stepper->setEnablePin(EN_PIN);                 // EN ทำงานที่ LOW เป็นค่าตั้งต้น
  stepper->setAutoEnable(true);
  stepper->setSpeedInHz(STEPS_PER_DEG * ${p.vmax});
  stepper->setAcceleration(STEPS_PER_DEG * ${p.amax});
}

void loop() {
  char buf[32];
  int n = udp.parsePacket();
  if (n > 0) {
    n = udp.read(buf, sizeof(buf) - 1);
    buf[n] = 0;
    stepper->moveTo(lroundf(atof(buf) * STEPS_PER_DEG));
  }
}`;
  }
  // reaction-wheel method: the board on the frame is a ground station
  const CMD_HELP = 'H 45 = คุมทิศ 45°   O 60 = วงโคจรคาบ 60 วิ   P 90 = หมุนดาวเทียมแบบวงเปิด 90°   X = ปลดมอเตอร์ล้อ', CMD_HELP_RW = CMD_HELP;
  const CMD_HELP_SV = 'H 45 = คุมทิศ 45° (ต้องอยู่ในช่วงที่แขนพาไปถึง)   P 10 = หมุนดาวเทียมแบบวงเปิด 10° จากจุดอ้างอิง   X = หยุดส่งพัลส์เซอร์โว';
  function codeStation() {
    const b = sim.roles.top, CMD_HELP = sim.servo ? CMD_HELP_SV : CMD_HELP_RW;
    if (b === 'uno') return `// Arduino Uno + HC-05 สถานีภาคพื้น ส่งคำสั่งให้ OBC (Raspberry Pi) ทาง Bluetooth
// HC-05 ใช้ขา 0/1 ร่วมกับ USB จึงพิมพ์คำสั่งเองไม่ได้ ตัวอย่างนี้ส่งชุดคำสั่งตามเวลา (ถอด HC-05 ตอนอัปโหลด)
// ${CMD_HELP}
const char *PLAN[] = ${sim.servo ? '{"P 10", "P -10", "P 0", "X"}' : `{"H 0", "H 90", "H 180", "O ${sim.P.orbitT}", "X"}`};
const unsigned long STEP_MS = 30000;            // เปลี่ยนคำสั่งทุก 30 วินาที

void setup() {
  Serial.begin(115200);                          // ตั้ง HC-05 เป็น 115200 ด้วยคำสั่ง AT ไว้ก่อน
}

void loop() {
  static byte i = 0;
  static unsigned long next = 0;
  if (i < sizeof(PLAN) / sizeof(PLAN[0]) && (long)(millis() - next) >= 0) {
    Serial.println(PLAN[i++]);                   // ออกทาง HC-05 ไปที่ Pi
    next += STEP_MS;
  }
}`;
    if (b === 'rpi') return `# Raspberry Pi 4 สถานีภาคพื้น: พิมพ์คำสั่งแล้วส่งให้ OBC (ESP32) ทาง UDP พอร์ต 4210
# ${CMD_HELP}
import socket, threading

OBC = ("192.168.4.1", 4210)                     # ต่อ Wi-Fi ชื่อ cubesat-obc ที่ ESP32 เปิดไว้
sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
sock.bind(("0.0.0.0", 4211))

def telemetry():
    while True:
        data, _ = sock.recvfrom(256)
        print(data.decode(errors="replace"))

threading.Thread(target=telemetry, daemon=True).start()
while True:
    sock.sendto(input("> ").strip().encode(), OBC)`;
    return `#include <WiFi.h>
#include <WiFiUdp.h>
// ESP32 สถานีภาคพื้น: พิมพ์คำสั่งใน Serial Monitor แล้วส่งให้ OBC (Raspberry Pi) ทาง UDP พอร์ต 4210
// ${CMD_HELP}
const char *OBC_IP = "192.168.4.2";              // Pi ต่อ Wi-Fi ชื่อ cubesat-gs ที่ ESP32 เปิดไว้
WiFiUDP udp;

void setup() {
  Serial.begin(115200);
  WiFi.softAP("cubesat-gs", "cubesat123");
  udp.begin(4211);                               // ข้อมูลที่ดาวเทียมส่งกลับ
}

void loop() {
  static char line[32];
  static byte n = 0;
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\\n') { line[n] = 0; udp.beginPacket(OBC_IP, 4210); udp.print(line); udp.endPacket(); n = 0; }
    else if (c != '\\r' && n < sizeof(line) - 1) line[n++] = c;
  }
  char buf[128];
  int len = udp.parsePacket();
  if (len > 0) { len = udp.read(buf, sizeof(buf) - 1); buf[len] = 0; Serial.println(buf); }
}`;
  }
  // the board that makes the wheel's STEP pulses: a fragment for the sensor hub, or the whole ESP32 OBC
  function codeWheel() {
    const p = sim.P, sk = stepKey(), spr = `200.0 * ${p.ms} / 6.2832`;
    const parse = (call) => `  while (Serial.available()) {                   // บรรทัด "W <rad/s>" จาก OBC
    char c = Serial.read();
    if (c == '\\n') { cmd[cn] = 0; cn = 0; if (cmd[0] == 'W') ${call}(atof(cmd + 1)); }
    else if (cn < sizeof(cmd) - 1) cmd[cn++] = c;
  }`;
    if (sk === 'uno') return `// เพิ่มในโค้ด Arduino Uno (อ่านเซนเซอร์): รับความเร็วล้อจาก OBC แล้วหมุนล้อด้วย AccelStepper
#include <AccelStepper.h>
const int STEP_PIN = 2, DIR_PIN = 5, EN_PIN = 8;
const float STEPS_PER_RAD = ${spr};
AccelStepper wheel(AccelStepper::DRIVER, STEP_PIN, DIR_PIN);
char cmd[16];
byte cn = 0;
void setWheel(float w) { wheel.setSpeed(w * STEPS_PER_RAD); }

// ---- ใน setup()
  wheel.setEnablePin(EN_PIN);
  wheel.setPinsInverted(false, false, true);    // EN ของไดรเวอร์ทำงานที่ LOW
  wheel.enableOutputs();
  wheel.setMaxSpeed(4000);                       // Uno ทำได้ราว 4000 สเต็ป/วินาที ล้อจึงหมุนได้ไม่เกิน ${Math.round(4000 / (200 * p.ms) * 60)} รอบ/นาที

// ---- ใน loop() ก่อนบรรทัด if ((long)(micros() - next) < 0) return;
${parse('setWheel')}
  wheel.runSpeed();                              // ต้องเรียกถี่ ๆ ทุกรอบ loop`;
    if (sk === sim.roles.hub) return `// เพิ่มในโค้ด ESP32 (อ่านเซนเซอร์): รับความเร็วล้อจาก OBC แล้วหมุนล้อด้วย FastAccelStepper
#include <FastAccelStepper.h>
const int STEP_PIN = 18, DIR_PIN = 19, EN_PIN = 23;
const float STEPS_PER_RAD = ${spr};
FastAccelStepperEngine engine;
FastAccelStepper *wheel = nullptr;
char cmd[16];
byte cn = 0;
void setWheel(float w) {
  float sps = w * STEPS_PER_RAD;
  if (fabsf(sps) < 1) { wheel->stopMove(); return; }
  wheel->setSpeedInHz((uint32_t)fabsf(sps));
  if (sps > 0) wheel->runForward(); else wheel->runBackward();
}

// ---- ใน setup()
  engine.init();
  wheel = engine.stepperConnectToPin(STEP_PIN);  // พัลส์จากฮาร์ดแวร์ ไม่สะดุดตอนอ่าน I²C
  wheel->setDirectionPin(DIR_PIN);
  wheel->setEnablePin(EN_PIN);
  wheel->setAutoEnable(false);
  wheel->enableOutputs();
  wheel->setAcceleration(200000);                // เปลี่ยนความเร็วแทบทันที OBC คุมความเร่งเอง

// ---- ใน loop() ก่อนบรรทัด if ((long)(micros() - next) < 0) return;
${parse('setWheel')}`;
    return `#include <WiFi.h>
#include <WiFiUdp.h>
#include <FastAccelStepper.h>
// ESP32 (OBC) คุมล้อเอง: รับ CSV จาก Uno ทาง UART2 (GPIO16) รวมไจโรกับเข็มทิศ คิด PID แล้วสั่งความเร็วล้อ
// ${CMD_HELP}
const int STEP_PIN = 18, DIR_PIN = 19, EN_PIN = 23;
const float STEPS_PER_RAD = ${spr};
const float RATIO = ${fx(sim.ratio, 2)};                     // ล้อหมุนกี่รอบต่อดาวเทียม 1 รอบ
const float KP = ${fx(sim.kpRW, 2)}, KI = ${fx(sim.kiRW, 3)}, KD = ${fx(sim.kdRW, 2)};   // ค่าจากหน้านี้
const float CF_TAU = ${fx(p.cfTau, 1)}, W_MAX = ${sim.wMax};        // ค่าคงที่ฟิลเตอร์ (วิ), ความเร็วล้อสูงสุด (rad/s)
const float GYRO_LSB = 131.0 * 57.2958;          // LSB ต่อ rad/s ที่ช่วง ±250 °/s
float MAG_X0 = 0, MAG_Y0 = 0, GYRO_BIAS = 0;     // ใส่ค่าจากการสอบเทียบ
FastAccelStepperEngine engine;
FastAccelStepper *wheel = nullptr;
WiFiUDP udp;
IPAddress station;
char line[96];
byte n = 0;
char mode = 'X';
float psi = 0, w = 0, integ = 0, ref = 0, refRate = 0;
unsigned long last = 0;

float wrapPi(float a) { while (a > PI) a -= TWO_PI; while (a < -PI) a += TWO_PI; return a; }
void setWheel(float wr) {
  w = constrain(wr, -W_MAX, W_MAX);
  float sps = w * STEPS_PER_RAD;
  if (fabsf(sps) < 1) { wheel->stopMove(); return; }
  wheel->setSpeedInHz((uint32_t)fabsf(sps));
  if (sps > 0) wheel->runForward(); else wheel->runBackward();
}
void command(char *c) {
  float v = atof(c + 1);
  mode = c[0]; integ = 0; w = 0;
  wheel->enableOutputs();
  if (mode == 'H') { ref = v * DEG_TO_RAD; refRate = 0; }
  if (mode == 'O') { ref = psi; refRate = TWO_PI / max(v, 10.0f); }
  if (mode == 'P') {                             // วงเปิด: ล้อหมุนสวน RATIO เท่าของมุมที่ต้องการ
    wheel->setSpeedInHz(STEPS_PER_RAD * ${p.vmax} * DEG_TO_RAD);
    wheel->setAcceleration(STEPS_PER_RAD * ${p.amax} * DEG_TO_RAD);
    wheel->move(lroundf(-RATIO * v * DEG_TO_RAD * STEPS_PER_RAD));
  } else wheel->setAcceleration(200000);
  if (mode == 'X') { wheel->stopMove(); wheel->disableOutputs(); }
}

void setup() {
  Serial2.begin(115200, SERIAL_8N1, 16, 17);     // Uno TX → GPIO16 ผ่านตัวแบ่งแรงดัน
  WiFi.softAP("cubesat-obc", "cubesat123");
  udp.begin(4210);
  engine.init();
  wheel = engine.stepperConnectToPin(STEP_PIN);
  wheel->setDirectionPin(DIR_PIN);
  wheel->setEnablePin(EN_PIN);
  wheel->setAutoEnable(false);
}

void loop() {
  char b[32];
  int len = udp.parsePacket();
  if (len > 0) { len = udp.read(b, sizeof(b) - 1); b[len] = 0; station = udp.remoteIP(); command(b); }
  while (Serial2.available()) {
    char c = Serial2.read();
    if (c != '\\n') { if (n < sizeof(line) - 1) line[n++] = c; continue; }
    line[n] = 0; n = 0;
    long v[11]; byte k = 0;                      // gz, ax, ay, az, mx, my, mz, แสง 4 ช่อง
    for (char *t = strtok(line, ","); t && k < 11; t = strtok(NULL, ",")) v[k++] = atol(t);
    unsigned long now = micros();
    float dt = (now - last) * 1e-6; last = now;
    if (k < 7 || dt > 0.1) continue;
    float rate = -v[0] / GYRO_LSB - GYRO_BIAS;   // ไจโร Z ชี้ขึ้น หมุนตามเข็มอ่านเป็นลบ
    float magPsi = atan2f(v[5] - MAG_Y0, v[4] - MAG_X0);
    psi += rate * dt;
    psi += dt / (CF_TAU + dt) * wrapPi(magPsi - psi);
    if (mode == 'H' || mode == 'O') {
      ref += refRate * dt;
      float e = mode == 'H' ? wrapPi(ref - psi) : ref - psi;
      if (fabsf(e) < 0.26) integ = constrain(integ + e * dt, -1, 1);
      float ad = KP * e + KI * integ - KD * rate;   // ความเร่งที่ดาวเทียมต้องการ
      setWheel(w - ad * RATIO * dt);                // ล้อเร่งสวนทาง RATIO เท่า
    }
    static byte tick = 0;
    if (++tick >= 10 && station) {
      tick = 0;
      udp.beginPacket(station, 4211);
      udp.printf("T %.1f %.0f", psi * RAD_TO_DEG, w * 9.549);   // ทิศ (องศา) และรอบล้อ (rpm)
      udp.endPacket();
    }
  }
}`;
  }
  // the board that makes the servo's pulses: a fragment for the sensor hub, or the whole ESP32 OBC
  function codeServo() {
    const p = sim.P, sk = stepKey();
    const parse = `  while (Serial.available()) {                   // บรรทัด "S <µs>" หรือ "X" จาก OBC
    char c = Serial.read();
    if (c != '\\n') { if (cn < sizeof(cmd) - 1) cmd[cn++] = c; continue; }
    cmd[cn] = 0; cn = 0;
    if (cmd[0] == 'S') { if (!arm.attached()) arm.attach(SERVO_PIN, 500, 2500); arm.writeMicroseconds(constrain(atoi(cmd + 1), 500, 2500)); }
    if (cmd[0] == 'X') arm.detach();             // หยุดส่งพัลส์ เซอร์โวปล่อยมอเตอร์
  }`;
    if (sk === 'uno') return `// เพิ่มในโค้ด Arduino Uno (อ่านเซนเซอร์): รับความกว้างพัลส์จาก OBC แล้วสั่งเซอร์โว MG996R ด้วย Servo.h
// MG996R: ไฟ 6 V จาก UBEC (ไม่ใช่ขา 5V ของ Uno), กราวด์ร่วมกัน, สายส้มเข้าขา 9
#include <Servo.h>
const int SERVO_PIN = 9;                         // Servo.h ใช้ Timer1 ขา 9 และ 10 จึงใช้ analogWrite ไม่ได้
Servo arm;
char cmd[16];
byte cn = 0;

// ---- ใน setup()
  arm.attach(SERVO_PIN, 500, 2500);              // 500–2500 µs = 0–180° ของ MG996R
  arm.writeMicroseconds(1500);                   // แขนอยู่กลาง

// ---- ใน loop() ก่อนบรรทัด if ((long)(micros() - next) < 0) return;
${parse}`;
    if (sk === sim.roles.hub) return `// เพิ่มในโค้ด ESP32 (อ่านเซนเซอร์): รับความกว้างพัลส์จาก OBC แล้วสั่งเซอร์โว MG996R ด้วย ESP32Servo
// MG996R: ไฟ 6 V จาก UBEC, กราวด์ร่วมกัน, สายส้มเข้า GPIO18 (ลอจิก 3.3 V สั่งได้)
#include <ESP32Servo.h>
const int SERVO_PIN = 18;
Servo arm;
char cmd[16];
byte cn = 0;

// ---- ใน setup()
  ESP32PWM::allocateTimer(0);
  arm.setPeriodHertz(50);                        // พัลส์ทุก 20 ms จากวงจร LEDC ไม่สะดุดตอนอ่าน I²C
  arm.attach(SERVO_PIN, 500, 2500);
  arm.writeMicroseconds(1500);

// ---- ใน loop() ก่อนบรรทัด if ((long)(micros() - next) < 0) return;
${parse}`;
    return `#include <WiFi.h>
#include <WiFiUdp.h>
#include <ESP32Servo.h>
// ESP32 (OBC) คุมเซอร์โวเอง: รับ CSV จาก Uno ทาง UART2 (GPIO16) รวมไจโรกับเข็มทิศ แล้วแกว่งแขนถ่วง
// แขนหมุนทางหนึ่ง ดาวเทียมหมุนสวนอีกทาง (กฎข้อที่ 3 ของนิวตัน) มุมเซอร์โวเพิ่ม = แขนทวนเข็ม = ดาวเทียมตามเข็ม
// ${CMD_HELP_SV}
const int SERVO_PIN = 18;
const float RATIO = ${fx(sim.ratio, 2)};                     // (J ดาวเทียม + J แขน) / J แขน: เซอร์โวหมุนกี่องศาต่อดาวเทียม 1 องศา
const float KP = ${fx(sim.kpSV, 2)}, KI = ${fx(sim.kiSV, 3)}, KD = ${fx(sim.kdSV, 2)};   // ค่าจากหน้านี้
const float CF_TAU = ${fx(p.cfTau, 1)};                      // ค่าคงที่ฟิลเตอร์ (วิ)
const float SWEEP = ${p.svRate} * DEG_TO_RAD;          // ความเร็วกวาดแขนในโหมดวงเปิด (rad/s)
const float SV_MAX = ${fx(0.9 * sim.svW0, 2)};                    // ความเร็วแขนสูงสุดที่สั่ง (rad/s) ไม่เกินที่ MG996R ทำได้
const float GYRO_LSB = 131.0 * 57.2958;          // LSB ต่อ rad/s ที่ช่วง ±250 °/s
float MAG_X0 = 0, MAG_Y0 = 0, GYRO_BIAS = 0;     // ใส่ค่าจากการสอบเทียบ (เข็มทิศ: หมุนดาวเทียมด้วยมือ 1 รอบ)
Servo arm;
WiFiUDP udp;
IPAddress station;
char line[96];
byte n = 0;
char mode = 'P';
float psi = 0, integ = 0, ref = 0, sv = HALF_PI, goal = HALF_PI, svRef = HALF_PI;
float svRate = 0, rateLp = 0, cmdLp = 0;
unsigned long last = 0;

float wrapPi(float a) { while (a > PI) a -= TWO_PI; while (a < -PI) a += TWO_PI; return a; }
void writeArm(float a) {                         // มุมเซอร์โว 0…π → 500…2500 µs
  sv = constrain(a, 0, PI);
  arm.writeMicroseconds(500 + lroundf(sv / PI * 2000));
}
void command(char *c) {
  float v = atof(c + 1);
  mode = c[0]; integ = 0; svRate = 0; cmdLp = 0;
  if (mode == 'X') { arm.detach(); return; }
  if (!arm.attached()) arm.attach(SERVO_PIN, 500, 2500);
  if (mode == 'H') ref = v * DEG_TO_RAD;
  if (mode == 'P') goal = constrain(svRef + RATIO * v * DEG_TO_RAD, 0, PI);   // วงเปิด: เซอร์โวหมุน RATIO เท่าของมุมที่ต้องการ
}

void setup() {
  Serial2.begin(115200, SERIAL_8N1, 16, 17);     // Uno TX → GPIO16 ผ่านตัวแบ่งแรงดัน
  WiFi.softAP("cubesat-obc", "cubesat123");
  udp.begin(4210);
  ESP32PWM::allocateTimer(0);
  arm.setPeriodHertz(50);
  arm.attach(SERVO_PIN, 500, 2500);
  writeArm(HALF_PI);                             // เริ่มที่แขนกลาง ไปได้ทั้งสองทาง
}

void loop() {
  char b[32];
  int len = udp.parsePacket();
  if (len > 0) { len = udp.read(b, sizeof(b) - 1); b[len] = 0; station = udp.remoteIP(); command(b); }
  while (Serial2.available()) {
    char c = Serial2.read();
    if (c != '\\n') { if (n < sizeof(line) - 1) line[n++] = c; continue; }
    line[n] = 0; n = 0;
    long v[11]; byte k = 0;                      // gz, ax, ay, az, mx, my, mz, แสง 4 ช่อง
    for (char *t = strtok(line, ","); t && k < 11; t = strtok(NULL, ",")) v[k++] = atol(t);
    unsigned long now = micros();
    float dt = (now - last) * 1e-6; last = now;
    if (k < 7 || dt > 0.1) continue;
    float rate = -v[0] / GYRO_LSB - GYRO_BIAS;   // ไจโร Z ชี้ขึ้น หมุนตามเข็มอ่านเป็นลบ
    float magPsi = atan2f(v[5] - MAG_Y0, v[4] - MAG_X0);
    psi += rate * dt;
    psi += dt / (CF_TAU + dt) * wrapPi(magPsi - psi);
    if (mode == 'P') { float st = SWEEP * dt; writeArm(sv + constrain(goal - sv, -st, st)); }
    if (mode == 'H') {
      float e = wrapPi(ref - psi);
      if (fabsf(e) < 0.26 && sv > 0 && sv < PI) integ = constrain(integ + e * dt, -1, 1);
      float a = 1 - expf(-dt / 0.12);            // เกลี่ยไจโรกับส่วนที่แขนทำเองเท่ากัน ความหน่วงของเซอร์โวจึงหักกันพอดี
      rateLp += (rate - rateLp) * a; cmdLp += (svRate / RATIO - cmdLp) * a;
      float want = KP * e + KI * integ - KD * (rateLp - cmdLp);   // ดาวเทียมควรหมุนเร็วเท่าไร (rad/s)
      float prev = sv;
      writeArm(sv + constrain(want * RATIO, -SV_MAX, SV_MAX) * dt);
      svRate = (sv - prev) / dt;
    }
    static byte tick = 0;
    if (++tick >= 10 && station) {
      tick = 0;
      udp.beginPacket(station, 4211);
      udp.printf("T %.1f %.1f", psi * RAD_TO_DEG, sv * RAD_TO_DEG);   // ทิศ (องศา) และมุมเซอร์โว (องศา)
      udp.endPacket();
    }
  }
}`;
  }
  function codeHub() {
    const esp = sim.roles.hub === 'esp32', baud = sim.roles.serial.baud, hz = sim.bHub.hubHz;
    return `#include <Wire.h>
// ${esp ? 'ESP32' : 'Arduino Uno'}: อ่าน MPU-6050, HMC5883L และเซนเซอร์แสง 4 ด้าน ส่งเป็น CSV ${hz} ครั้ง/วินาที
const int SUN[4] = {${esp ? '32, 33, 34, 35' : 'A0, A1, A2, A3'}};    // หน้า, หลัง, ซ้าย, ขวา

void wr(byte addr, byte reg, byte val) {
  Wire.beginTransmission(addr); Wire.write(reg); Wire.write(val); Wire.endTransmission();
}
void rd(byte addr, byte reg, byte n, byte *b) {
  Wire.beginTransmission(addr); Wire.write(reg); Wire.endTransmission(false);
  Wire.requestFrom(addr, n);
  for (byte i = 0; i < n; i++) b[i] = Wire.read();
}

void setup() {
  Serial.begin(${baud});
  Wire.begin();
  Wire.setClock(400000);
  wr(0x68, 0x6B, 0x00);   // MPU-6050 ตื่นจากโหมดหลับ
  wr(0x68, 0x1A, 0x03);   // DLPF 44 Hz
  wr(0x68, 0x1B, 0x00);   // ไจโร ±250 °/s = 131 LSB ต่อ °/s
  wr(0x68, 0x1C, 0x00);   // ความเร่ง ±2 g = 16384 LSB ต่อ g
  wr(0x1E, 0x00, 0x78);   // HMC5883L เฉลี่ย 8 ครั้ง, 75 Hz
  wr(0x1E, 0x01, 0x20);   // เกน 1090 LSB/G (±1.3 G)
  wr(0x1E, 0x02, 0x00);   // วัดต่อเนื่อง
}

void loop() {
  static unsigned long next = 0;
  if ((long)(micros() - next) < 0) return;
  next += ${Math.round(1e6 / hz)};
  byte b[14], m[6];
  rd(0x68, 0x3B, 14, b);
  int16_t ax = b[0] << 8 | b[1], ay = b[2] << 8 | b[3], az = b[4] << 8 | b[5];
  int16_t gz = b[12] << 8 | b[13];
  rd(0x1E, 0x03, 6, m);   // HMC5883L เรียง X, Z, Y ไบต์สูงก่อน
  int16_t mx = m[0] << 8 | m[1], mz = m[2] << 8 | m[3], my = m[4] << 8 | m[5];
  Serial.print(gz); Serial.print(','); Serial.print(ax); Serial.print(',');
  Serial.print(ay); Serial.print(','); Serial.print(az); Serial.print(',');
  Serial.print(mx); Serial.print(','); Serial.print(my); Serial.print(','); Serial.print(mz);
  for (int i = 0; i < 4; i++) { Serial.print(','); Serial.print(analogRead(SUN[i])); }
  Serial.println();
}`;
  }

  // ---------------- charts
  let chart = 'att';
  let lastLeg = '';
  function legend() {
    const leg = T('leg'), L = (sim.servo && chart === 'mot' ? leg.motSv : sim.servo && chart === 'scope' ? leg.scopeSv : leg[chart]).slice();
    if (sim.rw && chart === 'att') L[3] = leg.attRw(fx(sim.ratio, 1));
    if (sim.servo && chart === 'att') L[3] = leg.attSv(fx(sim.ratio, 1));
    if (sim.rw && chart === 'mot') L[0] = [leg.motRw, '--cobalt'];
    const html = L.map(([t, c, d]) => `<span><i style="background:var(${c});${d ? 'opacity:.6' : ''}"></i>${t}</span>`).join('');
    if (html !== lastLeg) { $('legend').innerHTML = html; lastLeg = html; }
  }
  function windowSeries(win, keys) {
    const H = sim.H, n = H.len, f = H.f, tNow = sim.S.t, out = { t: [] };
    keys.forEach(k => { out[k] = []; });
    for (let k = 0; k < n; k++) {
      const i = (H.i - n + k + H.n) % H.n;
      if (f.t[i] < tNow - win) continue;
      out.t.push(f.t[i]); keys.forEach(kk => out[kk].push(f[kk][i]));
    }
    return out;
  }
  function niceStep(span, n) { const raw = span / n, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p; return (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p; }
  function panel(g, x, y, w, h, t0, t1, series, opt) {
    let lo = Infinity, hi = -Infinity;
    for (const s of series) for (const v of s.y) if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
    if (opt.lo !== undefined) { lo = opt.lo; hi = opt.hi; }
    if (!Number.isFinite(lo)) { lo = -1; hi = 1; }
    if (hi - lo < (opt.minSpan || 1e-6)) { const c = (hi + lo) / 2, s = (opt.minSpan || 1) / 2; lo = c - s; hi = c + s; }
    const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
    const step = niceStep(hi - lo, h < 90 ? 2 : 4), mute = css('--mute'), line = css('--line');
    if (!(step > 0) || (hi - lo) / step > 50) return;
    g.font = '12.5px "IBM Plex Sans Thai", sans-serif'; g.lineWidth = 1;
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) {
      const yy = y + h - (v - lo) / (hi - lo) * h; g.strokeStyle = line; g.beginPath(); g.moveTo(x, yy); g.lineTo(x + w, yy); g.stroke();
      g.fillStyle = mute; g.textAlign = 'right'; g.fillText((Math.abs(step) < 1 ? v.toFixed(step < 0.1 ? 2 : 1) : Math.round(v)).toString(), x - 6, yy + 4);
    }
    if (opt.title) { g.fillStyle = mute; g.textAlign = 'left'; g.fillText(opt.title, x + 4, y + 13); }
    for (const s of series) {
      g.strokeStyle = s.c; g.lineWidth = s.w || 1.8; g.setLineDash(s.dash ? [6, 5] : []); g.beginPath();
      let pen = false; const n = s.y.length, stride = Math.max(1, Math.floor(n / (w * 1.5)));
      for (let i = 0; i < n; i += stride) {
        const v = s.y[i]; if (!Number.isFinite(v)) { pen = false; continue; }
        const xx = x + (s.x[i] - t0) / (t1 - t0) * w, yy = y + h - (v - lo) / (hi - lo) * h;
        if (pen && s.gap && Math.abs(v - s.y[Math.max(0, i - stride)]) > s.gap) pen = false;
        pen ? g.lineTo(xx, yy) : g.moveTo(xx, yy); pen = true;
      }
      g.stroke(); g.setLineDash([]);
    }
  }
  function drawChart() {
    legend();
    const cv = $('chart'), { g, W, H } = fitCanvas(cv), ml = 50, mr = 12, mt = 6, mb = 24, pw = W - ml - mr;
    const C = { ink: css('--ink'), cob: css('--cobalt'), red: css('--red'), mute: css('--mute') };
    g.font = '12.5px "IBM Plex Sans Thai", sans-serif';
    if (chart === 'scope') return drawScope(g, W, H, ml, mr, C);
    const win = +$('win').value, tNow = sim.S.t, t0 = Math.max(0, tNow - win), t1 = Math.max(t0 + win, tNow);
    g.fillStyle = C.mute; g.textAlign = 'center';
    for (let k = 0; k <= 4; k++) { const tt = t0 + (t1 - t0) * k / 4; g.textAlign = k === 0 ? 'left' : k === 4 ? 'right' : 'center'; g.fillText(fx(tt, 1) + ' ' + T('sec'), ml + pw * k / 4 + (k === 0 ? -6 : k === 4 ? 6 : 0), H - 6); }
    if (chart === 'att') {
      const d = windowSeries(win, ['thc', 'psi', 'ref', 'phi']);
      panel(g, ml, mt, pw, H - mt - mb, t0, t1, [
        { x: d.t, y: d.phi, c: C.red, w: 1.4 }, { x: d.t, y: d.ref, c: C.mute, dash: true, w: 1.6 },
        { x: d.t, y: d.psi, c: C.cob, w: 2 }, { x: d.t, y: d.thc, c: C.ink, w: 2 }], { title: T('chartAttTitle'), minSpan: 10 });
    } else if (chart === 'mot' && sim.servo) {
      const d = windowSeries(win, ['rpm', 'iamp', 'enc']), h3 = (H - mt - mb - 16) / 3;
      panel(g, ml, mt, pw, h3, t0, t1, [{ x: d.t, y: d.rpm, c: C.cob }], { title: T('degPerSec'), minSpan: 20 });
      panel(g, ml, mt + h3 + 8, pw, h3, t0, t1, [{ x: d.t, y: d.iamp, c: C.red }], { title: 'A', lo: 0, hi: Math.max(0.3, sim.svIst * 1.05) });
      panel(g, ml, mt + 2 * h3 + 16, pw, h3, t0, t1, [{ x: d.t, y: d.enc, c: C.ink }], { title: T('chartSvAng'), lo: -5, hi: 185 });
    } else if (chart === 'mot') {
      const d = windowSeries(win, ['rpm', 'iamp', 'lag']), h3 = (H - mt - mb - 16) / 3;
      panel(g, ml, mt, pw, h3, t0, t1, [{ x: d.t, y: d.rpm, c: C.cob }], { title: 'rpm', minSpan: 2 });
      panel(g, ml, mt + h3 + 8, pw, h3, t0, t1, [{ x: d.t, y: d.iamp, c: C.red }], { title: 'A', lo: 0, hi: Math.max(0.2, sim.Iset * 1.05) });
      panel(g, ml, mt + 2 * h3 + 16, pw, h3, t0, t1, [{ x: d.t, y: d.lag, c: C.ink }], { title: T('chartLagTitle'), minSpan: 10 });
    } else {
      const d = windowSeries(win, ['gz', 'rate', 'magh', 'trueh', 's0', 's1', 's2', 's3']), h3 = (H - mt - mb - 16) / 3;
      panel(g, ml, mt, pw, h3, t0, t1, [{ x: d.t, y: d.rate, c: C.ink, w: 2.4 }, { x: d.t, y: d.gz, c: C.cob, w: 1.4 }], { title: T('degPerSec'), minSpan: 4 });
      panel(g, ml, mt + h3 + 8, pw, h3, t0, t1, [{ x: d.t, y: d.trueh, c: C.ink, w: 2.2, gap: 180 }, { x: d.t, y: d.magh, c: C.red, w: 1.4, gap: 180 }], { title: T('chartHeadTitle'), lo: 0, hi: 360 });
      panel(g, ml, mt + 2 * h3 + 16, pw, h3, t0, t1, [{ x: d.t, y: d.s0, c: C.cob, w: 2 }, { x: d.t, y: d.s1, c: C.mute }, { x: d.t, y: d.s2, c: C.ink, w: 1.2 }, { x: d.t, y: d.s3, c: C.red, w: 1.4 }], { title: 'ADC', lo: 0, hi: sim.adcMax });
    }
  }
  function drawScope(g, W, H, ml, mr, C) {
    const sc = sim.SC, win = +$('scopeWin').value, dt = sim.dt, n = Math.min(sc.len, Math.round(win / dt)), pw = W - ml - mr;
    const mt = 6, mb = 24, hA = (H - mt - mb) * 0.62, hS = (H - mt - mb - hA - 16) / 2;
    const xs = [], ia = [], ib = [];
    const stride = Math.max(1, Math.floor(n / (pw * 2)));
    for (let k = 0; k < n; k += stride) { const i = (sc.i - n + k + sc.n) % sc.n; xs.push(k * dt); ia.push(sc.ia[i]); ib.push(sc.ib[i]); }
    if (sim.servo) {                                 // servo current and the PWM line (high for 0.5–2.5 ms every 20 ms)
      panel(g, ml, mt, pw, hA, 0, n * dt || win, [{ x: xs, y: ia, c: C.cob, w: 1.8 }], { title: T('scopeSvCur'), lo: 0, hi: Math.max(0.3, sim.svIst * 1.05) });
      const y1 = mt + hA + 14, hP = hS * 1.6;
      g.fillStyle = C.mute; g.textAlign = 'right'; g.fillText('PWM', ml - 6, y1 + hP / 2 + 4);
      g.strokeStyle = C.ink; g.lineWidth = 1.4; g.beginPath(); let prev = null;
      for (let k = 0; k < n; k++) {
        const i = (sc.i - n + k + sc.n) % sc.n, yy = sc.st[i] ? y1 + 2 : y1 + hP, x = ml + k / n * pw;
        if (prev === null) g.moveTo(x, yy); else if (yy !== prev) { g.lineTo(x, prev); g.lineTo(x, yy); } prev = yy;
      }
      g.lineTo(ml + pw, prev === null ? y1 + hP : prev); g.stroke();
      g.fillStyle = C.mute; g.textAlign = 'center';
      for (let k = 0; k <= 4; k++) { g.textAlign = k === 0 ? 'left' : k === 4 ? 'right' : 'center'; g.fillText(fx(win * 1000 * k / 4, win < 0.01 ? 1 : 0) + ' ms', ml + pw * k / 4, H - 6); }
      g.textAlign = 'right'; g.fillText(sim.S.svOn ? T('scopePwm', sim.S.svUs) : '–', ml + pw, mt + 13);
      return;
    }
    const I = Math.max(0.2, sim.Iset * 1.15);
    panel(g, ml, mt, pw, hA, 0, n * dt || win, [{ x: xs, y: ia, c: C.cob, w: 1.8 }, { x: xs, y: ib, c: C.red, w: 1.8 }], { title: T('scopeCurTitle'), lo: -I, hi: I });
    const y1 = mt + hA + 10, y2 = y1 + hS + 6;
    g.fillStyle = C.mute; g.textAlign = 'right'; g.fillText('STEP', ml - 6, y1 + hS / 2 + 4); g.fillText('DIR', ml - 6, y2 + hS / 2 + 4);
    g.strokeStyle = C.ink; g.lineWidth = 1.4; g.beginPath();
    let pulses = 0;
    for (let k = 0; k < n; k++) { const i = (sc.i - n + k + sc.n) % sc.n; if (sc.st[i]) { const x = ml + k / n * pw; g.moveTo(x, y1 + hS); g.lineTo(x, y1 + 2); pulses++; } }
    g.moveTo(ml, y1 + hS); g.lineTo(ml + pw, y1 + hS); g.stroke();
    g.beginPath(); let prev = null;
    for (let k = 0; k < n; k += stride) { const i = (sc.i - n + k + sc.n) % sc.n, yy = sc.dir[i] > 0 ? y2 + 2 : y2 + hS, x = ml + k / n * pw; if (prev === null) g.moveTo(x, yy); else { g.lineTo(x, prev); g.lineTo(x, yy); } prev = yy; }
    g.stroke();
    g.fillStyle = C.mute; g.textAlign = 'center';
    for (let k = 0; k <= 4; k++) { g.textAlign = k === 0 ? 'left' : k === 4 ? 'right' : 'center'; g.fillText(fx(win * 1000 * k / 4, win < 0.01 ? 1 : 0) + ' ms', ml + pw * k / 4, H - 6); }
    g.textAlign = 'right'; g.fillText(T('scopePulses', pulses), ml + pw, mt + 13);
  }

  // ---------------- main loop
  let paused = false, frameN = 0, last = performance.now(), clock = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now; clock += dt;
    if (!paused) sim.advance(dt);
    if (has3D) { stepView(dt); controls.update(); updateScene(clock); render(); if (frameN % 2 === 0) updateLabels(); }
    if (frameN % 3 === 0) updateHud();
    if (frameN % 2 === 1) drawChart();
    if (frameN % 6 === 0) { updatePanels(); updateAlerts(); }
    if (frameN % 20 === 0) drawTorque();
    frameN++;
    requestAnimationFrame(frame);
  }

  function setLang(l) {
    I18N.applyStatic(l);
    try { localStorage.setItem('cubesat-lang', I18N.getLang()); } catch (e) { /* storage blocked */ }
    $('play').textContent = paused ? T('play') : T('pause');
    const mSel = $('motor');
    mSel.innerHTML = Object.entries(CS.MOTORS).map(([k, m]) => `<option value="${k}">${I18N.simLabel('MOTORS', k, m.label)}</option>`).join('');
    mSel.value = sim.P.motor;
    const wSel = $('wire');
    wSel.innerHTML = Object.entries(CS.WIRES).map(([k, w]) => `<option value="${k}">${I18N.simLabel('WIRES', k, w.label)}</option>`).join('');
    wSel.value = sim.P.wire;
    fillMs();
    binds.forEach(b => b.sync());
    applyMethodUI();
    renderBoards();
    updateHud();
    updatePanels();
    updateAlerts();
    lastLeg = ''; legend(); drawChart(); drawTorque();
    if (has3D) { retheme(); labels.forEach(lb => { lb.last = ''; }); }
  }

  function boot() {
    let savedLang = 'th';
    try { savedLang = localStorage.getItem('cubesat-lang') || 'th'; } catch (e) { /* storage blocked */ }
    I18N.applyStatic(savedLang);
    if (has3D) {
      try { build3D(); buildLabels(); }
      catch (e) { has3D = false; console.error(e); }
    }
    if (!has3D) { const s = $('stage'); s.insertAdjacentHTML('beforeend', `<p style="position:absolute;inset:auto 16px 50% 16px;text-align:center">${T('fallback3d')}</p>`); }
    bindAll(); applyMethodUI(); placeBoards3D(); renderBoards();
    document.querySelectorAll('[data-lang-set]').forEach(b => b.addEventListener('click', () => setLang(b.dataset.langSet)));
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const syncTheme = () => { const d = dark(); document.querySelectorAll('[data-theme-set]').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.themeSet === 'dark') === d))); };
    const onTheme = () => { syncTheme(); retheme(); drawTorque(); };
    let saved = null; try { saved = localStorage.getItem('cubesat-theme'); } catch (e) { /* storage blocked */ }
    if (saved === 'light' || saved === 'dark') document.documentElement.dataset.theme = saved;
    document.querySelectorAll('[data-theme-set]').forEach(b => b.addEventListener('click', () => {
      document.documentElement.dataset.theme = b.dataset.themeSet;
      try { localStorage.setItem('cubesat-theme', b.dataset.themeSet); } catch (e) { /* storage blocked */ }
    }));
    syncTheme(); retheme();
    mq.addEventListener ? mq.addEventListener('change', onTheme) : mq.addListener(onTheme);
    new MutationObserver(onTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(retheme);
    const cro = new ResizeObserver(() => { drawChart(); drawTorque(); }); cro.observe($('chartWrap'));
    requestAnimationFrame(frame);
  }

  window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
