// The engines as real 3D models: a museum-style cutaway in lit metal, drawn with the shared 3D
// workshop in kit3d.js. Every position comes from engine-physics.js, the same maths as
// the flat drawings in engine-view.js, which stay as the fallback when a device has no WebGL.
//
// Axes, in mm: crank along z with the front of the engine at +z, up = +y. Angles in the maths are clockwise
// seen from the front, which is a negative rotation about z here.
import {
  THREE, V3, gl, merge, extrude, box, rodZ, lathe, poly, circleHole, sector, toothed, springGeometry, hull, draw3D as drawModel, project,
} from './kit3d.js?v=1';
import {
  RAD, CAMS, cycleOf, wristDistance, camLobe, valveLift, flameGlow, sparkAdvance, wrap,
  ROTARY, housingPoint, flankPoint, rotorPose, chamberPhase,
} from './engine-physics.js?v=1';

const FLAME = new THREE.Color('#ffb648');

const PI = Math.PI;
const TAPPET = 38; // valve seat to top of the closed tappet

const M = new THREE.Matrix4();
const M2 = new THREE.Matrix4();
const P = V3(0, 0, 0);
const Q = new THREE.Quaternion();
const S = V3(1, 1, 1);
const Z = V3(0, 0, 1);

/* ------------------------------------------------ piston engines ------------------------------------------------ */
// front = false: the whole engine, cut open along the cylinders. front = true: a slice through the first crank throw.
function buildPistonModel(eng, front) {
  const { mats } = gl;
  const group = new THREE.Group();
  const B = eng.bore;
  const pitch = B * (eng.pitch || 1.14);
  const xs = eng.cylinders.map((c) => c.x);
  const first = eng.cylinders.find((c) => c.i === 0 && c.row === 0);
  const partner = eng.cylinders.find((c) => c.i === 0 && c !== first && Math.abs(Math.abs(c.tilt - first.tilt) - eng.vAngle) < 0.1);
  const cyls = front ? (partner ? [partner, first] : [first]) : eng.cylinders;
  const mid = front ? first.x : (Math.min(...xs) + Math.max(...xs)) / 2;
  const zOf = (x) => -(x - mid) * pitch;
  const tilts = [...new Set(cyls.map((c) => c.tilt))];
  const narrow = eng.rows.length > 2; // W16: two rows per head, so one camshaft per row works both kinds of valve
  const pinR = B * 0.24;
  const mainR = B * 0.28;
  const cw = eng.r + B * 0.26;
  const rodW = Math.min(B * 0.2, pitch * 0.2) * (narrow ? 0.82 : 1);
  const webT = Math.min(B * 0.13, pitch * 0.13);
  const W = B * 0.76; // half width of a block
  const splay = narrow ? 0 : 14 * RAD;
  const seat = narrow ? 0 : B * 0.23;
  const roof = B * 0.5 * Math.tan(narrow ? 6 * RAD : splay);
  const seatY = eng.deck + roof * (narrow ? 0.9 : 0.54);
  const camUp = TAPPET + 17;
  const camX = seat + Math.sin(splay) * camUp;
  const camY = seatY + Math.cos(splay) * camUp;
  const boreLen = eng.stroke + eng.crown * 1.75;
  const bottom = eng.deck - boreLen;
  const fitPoints = [];

  const add = (geo, mat, parent = group) => {
    const m = new THREE.Mesh(Array.isArray(geo) ? merge(geo) : geo, mat);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const many = (geo, mat, count) => {
    const m = new THREE.InstancedMesh(geo, mat, count);
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(m);
    return m;
  };
  const coverMat = new THREE.MeshStandardMaterial({ color: eng.paint || '#8f1f1b', metalness: 0.25, roughness: 0.48, bumpMap: gl.bumpMap, bumpScale: 2.6 });

  const zFront = front ? 34 : zOf(Math.min(...xs)) + pitch * 0.5 + 16; // timing drive

  /* --- valves: which side, where, and how they lean --- */
  // the intake side faces the middle of the V, as on nearly every V engine
  const inSide = (tilt) => (tilt < 0 && eng.vAngle ? 1 : -1);
  const valvesOf = (tilt) => {
    const list = [];
    for (const kind of ['in', 'ex']) {
      const side = kind === 'in' ? inSide(tilt) : -inSide(tilt);
      if (narrow) list.push({ kind, x: 0, z: (kind === 'in' ? 1 : -1) * B * 0.22, lean: 0, r: B * 0.18 });
      else for (const z of front ? [0] : [-B * 0.205, B * 0.205]) {
        list.push({ kind, x: side * seat, z, lean: side * splay, r: B * (kind === 'in' ? 0.19 : 0.165) });
      }
    }
    return list;
  };
  const valves = cyls.flatMap((c) => valvesOf(c.tilt).map((v) => ({ c, ...v })));

  /* --- castings that stay still --- */
  const outer = Math.max(...tilts.map(Math.abs)); // only the outermost rows carry the casting
  const shut = front ? 0.6 * B : 0;
  for (const tilt of tilts) {
    const bank = new THREE.Group();
    bank.rotation.z = -tilt * RAD;
    group.add(bank);
    const row = cyls.filter((c) => c.tilt === tilt);
    const ss = row.map((c) => (c.x - mid) * pitch);
    const s0 = Math.min(...ss) - pitch / 2;
    const s1 = Math.max(...ss) + pitch / 2;
    const k = tilt > 0 ? 1 : -1; // the half that is kept: always the one away from the eye
    if (front) {
      // cut straight across the cylinder: walls left and right, everything behind them kept
      const s = new THREE.Shape();
      s.moveTo(-W, 0); s.lineTo(-W, shut); s.lineTo(W, shut); s.lineTo(W, 0); s.lineTo(B / 2 + 3, 0);
      s.absarc(0, 0, B / 2 + 3, 0, PI, false);
      s.closePath();
      add(extrude(s, boreLen, 0).rotateX(-PI / 2).translate(0, bottom, ss[0] * -1), mats.cast, bank);
      add(new THREE.CylinderGeometry(B / 2 + 0.8, B / 2 + 0.8, boreLen, 40, 1, true, PI / 2, PI).translate(0, bottom + boreLen / 2, -ss[0]), mats.liner, bank);
      for (const q of [-1, 1]) {
        const w = W - B / 2 - 3;
        add(box(w, boreLen, 1, q * (B / 2 + 3 + w / 2), bottom + boreLen / 2, 0.4 - ss[0]), mats.cut, bank);
        add(box(3, boreLen, 1.4, q * (B / 2 + 1.6), bottom + boreLen / 2, 0.5 - ss[0]), mats.polished, bank);
        // cooling water passages show as slots in the cut face
        add(box(w * 0.36, boreLen * 0.55, 1, q * (B / 2 + 3 + w * 0.42), eng.deck - boreLen * 0.36, 1 - ss[0]), mats.dark, bank);
      }
      // the head, with the tent-shaped chamber and the two ports cut out of it
      const top = eng.deck + roof + 24;
      const head = poly([[-W, eng.deck], [-B / 2, eng.deck], [0, eng.deck + roof], [B / 2, eng.deck], [W, eng.deck], [W, top], [-W, top]]);
      add(extrude(head, shut, -shut - ss[0]), mats.cast, bank);
      const face = new THREE.ShapeGeometry(head).translate(0, 0, 0.5 - ss[0]);
      add(face, mats.machined, bank);
      for (const v of valvesOf(tilt)) {
        const d = Math.sign(v.x);
        const curve = new THREE.QuadraticBezierCurve3(V3(v.x, seatY + 1, 0), V3(v.x + d * 4, seatY + 15, 0), V3(d * W, seatY + 17, 0));
        add(new THREE.TubeGeometry(curve, 20, B * 0.105, 14).scale(1, 1, 0.09).translate(0, 0, 0.8 - ss[0]), v.kind === 'in' ? mats.intake : mats.exhaust, bank);
      }
      const shellPts = [];
      const cover = (grow) => [[-W + 2 - grow, top], [-W + 2 - grow, camY + 8], [-W * 0.6, camY + 38 + grow], [W * 0.6, camY + 38 + grow], [W - 2 + grow, camY + 8], [W - 2 + grow, top]];
      shellPts.push(...cover(0), ...cover(-5).reverse());
      add(extrude(poly(shellPts), shut, -shut - ss[0], 0), coverMat, bank);
      add(extrude(poly(cover(-3)), 3, -shut - ss[0]), mats.dark, bank);
      for (const x of [-W, W]) for (const y of [bottom, camY + 40]) fitPoints.push(V3(x, y, 0).applyAxisAngle(Z, -tilt * RAD));
      continue;
    }
    // half a liner behind every piston
    add(ss.map((s) => new THREE.CylinderGeometry(B / 2 + 0.8, B / 2 + 0.8, boreLen, 36, 1, true, k > 0 ? 0 : PI, PI)
      .translate(0, bottom + boreLen / 2, -s)), mats.liner, bank);
    const full = Math.abs(tilt) === outer;
    if (full) {
      const s = new THREE.Shape();
      s.moveTo(0, s0); s.lineTo(k * W, s0); s.lineTo(k * W, s1); s.lineTo(0, s1);
      const cuts = [];
      let edge = s1;
      for (const c of [...ss].sort((a, b) => b - a)) {
        const R = B / 2 + 2.4;
        cuts.push([c + R, edge]);
        s.lineTo(0, c + R);
        s.absarc(0, c, R, PI / 2, k > 0 ? -PI / 2 : PI * 1.5, k > 0);
        edge = c - R;
      }
      cuts.push([s0, edge]);
      s.closePath();
      add(extrude(s, boreLen, 0).rotateX(-PI / 2).translate(0, bottom, 0), mats.cast, bank);
      add(cuts.map(([a, b]) => box(1, boreLen, b - a, -k * 0.3, bottom + boreLen / 2, -(a + b) / 2)), mats.cut, bank);
      // stiffening ribs on the outside of the block
      add(ss.map((c) => box(7, boreLen * 0.86, 7, k * (W + 2), bottom + boreLen / 2, -c - pitch / 2 + 6)), mats.cast, bank);
      const slab = 11;
      const wall = eng.deck + roof + 30;
      add(extrude(poly([[0, eng.deck + roof], [k * B * 0.5, eng.deck], [k * W, eng.deck], [k * W, wall], [k * (W - 8), wall],
        [k * (W - 8), eng.deck + slab], [k * B * 0.5, eng.deck + slab], [0, eng.deck + roof + slab]]), s1 - s0, -s1), mats.cast, bank);
      add(box(1, slab, s1 - s0, -k * 0.3, eng.deck + roof + slab / 2, -(s0 + s1) / 2), mats.cut, bank);
      // painted cam cover, only its far half
      const arc = (g) => [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => {
        const a = t * PI * 0.42;
        return [k * (W + g) * Math.cos(a) ** 0.7, wall + (camY + 36 + g - wall) * Math.sin(a)];
      });
      add(extrude(poly([...arc(2), ...arc(-3).reverse()]), s1 - s0, -s1), coverMat, bank);
      const bolts = ss.flatMap((c) => [-0.25, 0.25].map((q) => new THREE.CylinderGeometry(4.5, 4.5, 6, 6).translate(k * (W + 3), wall + 4, -c - q * pitch)));
      add(bolts, mats.polished, bank);
      add(box(5, 5, s1 - s0, k * (W + 1), wall, -(s0 + s1) / 2), mats.machined, bank);
    }
    // cam bearing stands between the cylinders
    const stands = [];
    for (const s of [...ss.map((c) => c - pitch / 2), Math.max(...ss) + pitch / 2]) {
      const base = eng.deck + roof + 9;
      const xsCam = narrow ? [0] : [-camX, camX];
      stands.push(extrude(poly([[xsCam[0] - 13, base], [xsCam[xsCam.length - 1] + 13, base], [xsCam[xsCam.length - 1] + 13, base + 10], [xsCam[0] - 13, base + 10]]), 8, -s - 4));
      for (const x of xsCam) {
        const sh = new THREE.Shape();
        sh.moveTo(x - 13, base + 8); sh.lineTo(x + 13, base + 8); sh.lineTo(x + 16, camY);
        sh.absarc(x, camY, 16, 0, PI, false);
        sh.closePath();
        sh.holes.push(circleHole(x, camY, 11.4));
        stands.push(extrude(sh, 8, -s - 4, 0.8));
      }
    }
    add(stands, mats.machined, bank);
    for (const x of [-W, W]) for (const s of [s0, s1]) for (const y of [bottom, camY + 34]) {
      if (Math.sign(x) === -k && y > bottom && !narrow) fitPoints.push(V3(-k * (camX + 24), y, -s).applyAxisAngle(Z, -tilt * RAD));
      else fitPoints.push(V3(x, y, -s).applyAxisAngle(Z, -tilt * RAD));
    }
  }

  /* --- crankshaft: main journals, webs with counterweights, crankpins, all one solid part --- */
  const crank = new THREE.Group();
  group.add(crank);
  const webShape = (a) => {
    const s = new THREE.Shape();
    s.absarc(0, eng.r, pinR * 1.25, 0, PI, false);
    s.lineTo(-mainR * 1.12, -mainR * 0.2);
    s.absarc(0, 0, cw, -PI / 2 - 1.12, -PI / 2 + 1.12, false);
    s.lineTo(mainR * 1.12, -mainR * 0.2);
    s.closePath();
    return (z) => extrude(s, webT, z - webT / 2, Math.min(2, webT * 0.2)).rotateZ(-a);
  };
  const webs = [];
  const steel = [];
  const throws = [...eng.throws].sort((a, b) => a.x0 - b.x0);
  const spans = [];
  throws.forEach((t, i) => {
    const za = zOf(t.x0) + rodW * 0.58;
    const zb = zOf(t.x1) - rodW * 0.58;
    const prev = throws[i - 1];
    const next = throws[i + 1];
    const joinedL = prev && t.x0 - prev.x1 < 0.3;
    const joinedR = next && next.x0 - t.x1 < 0.3;
    const px = eng.r * Math.sin(t.pin);
    const py = eng.r * Math.cos(t.pin);
    steel.push(rodZ(pinR, za - zb + 2, px, py, (za + zb) / 2));
    const make = webShape(t.pin);
    const cutAway = front && t.cyls.includes(first); // the slice view takes the front web off so the rod shows
    if (!joinedL && !cutAway) webs.push(make(za + webT / 2));
    if (!joinedR) webs.push(make(zb - webT / 2));
    spans.push([za + webT, zb - webT]);
  });
  const nose = zOf(Math.min(...xs)) + pitch * 0.5;
  const tail = zOf(Math.max(...xs)) - pitch * 0.5;
  const mains = [];
  if (!front) mains.push([nose, spans[0][0]]);
  if (!front) steel.push(rodZ(mainR * 0.5, zFront + 26 - nose, 0, 0, (zFront + 26 + nose) / 2));
  for (let i = 1; i < spans.length; i++) if (spans[i - 1][1] - spans[i][0] > 1) mains.push([spans[i - 1][1], spans[i][0]]);
  mains.push([spans[spans.length - 1][1], tail]);
  for (const [a, b] of mains) steel.push(rodZ(mainR, a - b + 2, 0, 0, (a + b) / 2, 40));
  add(webs, mats.forged, crank);
  add(steel, mats.polished, crank);
  if (!front) {
    // flywheel flange with its ring of bolts at the back, pulley at the front
    const flange = [rodZ(mainR * 1.35, 9, 0, 0, tail - 4, 40)];
    for (let q = 0; q < 8; q++) flange.push(rodZ(4, 7, Math.cos(q * PI / 4) * mainR, Math.sin(q * PI / 4) * mainR, tail - 11, 6));
    add(flange, mats.machined, crank);
  }

  /* --- crankcase behind the crank, with a bearing wall at every main journal --- */
  if (!front) {
    const corner = Math.atan2(W, bottom);
    const hi = Math.max(...tilts) * RAD;
    const lo = Math.min(...tilts) * RAD;
    const Rc = Math.max(cw + 9, Math.hypot(W, bottom));
    const a0 = eng.vAngle ? hi + corner : PI - 0.3;
    const a1 = PI * 2 + (eng.vAngle ? lo - corner : -corner);
    add(extrude(sector(Rc - 7, Rc, a0, a1), nose - tail, tail), mats.cast);
    add([[a0, 1], [a1, -1]].map(([a]) => box(1, 7, nose - tail).rotateZ(PI / 2 - a + PI / 2).translate((Rc - 3.5) * Math.sin(a), (Rc - 3.5) * Math.cos(a), (nose + tail) / 2)), mats.cut);
    const bulk = [];
    const shells = [];
    for (const [a, b] of mains) {
      const t = Math.min(16, (a - b) * 0.62);
      bulk.push(extrude(sector(mainR + 3, Rc - 5, a0 + 0.12, a1 - 0.12), t, (a + b) / 2 - t / 2));
      shells.push(extrude(sector(mainR + 0.3, mainR + 3.2, a0 + 0.12, a1 - 0.12), t + 1.5, (a + b) / 2 - t / 2 - 0.75));
    }
    add(bulk, mats.cast);
    add(shells, mats.bronze);
    for (const a of [a0, (a0 + a1) / 2, a1, PI]) for (const z of [nose, tail - 14]) fitPoints.push(V3(Rc * Math.sin(a), Rc * Math.cos(a), z));
  } else for (let a = 0; a < 6; a++) fitPoints.push(V3(cw * Math.sin(a), cw * Math.cos(a), 0));

  /* --- pistons, rings, wrist pins, rods --- */
  const R = B / 2 - 0.8;
  const c = eng.crown;
  const g1 = [0.13, 0.25, 0.37].flatMap((f) => [[R, c * (1 - f)], [R - 3, c * (1 - f)], [R - 3, c * (1 - f) - 2.4], [R, c * (1 - f) - 2.4]]);
  const skirt = (from) => lathe([[R - 5, c * 0.5], [R - 0.3, c * 0.5], [R - 0.3, -c * 0.45], [R - 1.4, -c * 0.6], [R - 5, -c * 0.6], [R - 5, c * 0.5]], 16, from, PI * 0.62);
  const pistonGeo = merge([
    lathe([[0, c - 1.6], [R * 0.72, c - 1.6], [R * 0.8, c], [R - 1.2, c], [R, c - 1.2], ...g1, [R, c * 0.46], [R - 5, c * 0.42], [R - 7, c * 0.55], [0, c * 0.6]], 56),
    skirt(PI / 2 - PI * 0.31), skirt(-PI / 2 - PI * 0.31), // slipper skirt: only the two sides that push on the bore
    ...[-1, 1].map((q) => extrude((() => { const s = new THREE.Shape(); s.absarc(0, 0, B * 0.17, PI, PI * 2, false); s.lineTo(B * 0.2, c * 0.5); s.lineTo(-B * 0.2, c * 0.5); s.closePath(); s.holes.push(circleHole(0, 0, B * 0.115)); return s; })(), B * 0.13, q * B * 0.27 - B * 0.065, 1)),
  ]);
  const ringGeo = merge([0.13, 0.25, 0.37].map((f) => new THREE.CylinderGeometry(B / 2 - 0.35, B / 2 - 0.35, 2, 48).translate(0, c * (1 - f) - 1.2, 0)));
  const pistons = many(pistonGeo, mats.piston, cyls.length);
  const rings = many(ringGeo, mats.ring, cyls.length);
  const pins = many(rodZ(B * 0.11, B * 0.7), mats.polished, cyls.length);
  const L = eng.rod;
  const big = pinR * 1.42;
  const small = B * 0.165;
  const ring = (r, hole, w, y) => { const s = new THREE.Shape(); s.absarc(0, y, r, 0, PI * 2, false); s.holes.push(circleHole(0, y, hole)); return extrude(s, w, -w / 2, 1); };
  const beam = (wTop, wBot, depth) => extrude(poly([[-wTop, -small * 0.8], [wTop, -small * 0.8], [wBot, -L + big * 0.82], [-wBot, -L + big * 0.82]]), depth, -depth / 2, 0.4);
  const rail = (q) => extrude(poly([[q * B * 0.075, -small * 0.7], [q * B * 0.11, -small * 0.7], [q * B * 0.17, -L + big * 0.7], [q * B * 0.125, -L + big * 0.7]]), rodW * 0.78, -rodW * 0.39, 0.6);
  const rodGeo = merge([
    ring(small, B * 0.112, rodW, 0), ring(big, pinR, rodW, -L),
    beam(B * 0.1, B * 0.16, rodW * 0.3), rail(-1), rail(1),
    // the cap that bolts round the crankpin
    ...[-1, 1].flatMap((q) => [box(big * 0.34, big * 0.75, rodW * 0.8, q * big * 0.98, -L, 0), new THREE.CylinderGeometry(big * 0.13, big * 0.13, big * 1.15, 6).translate(q * big * 1.0, -L, 0)]),
  ]);
  const rods = many(rodGeo, mats.rod, cyls.length);
  const shellsMesh = many(extrude((() => { const s = new THREE.Shape(); s.absarc(0, -L, pinR + 2.6, 0, PI * 2, false); s.holes.push(circleHole(0, -L, pinR + 0.2)); return s; })(), rodW + 1, -rodW / 2 - 0.5), mats.bronze, cyls.length);

  /* --- valves with springs and buckets --- */
  const valveGeo = (r) => merge([
    lathe([[0, -1.6], [r - 0.6, -1.6], [r, -0.8], [r, 0.8], [r * 0.62, 3.4], [r * 0.32, 7], [3, 13], [2.7, 18], [2.7, TAPPET - 4], [0, TAPPET - 4]], 28),
  ]);
  const kinds = {};
  for (const kind of ['in', 'ex']) {
    const list = valves.filter((v) => v.kind === kind);
    kinds[kind] = { list, mesh: many(valveGeo(list[0].r), kind === 'in' ? mats.intake : mats.exhaust, list.length) };
  }
  const springs = many(springGeometry(8.4, 1.5, 5.5), mats.spring, valves.length);
  const buckets = many(merge([
    lathe([[0, 0], [10.5, 0], [11.5, -1], [11.5, -8], [10, -8], [10, -2.5], [0, -2.5]], 28),
    lathe([[2.4, -8], [9.4, -8], [9.4, -10.5], [2.4, -10.5]], 24),
  ]), mats.polished, valves.length);
  const seatsGeo = many(lathe([[2.8, 12], [9.6, 12], [9.6, 14.2], [5, 14.2], [4.4, 20], [2.8, 20], [2.8, 12]], 20), mats.bronze, valves.length);

  /* --- camshafts --- */
  const shafts = []; // each set of lobes is one part turning at half crank speed
  const lobeShape = (l) => {
    const s = new THREE.Shape();
    s.absarc(0, 0, l.base, l.half, PI * 2 - l.half, false);
    s.absarc(l.e, 0, l.nose, -l.half, l.half, false);
    s.closePath();
    return s;
  };
  const camKeys = eng.cam === 'vtecLow' ? ['vtecLow', 'vtecHigh'] : [eng.cam];
  for (const tilt of tilts) {
    const bank = new THREE.Group();
    bank.rotation.z = -tilt * RAD;
    group.add(bank);
    const row = cyls.filter((q) => q.tilt === tilt);
    const zs = row.map((q) => zOf(q.x));
    const here = valvesOf(tilt);
    for (const kind of narrow ? ['both'] : ['in', 'ex']) {
      const mine = here.filter((v) => kind === 'both' || v.kind === kind);
      const spin = new THREE.Group();
      spin.position.set(narrow ? 0 : Math.sign(mine[0].x) * camX, camY, 0);
      bank.add(spin);
      const za = front ? zs[0] + 26 : zFront + 4;
      const zb = front ? zs[0] - 0.55 * B : Math.min(...zs) - pitch * 0.5 - 6;
      add(rodZ(10.6, za - zb, 0, 0, (za + zb) / 2, 28), mats.machined, spin);
      for (const key of camKeys) {
        for (const vk of ['in', 'ex']) {
          const l = camLobe(CAMS[key], vk);
          const geos = [];
          for (const q of row) for (const v of mine.filter((o) => o.kind === vk)) {
            geos.push(extrude(lobeShape(l), 13, -6.5, 0.8, 30).rotateZ(-PI / 2 + (q.fire + l.peak) / 2 - v.lean).translate(0, 0, zOf(q.x) + v.z));
          }
          if (geos.length) add(geos, mats.lobe, spin).userData.cam = key;
        }
      }
      // coloured band on the end so the two shafts can be told apart
      if (!narrow) add(rodZ(12.5, 5, 0, 0, za - 3, 28), mine[0].kind === 'in' ? mats.intake : mats.exhaust, spin);
      shafts.push(spin);
    }
  }

  /* --- timing drive --- */
  const drive = [];
  const chains = [];
  if (eng.gearDrive) {
    const rc = 15.5;
    const rCam = 31;
    const n = 3;
    let lowR = 5;
    let highR = 80;
    const gap = (ri) => { const y = rc + ri * (2 * n - 1); return y > camY ? -1 : Math.hypot(camY - y, camX) - (rCam + ri); };
    for (let i = 0; i < 40; i++) { const m = (lowR + highR) / 2; if (gap(m) > 0) lowR = m; else highR = m; }
    const ri = lowR;
    // the gears would hide everything in the front view, so there only one side wears them
    (front ? tilts.slice(-1) : tilts).forEach((tilt, b) => {
      const bank = new THREE.Group();
      bank.rotation.z = -tilt * RAD;
      group.add(bank);
      const gear = (r, x, y, turn, mat, holes) => {
        const m = add(extrude(toothed(r, Math.round(r * 0.72), 1.6, holes, 5), 9, -4.5, 0.6, 12), mat, bank);
        m.position.set(x, y, zFront + b * 11);
        drive.push([m, turn]);
      };
      gear(rc, 0, 0, 1, mats.machined, 0);
      for (let i = 0; i < n; i++) gear(ri, 0, rc + ri + i * 2 * ri, (i % 2 ? 1 : -1) * (rc / ri), mats.machined, 6);
      for (const q of [-1, 1]) gear(rCam, q * camX, camY, 0.5, mats.bronze, 5);
    });
  } else {
    const rCam = narrow ? 34 : Math.min(30, camX - 2.5);
    const teeth = 12;
    const step = (PI * rCam) / teeth; // half-size sprocket on the crank: 12 teeth, 24 on the cams
    tilts.forEach((tilt, b) => {
      const bank = new THREE.Group();
      bank.rotation.z = -tilt * RAD;
      group.add(bank);
      const z = zFront + (b % 2) * 10 + (narrow ? Math.floor(b / 2) * 20 : 0);
      const sprocket = (r, n, x, y, turn) => {
        const m = add(extrude(toothed(r - 1, n, 2, front ? 0 : n > 12 ? 5 : 0, front ? r * 0.8 : 6), 4, -2, 0.4, 14), mats.machined, bank);
        if (front && n > 12) add([0, 1, 2].map((q) => box(r * 1.7, 3, 2).rotateZ((q * PI) / 3)), mats.machined, m);
        m.position.set(x, y, z);
        drive.push([m, turn]);
      };
      sprocket(rCam / 2, teeth, 0, 0, 1);
      const centres = narrow ? [[0, camY]] : [[-camX, camY], [camX, camY]];
      for (const [x, y] of centres) sprocket(rCam, teeth * 2, x, y, 0.5);
      const ringPts = [];
      for (const [x, y, r] of [[0, 0, rCam / 2], ...centres.map(([x, y]) => [x, y, rCam])]) {
        for (let q = 0; q < 60; q++) ringPts.push([x + r * Math.cos((q * PI) / 30), y + r * Math.sin((q * PI) / 30)]);
      }
      const loop = hull(ringPts).reverse(); // clockwise from the front
      const at = [0];
      for (let i = 0; i < loop.length; i++) { const [p, q] = [loop[i], loop[(i + 1) % loop.length]]; at.push(at[i] + Math.hypot(q[0] - p[0], q[1] - p[1])); }
      const len = at[loop.length];
      const count = Math.round(len / step / 2) * 2;
      chains.push({ loop, at, len, count, z, step: len / count, speed: rCam / 2, turn: new THREE.Matrix4().makeRotationZ(-tilt * RAD) });
    });
    const total = chains.reduce((n, q) => n + q.count, 0);
    const w = step;
    const plate = (h) => { const s = new THREE.Shape(); s.absarc(-w / 2, 0, h, PI / 2, PI * 1.5, false); s.absarc(w / 2, 0, h, -PI / 2, PI / 2, false); s.closePath(); return s; };
    const link = merge([
      ...[-1, 1].map((q) => extrude(plate(3), 1.2, q * 3.4 - 0.6, 0, 8)), rodZ(2, 8.4, w / 2, 0, 0, 10),
    ]);
    chains.mesh = many(link, mats.chain, total);
  }

  /* --- spark plugs --- */
  const plugX = narrow ? -B * 0.3 : 0;
  const tip = eng.deck + (narrow ? 0 : roof) - 3;
  const plugs = [
    many(merge([new THREE.CylinderGeometry(6, 6, 12, 6).translate(0, 16, 0), new THREE.CylinderGeometry(4, 4, 11, 16).translate(0, 6, 0), new THREE.CylinderGeometry(3, 3, 5, 12).translate(0, 43, 0)]), mats.machined, cyls.length),
    many(new THREE.CylinderGeometry(3.4, 4.6, 20, 18).translate(0, 31, 0), mats.ceramic, cyls.length),
  ];
  if (front) plugs.forEach((m) => { m.renderOrder = 1; });

  /* --- gas and fire --- */
  const gasGeo = new THREE.CylinderGeometry(B / 2 - 1, B / 2 - 1, 1, 36).translate(0, 0.5, 0);
  const gas = cyls.map((q) => {
    const bank = new THREE.Group();
    bank.rotation.z = -q.tilt * RAD;
    bank.position.z = zOf(q.x);
    const cloud = new THREE.Mesh(gasGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
    const fire = new THREE.Mesh(gasGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: gl.glow, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, toneMapped: false }));
    cloud.renderOrder = 2; fire.renderOrder = 3; flash.renderOrder = 4;
    bank.add(cloud, fire, flash);
    group.add(bank);
    return { c: q, bank, cloud, fire, flash };
  });

  const bankTurn = new Map(tilts.map((t) => [t, new THREE.Matrix4().makeRotationZ(-t * RAD)]));
  const place = (mesh, i, tilt, x, y, z, turn = 0, sy = 1) => {
    M.compose(P.set(x, y, z), Q.setFromAxisAngle(Z, turn), S.set(1, sy, 1));
    mesh.setMatrixAt(i, M2.multiplyMatrices(bankTurn.get(tilt), M));
  };
  cyls.forEach((q, i) => plugs.forEach((m) => place(m, i, q.tilt, plugX, tip, zOf(q.x))));
  valves.forEach((v, i) => place(seatsGeo, i, v.c.tilt, v.x, seatY, zOf(v.c.x) + v.z, -v.lean));

  function update(st) {
    const camKey = st.cam || eng.cam;
    const lob = { in: camLobe(CAMS[camKey], 'in'), ex: camLobe(CAMS[camKey], 'ex') };
    crank.rotation.z = -st.crankAngle;
    for (const s of shafts) {
      s.rotation.z = -st.crankAngle / 2;
      for (const m of s.children) if (m.userData.cam) m.visible = m.userData.cam === camKey;
    }
    for (const [m, turn] of drive) m.rotation.z = -st.crankAngle * turn;
    cyls.forEach((q, i) => {
      const cyc = cycleOf(q, st.crankAngle);
      const y = wristDistance(cyc, eng.r, eng.rod);
      const z = zOf(q.x);
      place(pistons, i, q.tilt, 0, y, z);
      place(rings, i, q.tilt, 0, y, z);
      place(pins, i, q.tilt, 0, y, z);
      const swing = Math.asin((eng.r * Math.sin(cyc)) / eng.rod);
      place(rods, i, q.tilt, 0, y, z, swing);
      place(shellsMesh, i, q.tilt, 0, y, z, swing);
    });
    for (const kind of ['in', 'ex']) kinds[kind].list.forEach((v, i) => {
      const lift = valveLift(cycleOf(v.c, st.crankAngle), lob[kind]);
      place(kinds[kind].mesh, i, v.c.tilt, v.x - Math.sin(v.lean) * lift, seatY - Math.cos(v.lean) * lift, zOf(v.c.x) + v.z, -v.lean);
    });
    valves.forEach((v, i) => {
      const lift = valveLift(cycleOf(v.c, st.crankAngle), lob[v.kind]);
      const z = zOf(v.c.x) + v.z;
      const up = (d) => [v.x + Math.sin(v.lean) * d, seatY + Math.cos(v.lean) * d];
      const [bx, by] = up(TAPPET - lift);
      place(buckets, i, v.c.tilt, bx, by, z, -v.lean);
      const [sx, sy] = up(14);
      place(springs, i, v.c.tilt, sx, sy, z, -v.lean, TAPPET - 10.5 - 14 - lift);
    });
    let n = 0;
    for (const ch of chains) {
      let seg = 0;
      const shift = wrap(st.crankAngle * ch.speed, ch.step * 2);
      for (let i = 0; i < ch.count; i++) {
        const d = i * ch.step + shift;
        const w = d >= ch.len ? d - ch.len : d;
        if (d >= ch.len && ch.at[seg] > w) seg = 0;
        while (ch.at[seg + 1] < w) seg++;
        const [p, q] = [ch.loop[seg], ch.loop[(seg + 1) % ch.loop.length]];
        const t = (w - ch.at[seg]) / (ch.at[seg + 1] - ch.at[seg] || 1);
        const thin = i % 2 ? 1 : 0.72; // inner and outer links take turns
        M.compose(P.set(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, ch.z), Q.setFromAxisAngle(Z, Math.atan2(q[1] - p[1], q[0] - p[0])), S.set(1, 1, thin));
        chains.mesh.setMatrixAt(n++, M2.multiplyMatrices(ch.turn, M));
      }
    }
    group.traverse((m) => { if (m.isInstancedMesh) m.instanceMatrix.needsUpdate = true; });

    const adv = sparkAdvance(st.rpm, st.boost);
    const hot = [];
    for (const g of gas) {
      const cyc = cycleOf(g.c, st.crankAngle);
      const y = wristDistance(cyc, eng.r, eng.rod) + eng.crown;
      const h = Math.max(0.5, eng.deck + roof * 0.4 - y);
      for (const m of [g.cloud, g.fire]) { m.position.y = y; m.scale.y = h; }
      const squash = cyc > PI * 3 ? (cyc - PI * 3) / PI : 0;
      if (cyc > PI * 2) { g.cloud.material.color.set('#3f86ff'); g.cloud.material.opacity = (0.16 + squash * 0.3) * (st.running ? 1 : 0.4); }
      else { g.cloud.material.color.set('#8a5f43'); g.cloud.material.opacity = (cyc < PI ? 0.26 : 0.26 - ((cyc - PI) / PI) * 0.16) * (st.running ? 1 : 0.3); }
      const burn = st.sparkOn ? flameGlow(cyc, adv) * (0.5 + st.throttle * 0.5) : 0;
      g.fire.visible = g.flash.visible = burn > 0.01;
      if (burn > 0.01) {
        g.fire.material.color.set(st.rich ? '#ff7a1c' : '#ff9a3a').multiplyScalar(burn * 0.75);
        g.flash.material.color.set(st.rich ? '#ffb050' : '#cfe4ff').multiplyScalar(burn);
        g.flash.position.set(0, eng.deck + roof * 0.3 - Math.min(h * 0.35, B * 0.2), 0);
        g.flash.scale.setScalar(B * (0.7 + 0.75 * Math.min(1, h / B)));
        hot.push([burn, g]);
      }
    }
    hot.sort((a, b) => b[0] - a[0]);
    gl.lamps.forEach((l, i) => {
      l.intensity = hot[i] ? hot[i][0] * 900 : 0;
      if (hot[i]) l.position.set(-Math.sign(hot[i][1].c.tilt || -1) * B * 0.7, eng.deck - 6, 0).applyMatrix4(hot[i][1].bank.matrix);
    });
  }

  const labels = cyls.map((q) => ({
    c: q, text: String(q.n), at: V3(0, camY + (front ? 58 : 52), zOf(q.x)).applyAxisAngle(Z, -q.tilt * RAD),
  }));
  if (!front) {
    for (const l of labels) fitPoints.push(l.at);
    for (const t of tilts) for (const x of [-1, 1]) fitPoints.push(V3(x * (camX + 32), camY + 20, zFront + 14).applyAxisAngle(Z, -t * RAD));
  }
  const view = front ? { yaw: 78, pitch: 7 } : eng.vAngle >= 170 ? { yaw: 13, pitch: 66 } : eng.vAngle ? { yaw: 13, pitch: 72 } : { yaw: 30, pitch: 17 };
  return { group, update, labels: front ? [] : labels, view, fitPoints };
}

