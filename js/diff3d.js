// The differential in 3D, seen from behind the car: ring gear, case, the four gears inside it, both half shafts and both wheels.
// Left wheel at -x, right at +x, up = +y, forwards = -z. Sizes in mm: gears about life size, wheels 0.4 times life size and pulled in close.
// The gears are real bevel gears: every tooth points at the middle, tooth counts set the speeds, and they stay in mesh however they turn.
import { THREE, V3, box, lathe, part, painted, draw3D, project, gl } from './kit3d.js?v=1';

const PI = Math.PI;
const SIDE = 16; // teeth on the gear of each half shaft...
const SMALL = 10; // ...and on the two small gears between them
const RING = 41; // teeth on the ring gear...
const DRIVE = 10; // ...and on the gear of the drive shaft
const WHEEL = { x: 285, r: 124, w: 84 };
export const COLOURS = { left: '#4aa3ff', right: '#ff8a1f', small: '#ffd23f' };
const GROUND = { dry: '#4a4d54', wet: '#2a3a4c', snow: '#e8eef4', ice: '#93c8e6' };
const PAD = 330; // mm of road under each wheel

/** Bevel gear round +y with its point at the origin. cone = half angle, far and near = ends of the teeth from the origin, hub = [radius, height] behind. */
function bevel(teeth, cone, far, near, hub) {
  const m = (2 * Math.sin(cone)) / teeth; // tooth size, as an angle seen from the origin
  const rim = [];
  for (let k = 0; k < teeth; k++) for (const [o, d] of [[-0.3, -1.1], [-0.13, 0.9], [0.13, 0.9], [0.3, -1.1]]) rim.push([((k + o) / teeth) * PI * 2, cone + d * m]);
  const at = ([a, c], from) => [from * Math.sin(c) * Math.cos(a), from * Math.cos(c), from * Math.sin(c) * Math.sin(a)];
  const back = ([a]) => [hub[0] * Math.cos(a), hub[1], hub[0] * Math.sin(a)];
  const inner = ([a]) => [near * 0.5 * Math.sin(cone) * Math.cos(a), near * Math.cos(cone), near * 0.5 * Math.sin(cone) * Math.sin(a)];
  const pos = [];
  const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  rim.forEach((p, i) => {
    const q = rim[(i + 1) % rim.length];
    quad(at(p, near), at(q, near), at(q, far), at(p, far));
    quad(at(p, far), at(q, far), back(q), back(p));
    quad(inner(p), inner(q), at(q, near), at(p, near));
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}
const barX = (r, from, to, seg = 28) => new THREE.CylinderGeometry(r, r, Math.abs(to - from), seg).rotateZ(PI / 2).translate((from + to) / 2, 0, 0);

function build() {
  const owned = [];
  const own = (m) => { owned.push(m); return m; };
  const metal = (color, rough = 0.36, metalness = 0.7) => own(new THREE.MeshStandardMaterial({ color, metalness, roughness: rough, side: THREE.DoubleSide }));
  const group = new THREE.Group();
  const tilt = new THREE.Group(); // the hill
  group.add(tilt);
  const under = (parent) => { const g = new THREE.Group(); parent.add(g); return g; };

  const steel = metal('#aab2bc');
  const dark = metal('#59616d', 0.5);
  const yellow = metal(COLOURS.small, 0.4, 0.35);
  const white = own(new THREE.MeshStandardMaterial({ color: '#fff6e4', roughness: 0.6 }));
  const red = metal('#e2483d', 0.4, 0.3);

  // ---- the case, turned by the ring gear ----
  const cage = under(tilt);
  const coneS = Math.atan(SIDE / SMALL);
  const coneR = Math.atan(RING / DRIVE);
  part(bevel(RING, coneR, 119, 93, [72, 50]).rotateY(PI / 2).rotateZ(PI / 2), steel, cage);
  const disc = (from, to, r) => lathe([[17, from], [r, from], [r, to], [17, to], [17, from]], 40).rotateZ(-PI / 2);
  part([disc(-64, -50, 80), disc(58, 72, 80), box(116, 12, 38, 4, 76, 0), box(116, 12, 38, 4, -76, 0)], dark, cage);
  part(new THREE.CylinderGeometry(8, 8, 150, 20), steel, cage); // the pin the small gears turn on
  part(box(40, 3, 10, 4, 83, 0), white, cage); // a paint mark, to see it turn
  const small = [1, -1].map((up) => {
    const g = under(cage);
    const gear = bevel(SMALL, PI / 2 - coneS, 62, 40, [18, 64]).rotateY(PI / SMALL);
    if (up < 0) gear.rotateX(PI);
    part(gear, yellow, g);
    return g;
  });

  // ---- each half shaft: gear, shaft and wheel in one piece ----
  const rubber = own(new THREE.MeshStandardMaterial({ color: '#1d1f24', roughness: 0.9 }));
  const halves = [-1, 1].map((side) => {
    const g = under(tilt);
    const paint = metal(side < 0 ? COLOURS.left : COLOURS.right, 0.4, 0.35);
    part([bevel(SIDE, coneS, 62, 40, [24, 46]).rotateZ((-side * PI) / 2), barX(14, side * 34, side * (WHEEL.x + 20))], paint, g);
    part(box(WHEEL.x - 170, 4, 7, side * (WHEEL.x / 2 + 40), 14, 0), white, g);
    const { x, r, w } = WHEEL;
    const tyre = lathe([[78, -w / 2], [r - 14, -w / 2], [r, -w / 2 + 14], [r, w / 2 - 14], [r - 14, w / 2], [78, w / 2], [78, -w / 2]], 48).rotateZ(PI / 2).translate(side * x, 0, 0);
    const lugs = Array.from({ length: 22 }, (_, i) => box(w - 34, 6, 13, 0, r, 0).rotateX((i / 22) * PI * 2).translate(side * x, 0, 0));
    part([tyre, ...lugs], rubber, g);
    part([barX(79, side * (x - 9), side * (x + 9), 48), barX(24, side * (x - 26), side * (x + 26)), ...Array.from({ length: 5 }, (_, i) => box(34, 60, 20, 0, 48, 0).rotateX((i / 5) * PI * 2).translate(side * x, 0, 0))], steel, g);
    part(box(w - 24, 9, 26, side * x, r, 0), white, g); // paint mark on the tread
    return g;
  });

  // ---- what makes it more than an open one ----
  const plates = under(tilt); // limited-slip: friction plates pressed between each shaft and the case
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) part(barX(34 + (i % 2) * 7, side * 82 + side * i * 6, side * 85 + side * i * 6), i % 2 ? steel : red, plates);
  const collar = under(cage); // locked: a toothed collar joins one shaft to the case
  part([barX(33, 74, 104), ...Array.from({ length: 8 }, (_, i) => box(16, 14, 11, 80, 38, 0).rotateX((i / 8) * PI * 2))], red, collar);

  // ---- drive shaft from the engine ----
  const shaft = under(tilt);
  part([bevel(DRIVE, PI / 2 - coneR, 119, 93, [17, 122]).rotateY(PI / DRIVE).rotateX(-PI / 2), new THREE.CylinderGeometry(15, 15, 300, 24).rotateX(PI / 2).translate(0, 0, -265)], steel, shaft);
  part(box(6, 4, 270, 0, 15, -270), white, shaft);

  // ---- a piece of road under each wheel ----
  const looks = {};
  const look = (side, road) => (looks[side + road] ||= painted(128, 256, (q, w, h) => {
    q.fillStyle = GROUND[road];
    q.fillRect(0, 0, w, h);
    q.fillStyle = road === 'snow' || road === 'ice' ? 'rgba(40,70,110,0.45)' : 'rgba(255,246,228,0.6)';
    for (let i = 0; i < 4; i++) q.fillRect(8, i * (h / 4) + 6, w - 16, 9);
  }));
  const pads = [-1, 1].map((side) => {
    const mat = own(new THREE.MeshStandardMaterial({ roughness: 0.8 }));
    const top = part(new THREE.PlaneGeometry(150, PAD).rotateX(-PI / 2).translate(side * WHEEL.x, -WHEEL.r - 3, 0), mat, tilt);
    top.castShadow = false;
    part(box(150, 14, PAD, side * WHEEL.x, -WHEEL.r - 11, 0), dark, tilt);
    return mat;
  });
  const shown = [null, null];

  const fitPoints = [];
  for (const x of [-WHEEL.x - 80, WHEEL.x + 80]) for (const y of [-WHEEL.r - 20, WHEEL.r]) for (const z of [-PAD / 2, PAD / 2]) fitPoints.push(V3(x, y, z));
  return {
    group, tilt, view: { yaw: 76, pitch: 27 }, fitPoints, labels: [],
    dispose() {
      for (const m of owned) m.dispose();
      for (const t of Object.values(looks)) t.dispose();
    },
    update({ turned: [left, right, ring], rolled, gears, roads, hill }) {
      tilt.rotation.x = Math.atan(hill / 100); // uphill is away from us
      // rolling forwards is a negative turn round +x
      cage.rotation.x = -ring;
      halves[0].rotation.x = -left;
      halves[1].rotation.x = -right;
      const apart = ((right - left) / 2) * (SIDE / SMALL);
      small[0].rotation.y = apart;
      small[1].rotation.y = -apart;
      shaft.rotation.z = ring * (RING / DRIVE);
      plates.visible = gears === 'lsd';
      collar.visible = gears === 'locked';
      pads.forEach((mat, i) => {
        if (shown[i] !== roads[i]) {
          shown[i] = roads[i];
          mat.map = look(i, roads[i]);
          mat.map.wrapT = THREE.RepeatWrapping;
          mat.roughness = roads[i] === 'ice' ? 0.2 : roads[i] === 'wet' ? 0.35 : 0.9;
          mat.needsUpdate = true;
        }
        mat.map.offset.y = ((rolled[i] * 400) / PAD) % 1; // the same scale as the wheels
      });
    },
  };
}

/**
 * st: { turned [left, right, ring] radians, rolled [left, right] metres of road, gears, roads, hill % }.
 * Returns where the foot of each wheel is in the picture, [{ x, y }, { x, y }], or null if 3D is not available.
 */
export function draw(ctx, frame, fit, st, turn, fixedQuality) {
  const model = draw3D(ctx, { subject: 'differential', build, box: frame, fit, st, turn, fixedQuality });
  if (!model) return null;
  gl.scene.updateMatrixWorld();
  return [-1, 1].map((side) => project(V3(side * WHEEL.x, -WHEEL.r - 18, PAD / 2).applyMatrix4(model.tilt.matrixWorld), frame));
}
