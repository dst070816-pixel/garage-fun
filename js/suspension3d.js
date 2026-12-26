// The suspension lab in 3D: one corner (or a whole rear axle) with the bodywork cut away, on a shaker rig.
// Every joint sits where suspension-physics.js puts it; nothing here is animated on its own.
// Axes in mm: y = up from the resting shaker plate, +z towards the viewer.
// Corner: x = outwards from the middle of the car, seen from the front. Axle: seen from behind, x = right.
import {
  THREE, V3, gl, extrude, box, rodZ, lathe, poly, circleHole, member, tube, part, painted, springGeometry, draw3D,
} from './kit3d.js?v=1';
import { buildWheel } from './car3d.js?v=3';
import { solveCorner } from './suspension-physics.js?v=3';

const PI = Math.PI;
const RAD = PI / 180;
const std = (o) => new THREE.MeshStandardMaterial(o);
const mix = (a, b, t) => a + (b - a) * t;
const rodX = (r, len, x = 0, y = 0, z = 0, seg = 32) => rodZ(r, len, 0, 0, 0, seg).rotateY(PI / 2).translate(x, y, z);
const UP = V3(0, 1, 0);
const D = V3(0, 0, 0);

function paints(own) {
  const gloss = (color, extra) => own(std({ color, roughness: 0.34, metalness: 0.35, ...extra }));
  return {
    lower: gloss('#e8690c'), upper: gloss('#dba51c'), spring: gloss('#1fb8aa', { roughness: 0.28, metalness: 0.45 }),
    body: own(new THREE.MeshPhysicalMaterial({ color: '#5b6c86', roughness: 0.4, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08, side: THREE.DoubleSide })),
    frame: gloss('#59626e', { roughness: 0.55 }), rubber: own(std({ color: '#141517', roughness: 0.85 })),
    carbon: own(std({ color: '#2b3037', roughness: 0.45, metalness: 0.35, side: THREE.DoubleSide })),
    blue: gloss('#2f5f9e'), rods: ['#e8690c', '#f0871a', '#e9b81f', '#e6d44f', '#7fc043'].map((c) => gloss(c)),
    liner: own(std({ color: '#6a7583', roughness: 0.75, side: THREE.DoubleSide })),
  };
}