/* ------------------------------------------------ rotary ------------------------------------------------ */
// The two rotors stand side by side (on the real engine one sits behind the other), covers off.
function buildRotaryModel() {
  const { mats } = gl;
  const group = new THREE.Group();
  const flip = ([a, b]) => [b, a]; // long axis upright, ports on the left, turning clockwise
  const { e } = ROTARY;
  const DEPTH = 80; // real rotor width
  const add = (geo, mat, parent) => {
    const m = new THREE.Mesh(Array.isArray(geo) ? merge(geo) : geo, mat);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const outline = (grow, n = 96) => Array.from({ length: n }, (_, k) => {
    const p = housingPoint((k / n) * PI * 2);
    const l = Math.hypot(p[0], p[1]);
    return flip([p[0] * (1 + grow / l), p[1] * (1 + grow / l)]);
  });
  const path = (pts) => { const h = new THREE.Path(); pts.forEach(([x, y], i) => (i ? h.lineTo(x, y) : h.moveTo(x, y))); h.closePath(); return h; };
  const units = [-1, 1].map((side, r) => {
    const unit = new THREE.Group();
    unit.position.x = side * 124;
    group.add(unit);
    const shell = poly(outline(25));
    shell.holes.push(path(outline(3)));
    const holes = [];
    for (let k = 0; k < 12; k++) {
      const p = outline(14, 12)[k];
      holes.push(p);
    }
    add(extrude(shell, DEPTH, -DEPTH, 1.5), mats.cast, unit);
    const faceRing = poly(outline(22));
    faceRing.holes.push(path(outline(4)));
    add(new THREE.ShapeGeometry(faceRing).translate(0, 0, 0.6), mats.machined, unit);
    const chrome = poly(outline(3.6));
    chrome.holes.push(path(outline(0.3)));
    add(extrude(chrome, DEPTH + 1.2, -DEPTH), mats.polished, unit);
    add(holes.map(([x, y]) => rodZ(5.5, 7, x, y, 3, 6)), mats.machined, unit);
    add(holes.map(([x, y]) => rodZ(8, 2, x, y, 1.4, 20)), mats.polished, unit);
    // water passages round the hot side
    add(outline(14, 24).filter((p, k) => k % 2).map(([x, y]) => rodZ(4, 1, x, y, 0.8, 16)), mats.dark, unit);
    add(new THREE.ShapeGeometry(poly(outline(4))).translate(0, 0, -DEPTH + 1), mats.liner, unit);

    for (const [ang, mat] of [[236, mats.exhaust], [302, mats.intake]]) {
      const p = housingPoint(ang * RAD);
      const l = Math.hypot(p[0], p[1]);
      const [ax, ay] = flip([p[0] * (1 + 2 / l), p[1] * (1 + 2 / l)]);
      const [bx, by] = flip([p[0] * (1 + 36 / l), p[1] * (1 + 36 / l)]);
      const pipe = new THREE.TubeGeometry(new THREE.LineCurve3(V3(ax, ay, -26), V3(bx, by, -26)), 1, 17, 28);
      add(pipe, mat, unit);
      const slot = new THREE.CylinderGeometry(15, 15, 2, 28).rotateZ(PI / 2).translate(0, 0, 0);
      slot.rotateZ(Math.atan2(by - ay, bx - ax)).translate(ax + (bx - ax) * 0.02, ay + (by - ay) * 0.02, -26);
      add(slot, mats.dark, unit);
    }

    const rotor = new THREE.Group();
    unit.add(rotor);
    const flank = [];
    for (let i = 0; i < 3; i++) for (let k = 0; k < 24; k++) flank.push(flip(flankPoint(i, k / 24)));
    const body = poly(flank);
    body.holes.push(circleHole(0, 0, 3 * e + 1.5));
    add(extrude(body, DEPTH - 6, -DEPTH + 3, 1.5), mats.forged, rotor);
    // machined face with the scooped fire pockets and the side seals let into it
    const inner = flank.map(([x, y]) => [x * 0.93, y * 0.93]);
    const land = poly(inner);
    land.holes.push(path(flank.map(([x, y]) => [x * 0.9, y * 0.9])));
    add(extrude(land, 1.6, -3), mats.bronze, rotor);
    const pockets = [];
    for (let i = 0; i < 3; i++) for (const q of [0.3, 0.5, 0.7]) {
      const p = flip(flankPoint(i, q));
      pockets.push(rodZ(7, 1, p[0] * 0.74, p[1] * 0.74, -1.2, 24));
    }
    add(pockets, mats.dark, rotor);
    const apex = [];
    for (let i = 0; i < 3; i++) { const p = flip(flankPoint(i, 0)); apex.push(box(6, 5, DEPTH - 4).rotateZ(Math.atan2(p[1], p[0])).translate(p[0] * 0.985, p[1] * 0.985, -DEPTH / 2)); }
    add(apex, mats.bronze, rotor);
    // ring gear inside the rotor, 51 teeth, rolling round the fixed 34
    const gearRing = new THREE.Shape();
    gearRing.absarc(0, 0, 3 * e + 5, 0, PI * 2, false);
    gearRing.holes.push(path(toothed(3 * e, 51, 1.6).getPoints()));
    add(extrude(gearRing, 13, -14), mats.machined, rotor);
    add(extrude(toothed(2 * e, 34, 1.6, 0, 20), 12, -13.5, 0.4), mats.bronze, unit);

    const shaft = new THREE.Group();
    unit.add(shaft);
    add([rodZ(19, DEPTH + 26, 0, 0, -DEPTH / 2 + 8, 40)], mats.polished, shaft);
    add([rodZ(41, DEPTH - 24, 0, e, -DEPTH / 2 - 6, 48)], mats.machined, shaft); // the off-centre disc the rotor pushes on
    add([box(5, 12, 1.5, 0, 9, 21), rodZ(7, 2, 0, 0, 21, 6)], mats.dark, shaft);

    const N = 32;
    const chambers = [0, 1, 2].map(() => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 1) * 6), 3));
      const idx = [];
      for (let k = 0; k < N; k++) idx.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
      geo.setIndex(idx);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
      m.frustumCulled = false;
      m.renderOrder = 2;
      unit.add(m);
      return m;
    });
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: gl.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    flash.renderOrder = 4;
    unit.add(flash);
    const plugs = [98, 80].map((ang) => {
      const p = housingPoint(ang * RAD);
      const l = Math.hypot(p[0], p[1]);
      const [x, y] = flip([p[0] * (1 + 2 / l), p[1] * (1 + 2 / l)]);
      const turn = Math.atan2(y, x) - PI / 2;
      const put = (g) => g.rotateZ(turn).translate(x, y, -26);
      add([put(new THREE.CylinderGeometry(8, 8, 12, 6).translate(0, 29, 0)), put(new THREE.CylinderGeometry(6, 6, 26, 18).translate(0, 12, 0)), put(new THREE.CylinderGeometry(3.5, 3.5, 6, 12).translate(0, 60, 0))], mats.machined, unit);
      add(put(new THREE.CylinderGeometry(4.4, 6, 24, 18).translate(0, 46, 0)), mats.ceramic, unit);
      return { x, y };
    });
    return { unit, r, rotor, shaft, chambers, flash, plugs, N };
  });
  const colours = ['#96603c', '#6e5a4e', '#4687eb', '#785feb'];
  const alphas = [0.7, 0.5, 0.45, 0.65];

  function update(st) {
    const adv = sparkAdvance(st.rpm, st.boost);
    units.forEach((u, r) => {
      const s = st.crankAngle + r * PI; // half a turn apart
      const pose = rotorPose(s);
      const [px, py] = flip([pose.x, pose.y]);
      u.rotor.position.set(px, py, 0);
      u.rotor.rotation.z = -pose.rot;
      u.shaft.rotation.z = -s;
      let best = 0;
      u.chambers.forEach((m, i) => {
        const ph = chamberPhase(s, i);
        const a0 = s / 3 + (i * PI * 2) / 3;
        const pos = m.geometry.attributes.position;
        for (let k = 0; k <= u.N; k++) {
          const h = flip(housingPoint(a0 + ((k / u.N) * PI * 2) / 3));
          const f = flankPoint(i, k / u.N);
          const w = flip([pose.x + f[0] * Math.cos(pose.rot) - f[1] * Math.sin(pose.rot), pose.y + f[0] * Math.sin(pose.rot) + f[1] * Math.cos(pose.rot)]);
          pos.setXYZ(k * 2, h[0], h[1], -8);
          pos.setXYZ(k * 2 + 1, w[0], w[1], -8);
        }
        pos.needsUpdate = true;
        const step = Math.min(3, Math.floor(ph / (PI * 1.5)));
        m.material.color.set(st.running ? colours[step] : '#46505f');
        m.material.opacity = st.running ? alphas[step] : 0.35;
        const since = wrap(ph + adv, PI * 6);
        const glow = st.sparkOn && since < PI ? Math.min(1, since / 0.3) * (1 - since / PI) * (0.55 + st.throttle * 0.45) : 0;
        if (glow > 0) { m.material.color.lerp(FLAME, glow); m.material.opacity = Math.max(m.material.opacity, glow); }
        if (glow > best) best = glow;
      });
      u.flash.visible = best > 0.01;
      const [fx, fy] = [(u.plugs[0].x + u.plugs[1].x) / 2, (u.plugs[0].y + u.plugs[1].y) / 2];
      u.flash.position.set(fx - 4, fy, -4);
      u.flash.scale.setScalar(110);
      u.flash.material.color.set('#ffd9a0').multiplyScalar(best);
      gl.lamps[r].intensity = best * 700;
      gl.lamps[r].position.set(u.unit.position.x + fx - 8, fy, 20);
    });
  }
  const fitPoints = [];
  for (const x of [-262, 288]) for (const y of [-152, 158]) for (const z of [0, -DEPTH]) fitPoints.push(V3(x, y, z));
  return {
    group, update, view: { yaw: 82, pitch: 9 }, fitPoints,
    labels: units.map((u) => ({ text: `ROTOR ${u.r + 1}`, at: V3(u.unit.position.x, 150, 0) })),
  };
}

// Draws the engine into box on ctx. Returns the labels with their places on the canvas, or null if 3D is not available.
export function draw3D(ctx, eng, box, st, { front = false, turn, fixedQuality } = {}) {
  const model = drawModel(ctx, {
    subject: eng, name: front ? 'front' : 'long', box, st, turn, fixedQuality,
    build: () => (eng === 'rotary' ? buildRotaryModel() : buildPistonModel(eng, front)),
  });
  return model && model.labels.map((l) => ({ ...l, ...project(l.at, box) }));
}