// Workshop floor and wall behind the rig.
function stage(own, group, floorY, span) {
  const map = own(painted(512, 512, (q, w, h) => {
    q.fillStyle = '#59616b'; q.fillRect(0, 0, w, h);
    for (let i = 0; i < 3000; i++) { q.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},0.05)`; q.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    q.strokeStyle = 'rgba(12,16,22,0.7)'; q.lineWidth = 4; q.strokeRect(0, 0, w, h);
  }));
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(12, 8);
  part(new THREE.PlaneGeometry(14000, 9000).rotateX(-PI / 2).translate(0, floorY, 1000), own(std({ map, roughness: 0.5, metalness: 0.1 })), group).castShadow = false;
  const wallMap = own(painted(1024, 512, (q, w, h) => {
    const g = q.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#2a323d'); g.addColorStop(0.7, '#48525f'); g.addColorStop(1, '#353d48');
    q.fillStyle = g; q.fillRect(0, 0, w, h);
    q.strokeStyle = 'rgba(8,12,18,0.55)'; q.lineWidth = 3;
    for (let x = 0; x < w; x += 128) { q.beginPath(); q.moveTo(x, 0); q.lineTo(x, h); q.stroke(); }
    q.fillStyle = '#e0a82e'; q.fillRect(0, h * 0.93, w, h * 0.02);
  }));
  const wall = part(new THREE.PlaneGeometry(14000, 5000).translate(0, floorY + 2500, -span), own(std({ map: wallMap, roughness: 0.6 })), group);
  return () => { wall.visible = gl.camera.position.z > -span + 100; };
}

// A strip of bodywork: a smooth line with thickness, running back from z1 to z0, with its cut edge painted red.
function cutPanel(points, thick, z0, z1, material, parent, smooth = true) {
  const p = smooth ? new THREE.CatmullRomCurve3(points.map(([x, y]) => V3(x, y, 0)), false, 'centripetal').getPoints(points.length * 8) : points.map(([x, y]) => V3(x, y, 0));
  const other = p.map((q, i) => {
    const d = p[Math.min(p.length - 1, i + 1)].clone().sub(p[Math.max(0, i - 1)]).normalize();
    return [q.x + d.y * thick, q.y - d.x * thick];
  });
  const shape = poly([...p.map((q) => [q.x, q.y]), ...other.reverse()]);
  part([extrude(shape, z1 - z0, z0)], material, parent);
  part([extrude(shape, 5, z1)], gl.mats.cut, parent);
}

// Hydraulic ram with a steel plate that the tyre stands on.
function shaker(P, group, x, floorY) {
  part([lathe([[0, 0], [170, 0], [170, 34], [120, 60], [120, 60], [105, 70], [105, -floorY - 95], [80, -floorY - 88], [0, -floorY - 88]].map(([r, y]) => [r, y]), 48).translate(x, floorY, 0)], P.blue, group);
  const bolts = [];
  for (let k = 0; k < 8; k++) bolts.push(new THREE.CylinderGeometry(11, 11, 16, 6).translate(x + 145 * Math.cos(k * PI / 4), floorY + 38, 145 * Math.sin(k * PI / 4)));
  part(bolts, gl.mats.polished, group);
  part([tube([V3(x + 100, floorY + 90, 60), V3(x + 230, floorY + 90, 110), V3(x + 260, floorY + 18, -60), V3(x + 180, floorY + 18, -600), V3(x + 260, floorY + 18, -1480)], 15)], P.rubber, group);
  const moving = new THREE.Group();
  group.add(moving);
  part([rodZ(62, 230).rotateX(PI / 2).translate(x, -150, 0)], gl.mats.polished, moving);
  part([box(330, 34, 330, x, -17, 0), rodZ(110, 26).rotateX(PI / 2).translate(x, -46, 0)], gl.mats.machined, moving);
  const edge = [];
  for (const s of [1, -1]) edge.push(box(330, 12, 12, x, -8, s * 166), box(12, 12, 330, x + s * 166, -8, 0));
  part(edge, P.upper, moving);
  return (h) => { moving.position.y = h; };
}

// Spring round a damper. Origin at the bottom eye, pointing at the top one; the spring and rod change length.
function coilover(P, parent, { r = 38, wire = 6.5, turns = 7, rest, body = 0.52, tubeR = 21, seat = 0.3, eye = true, cap = 0 }) {
  const g = new THREE.Group();
  parent.add(g);
  const bodyLen = rest * body;
  const y0 = rest * seat;
  const low = [new THREE.CylinderGeometry(tubeR, tubeR, bodyLen, 36).translate(0, bodyLen / 2, 0)];
  if (eye) low.push(rodZ(21, 46));
  part(low, gl.mats.forged, g);
  part([lathe([[tubeR, y0 - 26], [tubeR + 8, y0 - 24], [tubeR + 8, y0 - 6], [r + wire + 3, y0 - 6], [r + wire + 3, y0 + 1], [tubeR, y0 + 1]], 40)], gl.mats.dark, g);
  part([lathe([[tubeR + 1, bodyLen - 6], [tubeR + 1, bodyLen + 3], [9, bodyLen + 3]], 32)], P.upper, g);
  const rod = part([new THREE.CylinderGeometry(9.5, 9.5, 1, 24).translate(0, 0.5, 0)], gl.mats.polished, g);
  const coil = part(springGeometry(r, wire, turns, rest - 34 - wire * 2 - y0), P.spring, g);
  const head = new THREE.Group();
  g.add(head);
  const hat = [lathe([[0, 8], [r + wire + 5, 4], [r + wire + 5, -8], [r - wire - 3, -14], [10, -14]].reverse(), 40).translate(0, -26, 0)];
  if (eye) hat.push(rodZ(19, 46));
  part(hat, gl.mats.dark, head);
  part([lathe([[10, -84], [19, -80], [15, -70], [22, -60], [17, -50], [23, -38], [10, -38]], 28)], P.upper, head); // rubber bump stop
  if (cap) part([lathe([[0, 24], [cap * 0.45, 22], [cap, 2], [cap, -16], [0, -18]].reverse(), 44)], P.rubber, head);
  return (top, bottom) => {
    D.copy(top).sub(bottom);
    const len = D.length();
    g.position.copy(bottom);
    g.quaternion.setFromUnitVectors(UP, D.divideScalar(len));
    head.position.y = len;
    rod.position.y = bodyLen; rod.scale.y = Math.max(1, len - bodyLen - 10);
    coil.position.y = y0 + wire; coil.scale.y = Math.max(20, len - 34 - wire * 2 - y0);
  };
}

// Rubber bag of air rolling down over a piston, with the damper beside the axle of it.
function airSpring(P, parent, rest) {
  const g = new THREE.Group();
  parent.add(g);
  part([rodZ(21, 46), new THREE.CylinderGeometry(17, 17, 60, 28).translate(0, 30, 0), lathe([[0, 40], [40, 40], [46, 60], [38, rest * 0.42], [0, rest * 0.42]], 44)], gl.mats.machined, g);
  const pts = [];
  for (let i = 0; i <= 40; i++) { // folded lip at the bottom, fat middle, clamped neck at the top
    const t = i / 40;
    const r = t < 0.16 ? mix(39, 57, Math.sin((t / 0.16) * PI / 2)) : t > 0.86 ? mix(57, 44, 1 - Math.cos(((t - 0.86) / 0.14) * PI / 2)) : 57 + 2.5 * Math.sin(((t - 0.16) / 0.7) * PI);
    pts.push([r, t]);
  }
  const bag = part(lathe(pts, 56), own2(P), g);
  const clampLow = part([lathe([[38, -7], [47, -7], [47, 7], [38, 7]], 44)], gl.mats.polished, g);
  const head = new THREE.Group();
  g.add(head);
  part([rodZ(19, 46), lathe([[0, 0], [56, -6], [58, -20], [52, -34], [0, -34]].reverse(), 44)], gl.mats.dark, head);
  part([lathe([[44, -46], [50, -46], [50, -34], [44, -34]], 44)], gl.mats.polished, head);
  const y0 = rest * 0.3;
  clampLow.position.y = rest * 0.42 - 8;
  return (top, bottom, bar) => {
    D.copy(top).sub(bottom);
    const len = D.length();
    g.position.copy(bottom);
    g.quaternion.setFromUnitVectors(UP, D.divideScalar(len));
    head.position.y = len;
    const fat = 1 + Math.max(-0.05, Math.min(0.1, (bar - 5) * 0.015));
    bag.position.y = y0; bag.scale.set(fat, Math.max(20, len - 36 - y0), fat);
  };
}
const own2 = (P) => P.bag;

// A stiff rod between two moving joints, with a rubber bush in each end.
function link(P, parent, material, { r = 11, len, bush = 18, blade = 1, endBush = bush }) {
  const g = new THREE.Group();
  parent.add(g);
  part([new THREE.CylinderGeometry(r, r, len, 20).scale(blade, 1, 1).translate(0, len / 2, 0), rodZ(bush, 40), rodZ(endBush, 34).translate(0, len, 0)], material, g);
  part([rodZ(bush * 0.68, 44), rodZ(endBush * 0.68, 38).translate(0, len, 0)], P.rubber, g);
  part([rodZ(bush * 0.36, 52), rodZ(endBush * 0.36, 46).translate(0, len, 0)], gl.mats.polished, g);
  return (a, b) => {
    g.position.copy(a);
    g.quaternion.setFromUnitVectors(UP, D.copy(b).sub(a).normalize());
  };
}

// A-shaped arm: two legs from a pair of bushes on the car to one ball joint at the wheel. Lies along +x.
function wishboneArm(P, parent, material, { len, spread, thick, race = false, coilAt = 0 }) {
  const g = new THREE.Group();
  parent.add(g);
  const legs = new THREE.Group();
  g.add(legs);
  const parts = [];
  for (const s of [1, -1]) {
    if (race) parts.push(member(V3(0, 0, s * spread), V3(len - 10, 0, s * 8), thick * 0.5, thick * 0.45, 2.4));
    else {
      const w = thick * 1.15; // pressed from thick plate: wide and flat, with a raised rib along the middle
      parts.push(extrude(poly([[-4, -s * (spread - w)], [-4, -s * (spread + w)], [len * 0.82, -s * (w * 1.15 + 8)], [len, -s * w * 0.95], [len, 0], [len * 0.8, 0]].slice()[s > 0 ? 'reverse' : 'slice']()), thick, -thick / 2, 3).rotateX(-PI / 2));
      parts.push(member(V3(10, thick * 0.5, s * spread), V3(len * 0.86, thick * 0.5, s * 14), thick * 0.32, thick * 0.32));
    }
  }
  if (coilAt) parts.push(box(54, thick, 90, len * coilAt, 0, 0), box(40, 34, 10, len * coilAt, 12, 31), box(40, 34, 10, len * coilAt, 12, -31));
  part(parts, material, legs);
  if (coilAt) part([rodZ(8, 82, len * coilAt, 0, 0)], gl.mats.polished, legs);
  const bushR = race ? 15 : 25;
  for (const s of [1, -1]) {
    part([lathe([[bushR, -24], [bushR, 24], [bushR * 0.72, 24], [bushR * 0.72, -24], [bushR, -24]].reverse(), 32).rotateX(PI / 2).translate(0, 0, s * spread)], material, g);
    part([rodZ(bushR * 0.72, 46, 0, 0, s * spread)], P.rubber, g);
    part([rodZ(bushR * 0.36, 66, 0, 0, s * spread)], gl.mats.polished, g);
  }
  const ball = new THREE.Group();
  g.add(ball);
  part([new THREE.CylinderGeometry(race ? 17 : 26, race ? 17 : 28, race ? 26 : 34, 32)], race ? gl.mats.machined : material, ball);
  part([new THREE.SphereGeometry(race ? 14 : 20, 24, 16).translate(0, race ? 14 : 20, 0)], gl.mats.polished, ball);
  ball.position.x = len;
  return (a, b) => {
    D.copy(b).sub(a);
    const l = D.length();
    g.position.copy(a);
    g.rotation.z = Math.atan2(D.y, D.x);
    legs.scale.x = l / len;
    ball.position.x = l;
  };
}

function wheelFor(L, own, { race, rear }) {
  const owned = [];
  const r = L.tyre[0];
  const w = buildWheel({ r, w: L.tyre[1], rim: race ? 236 : r * 0.69, spokes: race ? 9 : 5, style: race ? 'slick' : 'road', colour: race ? '#3a3f47' : '#b4bac2', stripe: race ? '#ffd23f' : undefined, disc: race ? 164 : r * 0.51, caliper: rear ? '#3c434c' : undefined, owned });
  owned.forEach(own);
  return w;
}

/* ------------------------------------------------ one corner ------------------------------------------------ */
function buildCorner(type, L) {
  const owned = [];
  const own = (m) => { owned.push(m); return m; };
  const P = paints(own);
  P.bag = own(std({ color: '#1d1f22', roughness: 0.62, metalness: 0.05 }));
  const race = type === 'pushrod';
  const group = new THREE.Group();
  const FLOOR = -240;
  const wallCheck = stage(own, group, FLOOR, 1500);
  const setPlate = shaker(P, group, 780, FLOOR);
  const chassis = new THREE.Group(); // everything bolted to the car body; its origin is the resting wheel centre
  group.add(chassis);
  const rest = solveCorner(type, 0, L.arm || 0.68);
  const at = ([x, y, z = 0]) => V3(x, y, z);

  /* ---- wheel, brake and the carrier that joins them to the arms: one solid lump that leans together ---- */
  const carrier = new THREE.Group();
  chassis.add(carrier);
  const wheel = wheelFor(L, own, { race });
  const turnOut = new THREE.Group();
  turnOut.rotation.z = -L.camber0 * RAD;
  wheel.group.rotation.y = PI / 2;
  wheel.still.rotation.z = race ? 0.5 : 0; // caliper on the far side, where you can see it through the rim
  turnOut.add(wheel.group);
  carrier.add(turnOut);
  const rel = (p) => at(p).sub(at(rest.centre));
  const hubIn = -L.tyre[1] * 0.5 - (race ? 6 : 14);
  const joints = type === 'multilink' ? rest.links.map((l) => rel(l[1])) : [rel(rest.lowerOut), rel(rest.upperOut || rest.coil[1])];
  const lump = [rodX(race ? 62 : 58, 96, hubIn + 44, 0, 0, 44)];
  for (const j of joints) {
    lump.push(member(V3(hubIn + 26, 0, 0).lerp(j, 0.12), j.clone().add(V3(4, j.y > 0 ? -16 : 16, 0)), race ? 22 : 30, race ? 15 : 19, 1, 20));
    lump.push(new THREE.CylinderGeometry(race ? 17 : 23, race ? 17 : 23, 22, 28).translate(j.x, j.y + (j.y > 0 ? -22 : 22), j.z));
  }
  if (!race) { // caliper bracket and the steering arm
    lump.push(member(V3(hubIn + 26, 0, -20), V3(hubIn + 70, 0, -120), 20, 15));
    lump.push(member(V3(hubIn + 20, -20, -10), V3(hubIn - 6, -62, -128), 15, 11));
  }
  part(lump, gl.mats.cast, carrier);
  part([rodX(40, 14, hubIn - 6, 0, 0, 40)], gl.mats.dark, carrier);
  const bolts = [];
  for (let k = 0; k < 6; k++) bolts.push(new THREE.CylinderGeometry(6, 6, 10, 6).rotateZ(PI / 2).translate(hubIn - 6, 48 * Math.cos(k * PI / 3), 48 * Math.sin(k * PI / 3)));
  bolts.push(new THREE.CylinderGeometry(16, 16, 20, 6).rotateZ(PI / 2).translate(hubIn - 16, 0, 0));
  part(bolts, gl.mats.polished, carrier);

  /* ---- bodywork, cut open just behind the suspension ---- */
  const CUT = race ? -190 : -210;
  const BACK = CUT - 620;
  const steel = [];
  const holders = [];
  if (race) {
    const skin = [[-420, 452], [60, 445], [190, 400], [245, 318], [262, 150], [240, -30], [190, -118], [90, -150], [-420, -150]];
    cutPanel(skin, 20, BACK, CUT, P.body, chassis);
    part([extrude(poly(skin.map(([x, y]) => [Math.min(x, 240) - 14, y])), 8, BACK)], P.carbon, chassis);
    // carbon bulkhead that carries the pivots, rocker and spring, with a window in it
    const wall = poly([[-420, 425], [60, 420], [180, 375], [222, 310], [238, 150], [218, -20], [172, -100], [90, -128], [-420, -128]]);
    part([extrude(wall, 16, CUT + 6, 2)], P.carbon, chassis);
    for (const z of [160, -160]) steel.push(box(46, 40, 60, 150, 5, z), box(46, 36, 60, rest.upperIn[0] - 20, rest.upperIn[1], z));
    steel.push(box(34, 520, 34, 122, 120, 160), box(34, 34, 330, 122, -30, 0), box(34, 34, 330, 122, 372, 0));
    holders.push(rodZ(17, -CUT + 40, L.rocker[0], L.rocker[1], CUT / 2 + 10), rodZ(12, -CUT + 30, L.coilFixed[0], L.coilFixed[1], CUT / 2 + 10));
  } else {
    // wing and bonnet, then the dark wheel-arch liner
    cutPanel([[-460, 540], [-100, 566], [330, 572], [560, 588], [760, 580], [880, 545], [945, 470], [966, 360], [962, 330]], 12, BACK, CUT, P.body, chassis);
    cutPanel([[934, 335], [922, 410], [874, 474], [760, 486], [610, 474], [500, 420], [466, 330], [452, 60], [430, -120]], 6, BACK, CUT, P.liner, chassis);
    part([extrude(poly([[-460, 520], [330, 552], [560, 568], [760, 562], [870, 530], [930, 460], [948, 350], [934, 335], [922, 410], [874, 474], [760, 486], [610, 474], [500, 420], [466, 330], [452, 60], [430, -150], [-460, -150]]), 10, BACK)], P.liner, chassis);
    // chassis rail and inner wing
    cutPanel([[240, 250], [240, 130], [350, 130], [350, 250], [240, 250]], 9, BACK, CUT + 20, P.frame, chassis, false);
    cutPanel([[352, 250], [380, 330], [420, 470], [452, 500]], 7, BACK, CUT, P.frame, chassis);
    // subframe that carries the inner bushes
    const lx = type === 'multilink' ? 280 : L.lowerIn[0];
    const ly = type === 'multilink' ? -95 : L.lowerIn[1];
    steel.push(box(56, 64, 460, lx - 62, ly, -20));
    steel.push(box(250, 58, 64, lx - 185, ly, -150), box(250, 58, 64, lx - 185, ly, 90), box(64, 58, 360, lx - 290, ly, -60), box(64, 250, 60, 296, 10, CUT - 10), box(64, 58, 60, 296, ly, CUT + 10));
    if (type !== 'multilink') for (const z of [118, 182, -118, -182]) steel.push(extrude(poly([[lx - 40, ly - 30], [lx + 4, ly - 27], [lx + 26, ly], [lx + 4, ly + 27], [lx - 40, ly + 30]]), 7, z - 3));
    if (type === 'multilink') for (const [a] of rest.links) { // one bracket for each rod
      steel.push(member(V3(lx - 62, ly, a[2]), V3(a[0] - 16, a[1], a[2]), 15, 15));
      steel.push(box(30, 40, 8, a[0] - 4, a[1], a[2] + 27), box(30, 40, 8, a[0] - 4, a[1], a[2] - 27));
    }
    // the turret the spring pushes up into
    const [tx, ty] = rest.coil[0];
    const leg = type === 'macpherson';
    const tz = leg ? 0 : 0;
    const cap = leg ? 100 : 74;
    const plate = new THREE.Shape();
    plate.absarc(0, 0, cap, 0, PI * 2);
    if (leg) plate.holes.push(circleHole(0, 0, 46));
    steel.push(extrude(plate, 12, 0, 2).rotateX(-PI / 2).translate(tx, ty + (leg ? -2 : 24), tz));
    steel.push(box(cap * 1.5, 12, -CUT + 10, tx, ty + (leg ? 4 : 30), CUT / 2));
    if (!leg) for (const s of [1, -1]) steel.push(box(44, 46, 9, tx, ty + 8, tz + s * 32));
    for (const s of [1, -1]) steel.push(extrude(poly([[0, 0], [-CUT, 0], [-CUT, -120]]), 8, 0).rotateY(PI / 2).translate(tx + s * cap * 0.7, ty + (leg ? 0 : 26), 0));
    if (leg) for (let k = 0; k < 3; k++) holders.push(new THREE.CylinderGeometry(9, 9, 20, 6).translate(tx + 74 * Math.cos(k * 2.094 + 0.5), ty + 18, 74 * Math.sin(k * 2.094 + 0.5)));
  }
  part(steel, race ? gl.mats.machined : P.frame, chassis);
  if (holders.length) part(holders, gl.mats.polished, chassis);
  // two guide posts let the body ride up and down on the rig
  part([-300, -120].map((x) => new THREE.CylinderGeometry(30, 30, 1500, 32).translate(x, FLOOR + 750, BACK - 60)), gl.mats.polished, group);
  part([-300, -120].flatMap((x) => [rodZ(52, 110).rotateX(PI / 2).translate(x, 60, BACK - 60), rodZ(52, 110).rotateX(PI / 2).translate(x, 420, BACK - 60)]), P.blue, chassis);

  /* ---- arms, rods and spring ---- */
  const moves = [];
  const len = (a, b) => at(a).distanceTo(at(b));
  if (rest.lowerIn) {
    const lower = wishboneArm(P, chassis, race ? P.carbon : P.lower, {
      len: len(rest.lowerIn, rest.lowerOut), spread: race ? 150 : 150, thick: race ? 17 : 26, race,
      coilAt: type === 'wishbone' || type === 'air' ? L.coilOnArm : 0,
    });
    moves.push((g) => lower(at(g.lowerIn), at(g.lowerOut)));
  }
  if (rest.upperIn) {
    const upper = wishboneArm(P, chassis, race ? P.carbon : P.upper, { len: len(rest.upperIn, rest.upperOut), spread: race ? 150 : 152, thick: race ? 15 : 19, race });
    const seat = new THREE.Group(); // bracket that slides along with the bushes when the arm length is changed
    chassis.add(seat);
    if (!race) {
      const s = [];
      for (const z of [152, -152]) s.push(box(16, 90, 74, -34, -6, z), box(44, 54, 7, -12, 0, z + 34), box(44, 54, 7, -12, 0, z - 34));
      s.push(box(16, 26, 330, -40, -40, 0), box(120, 22, 60, -96, -40, -152));
      part(s, P.frame, seat);
    }
    moves.push((g) => { upper(at(g.upperIn), at(g.upperOut)); seat.position.copy(at(g.upperIn)); });
  }
  if (type === 'multilink') rest.links.forEach(([a, b], i) => {
    const set = link(P, chassis, P.rods[i], { r: i ? 11 : 17, len: len(a, b), bush: i ? 18 : 25, blade: i ? 1 : 1.5, endBush: i ? 16 : 21 });
    moves.push((g) => set(at(g.links[i][0]), at(g.links[i][1])));
  });
  if (race) {
    const rod = link(P, chassis, gl.mats.machined, { r: 9, len: len(rest.rodOut, rest.rodIn), bush: 14 });
    moves.push((g) => rod(at(g.rodOut), at(g.rodIn)));
    const rocker = new THREE.Group();
    rocker.position.copy(at(L.rocker));
    chassis.add(rocker);
    const [a, b] = [L.rockerRod, L.rockerCoil];
    const body = new THREE.Shape();
    const ring = [[0, 0, 30], [a[0], a[1], 20], [b[0], b[1], 21]];
    const pts = ring.flatMap(([x, y, r]) => [...Array(24)].map((_, k) => [x + r * Math.cos(k * PI / 12), y + r * Math.sin(k * PI / 12)]));
    const outline = convex(pts);
    outline.forEach(([x, y], i) => (i ? body.lineTo(x, y) : body.moveTo(x, y)));
    body.closePath();
    body.holes.push(circleHole(mix(0, (a[0] + b[0]) / 2, 0.75), mix(0, (a[1] + b[1]) / 2, 0.9), 13));
    part([extrude(body, 9, 21, 2), extrude(body, 9, -30, 2)], P.lower, rocker);
    part([rodZ(20, 84), rodZ(9, 76, a[0], a[1]), rodZ(9, 76, b[0], b[1])], gl.mats.polished, rocker);
    moves.push((g) => { rocker.rotation.z = g.spin; });
  }
  const restCoil = len(...rest.coil);
  const zTop = 0;
  const zLow = type === 'multilink' ? mix(L.links[0][0][2], L.links[0][1][2], L.coilOnArm) : 0;
  const spring = type === 'air' ? airSpring(P, chassis, restCoil) : coilover(P, chassis, {
    wishbone: { r: 40, rest: restCoil }, multilink: { r: 36, wire: 6.5, rest: restCoil, eye: true },
    macpherson: { r: 66, wire: 6.5, turns: 6, rest: restCoil, body: 0.56, tubeR: 25, seat: 0.34, eye: false, cap: 62 },
    pushrod: { r: 25, wire: 5.5, turns: 6, rest: restCoil, tubeR: 13, seat: 0.22, body: 0.5 },
  }[type]);
  moves.push((g, st) => spring(V3(g.coil[0][0], g.coil[0][1], zTop), V3(g.coil[1][0], g.coil[1][1] + (type === 'multilink' ? 12 : 0), zLow), st.bar));

  /* ---- air tank, pump and hose ---- */
  let setAir = () => {};
  if (type === 'air') {
    part([lathe([[0, -190], [50, -184], [74, -160], [78, -130], [78, 130], [74, 160], [50, 184], [0, 190]], 44).rotateZ(PI / 2).translate(-150, 190, -80)], P.blue, chassis);
    part([box(10, 172, 190, -230, 180, -100), box(10, 172, 190, -70, 180, -100), box(260, 90, 120, -150, 10, -60)], P.frame, chassis);
    part([rodX(42, 150, -120, 84, -60), rodX(34, 40, -215, 84, -60)], gl.mats.cast, chassis);
    const fins = [];
    for (let k = 0; k < 7; k++) fins.push(rodX(50, 4, -175 + k * 18, 84, -60));
    part(fins, gl.mats.forged, chassis);
    const hoseMat = own(std({ color: '#2b2f35', roughness: 0.5, emissive: '#000000' }));
    part([tube([V3(45, 190, -80), V3(130, 210, -40), V3(250, 330, 30), V3(380, 470, 40), V3(445, 470, 10), V3(L.coilTop[0], L.coilTop[1] + 40, 0)], 9, 80)], hoseMat, chassis);
    const lampMat = own(std({ color: '#222', emissive: '#000000' }));
    part([new THREE.SphereGeometry(13, 20, 14).translate(-60, 58, 8)], lampMat, chassis);
    setAir = (flow, time) => {
      const c = flow > 0 ? '#2f9bff' : flow < 0 ? '#ff8a2a' : '#000000';
      hoseMat.emissive.set(c); hoseMat.emissiveIntensity = flow ? 0.5 + 0.3 * Math.sin(time * 9) : 0;
      lampMat.emissive.set(flow ? c : '#0c5f2a'); lampMat.emissiveIntensity = 1.6;
    };
  }

  const fitPoints = [];
  for (const x of [-190, 990]) for (const y of [-205, 925]) for (const z of [-250, 300]) fitPoints.push(V3(x, y, z));
  return {
    group, view: { yaw: race ? 108 : 112, pitch: 9 }, fitPoints, labels: [],
    dispose() { for (const m of owned) m.dispose(); },
    update(st) {
      const { rig } = st;
      const w = rig.wheels[0];
      const g = solveCorner(type, Math.max(-L.droop - 20, Math.min(L.bump + 12, w.travel)), rig.settings.armRatio);
      wallCheck();
      chassis.position.y = L.tyre[0] - rig.weight() / L.kt + rig.body.y;
      carrier.position.set(g.centre[0], g.centre[1], 0);
      carrier.rotation.z = g.lean;
      wheel.spin.rotation.z = rig.s / L.tyre[0];
      for (const m of moves) m(g, st);
      setPlate(w.road);
      setAir(rig.flow, st.time);
    },
  };
}
function convex(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => {
    const out = [];
    for (const q of list) {
      while (out.length > 1 && (out[out.length - 1][0] - out[out.length - 2][0]) * (q[1] - out[out.length - 2][1]) - (out[out.length - 1][1] - out[out.length - 2][1]) * (q[0] - out[out.length - 2][0]) <= 0) out.pop();
      out.push(q);
    }
    out.pop();
    return out;
  };
  return [...half(p), ...half(p.reverse())];
}

/* ------------------------------------------------ a whole rear axle, seen from behind ------------------------------------------------ */
function buildAxle(type, L) {
  const owned = [];
  const own = (m) => { owned.push(m); return m; };
  const P = paints(own);
  const solid = type === 'solid_axle';
  const half = L.track / 2;
  const group = new THREE.Group();
  const FLOOR = -240;
  const wallCheck = stage(own, group, FLOOR, 1700);
  const plates = [-1, 1].map((s) => shaker(P, group, s * half, FLOOR));
  const chassis = new THREE.Group();
  group.add(chassis);
  const wheels = [-1, 1].map((s) => {
    const lean = new THREE.Group();
    group.add(lean);
    const w = wheelFor(L, own, { rear: true });
    w.group.rotation.y = (s * PI) / 2;
    w.still.rotation.z = s > 0 ? PI : 0;
    lean.add(w.group);
    part([rodX(56, 70, -s * (L.tyre[1] / 2 - 10), 0, 0, 40)], gl.mats.cast, lean);
    return { lean, spin: w.spin, s };
  });

  /* ---- bodywork, cut open just in front of the axle (so behind it in this view) ---- */
  const CUT = -250;
  const BACK = CUT - 620;
  const wells = [[-1, 1], [1, 1]];
  cutPanel([[-985, 360], [-975, 480], [-925, 590], [-800, 660], [-400, 690], [0, 696], [400, 690], [800, 660], [925, 590], [975, 480], [985, 360]], 13, BACK, CUT, P.body, chassis);
  for (const [s] of wells) {
    const well = [[948, 360], [938, 450], [892, 512], [780, 526], [660, 512], [600, 452], [585, 300]].map(([x, y]) => [s * x, y]);
    cutPanel(s > 0 ? well : well.reverse(), 6, BACK, CUT, P.liner, chassis);
  }
  cutPanel([[-585, 300], [-500, 292], [0, 330], [500, 292], [585, 300]], 8, BACK, CUT, P.frame, chassis); // boot floor
  part([extrude(poly([[-972, 370], [-960, 480], [-915, 580], [-795, 646], [0, 682], [795, 646], [915, 580], [960, 480], [972, 370], [948, 360], [938, 450], [892, 512], [780, 526], [660, 512], [600, 452], [585, 300], [0, 326], [-585, 300], [-600, 452], [-660, 512], [-780, 526], [-892, 512], [-938, 450], [-948, 360]]), 8, BACK)], P.liner, chassis);
  // chassis legs above the springs, and a cross-member
  const steel = [];
  for (const s of [-1, 1]) {
    steel.push(box(78, 76, 980, s * L.seat, 392, -390), box(120, 12, 130, s * L.seat, 352, 0));
    steel.push(lathe([[0, 0], [50, 0], [50, -14], [0, -14]].reverse(), 40).translate(s * L.seat, 350, 0));
  }
  steel.push(box(L.seat * 2, 56, 60, 0, 392, 70), box(L.seat * 2, 56, 60, 0, 392, -330));

  const HUB = L.tyre[0];
  const world = (rig) => HUB - rig.weight() / L.kt;
  const onBody = (rig, x, y, z = 0) => V3(x - y * rig.body.roll, world(rig) + y + rig.body.y + x * rig.body.roll, z);
  const onAxle = (rig, x, y = 0, z = 0) => V3(x + rig.sideShift(), world(rig) + y + rig.axleAt(x, 'y'), z);
  const moves = [];
  const springs = [-1, 1].map((s) => ({ s, set: coilover(P, group, { r: 46, wire: 7.5, turns: 6, rest: 330 - (solid ? 25 : 5), tubeR: 20, seat: 0.2, body: 0.5, eye: false }) }));
  moves.push((rig) => { for (const c of springs) c.set(onBody(rig, c.s * L.seat, 336), onAxle(rig, c.s * L.seat, solid ? 25 : 5)); });

  if (solid) {
    const axle = new THREE.Group();
    group.add(axle);
    const casing = [rodX(39, half - 200, (half + 60) / 2, 0, 0, 40), rodX(39, half - 200, -(half + 60) / 2, 0, 0, 40)];
    for (const s of [-1, 1]) {
      casing.push(rodX(58, 24, s * (half - L.tyre[1] / 2 - 30), 0, 0, 40));
      casing.push(member(V3(s * 175, 0, 0), V3(s * 90, 0, 0), 42, 92, 1, 36));
      casing.push(new THREE.CylinderGeometry(58, 50, 12, 40).translate(s * L.seat, 32, 0), box(90, 34, 80, s * L.seat, 14, 0)); // spring seats
      casing.push(box(16, 96, 64, s * 390, -14, -20));
    }
    casing.push(new THREE.SphereGeometry(128, 40, 28).scale(0.96, 1, 0.82), member(V3(0, -6, -60), V3(0, -6, -230), 96, 44, 1, 36));
    part(casing, gl.mats.cast, axle);
    part([lathe([[0, 40], [70, 34], [112, 14], [120, 0], [120, -10], [0, -10]].reverse(), 48).rotateX(PI / 2).translate(0, 0, 78)], gl.mats.forged, axle); // cover
    const bolts = [];
    for (let k = 0; k < 10; k++) bolts.push(new THREE.CylinderGeometry(7.5, 7.5, 14, 6).rotateX(PI / 2).translate(107 * Math.cos(k * PI / 5), 107 * Math.sin(k * PI / 5), 98));
    bolts.push(new THREE.CylinderGeometry(12, 12, 10, 6).rotateX(PI / 2).translate(0, -40, 116));
    part(bolts, gl.mats.polished, axle);
    part([member(V3(L.panhard / 2, 0, 20), V3(L.panhard / 2, 75, 104), 17, 17)], gl.mats.cast, axle);
    moves.push((rig) => {
      const [l, r] = rig.wheels;
      axle.position.copy(onAxle(rig, 0));
      axle.position.y = world(rig) + (l.y + r.y) / 2;
      axle.rotation.z = Math.atan2(r.y - l.y, L.track);
    });
    // spinning driveshaft with its joint
    const shaft = new THREE.Group();
    group.add(shaft);
    part([rodZ(34, 900, 0, 0, -720, 28)], gl.mats.forged, shaft);
    part([box(30, 92, 40, 0, 0, -262), box(92, 30, 40, 0, 0, -238), rodZ(46, 16, 0, 0, -226)], gl.mats.machined, shaft);
    moves.push((rig) => { shaft.position.copy(onAxle(rig, 0, -6)); shaft.rotation.z = (rig.s / HUB) * 3.7; });
    // trailing links that stop the axle moving forwards, and the Panhard rod that stops it moving sideways
    for (const s of [-1, 1]) {
      const set = link(P, group, P.lower, { r: 17, len: 560, bush: 26 });
      steel.push(box(70, 150, 60, s * 390, 300, -575), box(12, 300, 70, s * 365, 160, -575), box(12, 300, 70, s * 415, 160, -575));
      moves.push((rig) => { const a = onAxle(rig, s * 390, -36, -20); const b = onBody(rig, s * 390, 20, -575); set(a, b); });
    }
    steel.push(member(V3(-L.panhard / 2, 385, 96), V3(-L.panhard / 2, 95, 96), 24, 18));
    const rod = link(P, group, P.upper, { r: 13, len: L.panhard, bush: 22 });
    moves.push((rig) => {
      const a = onBody(rig, -L.panhard / 2, 75, 104);
      const [l, r] = rig.wheels;
      const tilt = Math.atan2(r.y - l.y, L.track);
      rod(a, V3(axle.position.x + (L.panhard / 2) * Math.cos(tilt) - 75 * Math.sin(tilt), axle.position.y + (L.panhard / 2) * Math.sin(tilt) + 75 * Math.cos(tilt), 104));
    });
  } else {
    // Two arms hang from bushes ahead of the wheels; an open steel channel joins them part-way back.
    const REACH = 470; // bush to wheel centre
    const PIVOT = -35;
    const BEAM = -REACH * (1 - L.tilt);
    const X = 470;
    const arms = [-1, 1].map((s) => {
      const g = new THREE.Group();
      group.add(g);
      part([
        member(V3(0, 0, 0), V3(s * 20, 10, REACH * 0.55), 34, 36, 1, 24), member(V3(s * 20, 10, REACH * 0.52), V3(s * (half - X - L.tyre[1] / 2 - 4), 35, REACH), 36, 40, 1, 24),
        rodX(46, 74), box(120, 14, 110, s * (L.seat - X), 34, REACH - 6), member(V3(s * (L.seat - X), 0, REACH - 40), V3(s * (L.seat - X), 32, REACH), 30, 44, 1, 24),
      ], P.lower, g);
      part([rodX(34, 80)], P.rubber, g);
      part([rodX(14, 104)], gl.mats.polished, g);
      return { g, s };
    });
    for (const s of [-1, 1]) for (const d of [-46, 46]) steel.push(extrude(poly([[-40, 0], [40, 0], [30, 390], [-30, 390]]), 8, 0).rotateY(PI / 2).translate(s * X + d, PIVOT - 20, -REACH));
    // the beam: a V-shaped channel, bent afresh each frame between the two arm angles
    const N = 28;
    const prof = [[-46, 34], [-6, -40], [6, -40], [46, 34], [38, 38], [0, -26], [-38, 38], [-46, 34]]; // z, y
    const beamG = new THREE.BufferGeometry();
    const pos = new Float32Array((N + 1) * prof.length * 3);
    const uv = new Float32Array((N + 1) * prof.length * 2);
    const index = [];
    for (let i = 0; i <= N; i++) for (let j = 0; j < prof.length; j++) {
      const a = i * prof.length + j;
      uv.set([i / N, j / prof.length], a * 2);
      if (i < N && j < prof.length - 1) index.push(a, a + prof.length, a + 1, a + 1, a + prof.length, a + prof.length + 1);
    }
    beamG.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    beamG.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    beamG.setIndex(index);
    const lines = own(painted(512, 32, (q, w, h) => { q.fillStyle = '#aab3be'; q.fillRect(0, 0, w, h); q.fillStyle = '#f4d23a'; for (let x = 20; x < w; x += 43) q.fillRect(x, 0, 6, h); }));
    const beamMat = own(std({ map: lines, roughness: 0.4, metalness: 0.4, side: THREE.DoubleSide, flatShading: true, emissive: '#ff5a00', emissiveIntensity: 0 }));
    const beam = part(beamG, beamMat, group);
    beam.frustumCulled = false;
    moves.push((rig) => {
      const [l, r] = rig.wheels;
      const ends = arms.map(({ g, s }, i) => {
        const pivot = onBody(rig, s * X, PIVOT, -REACH);
        const rise = Math.asin(Math.max(-0.4, Math.min(0.4, rig.wheels[i].travel / REACH)));
        g.position.copy(pivot);
        g.rotation.x = -rise;
        return { at: pivot.add(V3(0, Math.sin(rise) * REACH * L.tilt, REACH * L.tilt * Math.cos(rise))), rise };
      });
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const a = -mix(ends[0].rise, ends[1].rise, t);
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const x = mix(ends[0].at.x, ends[1].at.x, t);
        const y = mix(ends[0].at.y, ends[1].at.y, t);
        const z = mix(ends[0].at.z, ends[1].at.z, t);
        prof.forEach(([pz, py], j) => pos.set([x, y + py * c - pz * s, z + py * s + pz * c], (i * prof.length + j) * 3));
      }
      beamG.attributes.position.needsUpdate = true;
      beamG.computeVertexNormals();
      beamMat.emissiveIntensity = Math.min(1, Math.max(0, Math.abs(l.y - r.y) / 90 - 0.3)) * 0.4;
    });
  }
  part(steel, P.frame, chassis);

  const fitPoints = [];
  for (const x of [-1010, 1010]) for (const y of [-205, 1010]) for (const z of [-200, 300]) fitPoints.push(V3(x, y, z));
  return {
    group, view: { yaw: 78, pitch: 8 }, fitPoints, labels: [],
    dispose() { for (const m of owned) m.dispose(); },
    update({ rig }) {
      wallCheck();
      chassis.position.set(0, world(rig) + rig.body.y, 0);
      chassis.rotation.z = rig.body.roll;
      const tilt = rig.tilt();
      wheels.forEach((w, i) => {
        w.lean.position.copy(onAxle(rig, w.s * half));
        w.lean.rotation.z = -(tilt + w.s * L.camber0 * RAD);
        w.spin.rotation.z = (-w.s * rig.s) / HUB;
        plates[i](rig.wheels[i].road);
      });
      for (const m of moves) m(rig);
    },
  };
}

// st: { type, rig, bar, time }
export function draw(ctx, area, fit, st, turn, fixedQuality) {
  const { type, rig } = st;
  return draw3D(ctx, { subject: `susp-${type}`, build: () => (rig.dual ? buildAxle : buildCorner)(type, rig.L), box: area, fit, st, turn, fixedQuality });
}
