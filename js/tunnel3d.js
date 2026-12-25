// The wind tunnel in 3D: car, moving belt, load scales, honeycomb, fan and smoke lines.
// Nose at -x, air blows towards +x. All sizes in mm; every number comes from aero-physics.js.
import { THREE, V3, gl, extrude, box, lathe, poly, member, part, painted, draw3D, project } from './kit3d.js?v=1';
import { buildCar } from './car3d.js?v=2';

const PI = Math.PI;
const STEP = 90; // mm between two points of a smoke line
const START = -3800;
const COUNT = 92;

const std = (o) => new THREE.MeshStandardMaterial(o);

function room(own) {
  const g = new THREE.Group();
  const add = (geo, m) => part(geo, m, g);
  // floor
  const floorTex = own(painted(512, 512, (q, w, h) => {
    q.fillStyle = '#4b535d'; q.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { q.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},0.04)`; q.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
    q.strokeStyle = 'rgba(12,16,22,0.7)'; q.lineWidth = 3; q.strokeRect(0, 0, w, h);
  }));
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(16, 10);
  const floor = add(new THREE.PlaneGeometry(40000, 25000).rotateX(-PI / 2).translate(0, -6, 3000), own(std({ map: floorTex, roughness: 0.45, metalness: 0.15 })));
  floor.castShadow = false;
  // the moving belt, with its steel edges
  const beltTex = own(painted(512, 256, (q, w, h) => {
    q.fillStyle = '#26292e'; q.fillRect(0, 0, w, h);
    q.fillStyle = '#30343a'; for (let x = 0; x < w; x += 64) q.fillRect(x, 0, 5, h);
    q.fillStyle = '#c9ced4'; for (let x = 0; x < w; x += 256) { q.fillRect(x, 6, 90, 5); q.fillRect(x, h - 11, 90, 5); }
  }));
  beltTex.wrapS = THREE.RepeatWrapping;
  const beltLen = 6800;
  beltTex.repeat.set(beltLen / 1600, 1);
  const belt = add(new THREE.PlaneGeometry(beltLen, 2500).rotateX(-PI / 2), own(std({ map: beltTex, roughness: 0.7 })));
  belt.castShadow = false;
  add([box(beltLen + 120, 16, 70, 0, 0, 1290), box(beltLen + 120, 16, 70, 0, 0, -1290), box(70, 16, 2650, beltLen / 2 + 30, 0, 0), box(70, 16, 2650, -beltLen / 2 - 30, 0, 0)], gl.mats.machined);
  // back wall: smooth panels with windows into the control room
  const wall = new THREE.Group();
  g.add(wall);
  const wallTex = own(painted(1024, 256, (q, w, h) => {
    const s = q.createLinearGradient(0, 0, 0, h);
    s.addColorStop(0, '#2b3440'); s.addColorStop(0.6, '#4a5563'); s.addColorStop(1, '#39424e');
    q.fillStyle = s; q.fillRect(0, 0, w, h);
    q.strokeStyle = 'rgba(8,12,18,0.6)'; q.lineWidth = 2;
    for (let x = 0; x < w; x += 128) { q.beginPath(); q.moveTo(x, 0); q.lineTo(x, h); q.stroke(); }
    q.beginPath(); q.moveTo(0, h * 0.72); q.lineTo(w, h * 0.72); q.stroke();
    q.fillStyle = '#e0a82e'; q.fillRect(0, h * 0.955, w, h * 0.012);
  }));
  wallTex.wrapS = THREE.RepeatWrapping;
  wallTex.repeat.set(3, 1);
  part(new THREE.PlaneGeometry(36000, 6400).translate(0, 3194, -3400), own(std({ map: wallTex, roughness: 0.5, metalness: 0.1 })), wall);
  const glass = own(std({ color: '#0d1720', roughness: 0.08, metalness: 0.6, emissive: '#16324a', emissiveIntensity: 0.55 }));
  part([-2700, 0, 2700].map((x) => box(2100, 820, 30, x, 2150, -3390)), glass, wall);
  part([-2700, 0, 2700].flatMap((x) => [box(2220, 60, 60, x, 2590, -3385), box(2220, 60, 60, x, 1710, -3385), box(60, 820, 60, x - 1080, 2150, -3385), box(60, 820, 60, x + 1080, 2150, -3385)]), gl.mats.forged, wall);
  const lamp = own(new THREE.MeshBasicMaterial({ color: '#f4f8ff', toneMapped: false }));
  part([-6000, -3000, 0, 3000, 6000].map((x) => box(2000, 60, 260, x, 3700, -2900)), lamp, g).castShadow = false;
  // inlet: honeycomb that combs the air straight
  const inlet = new THREE.Group();
  g.add(inlet);
  const comb = own(painted(1024, 768, (q, w, h) => {
    q.fillStyle = '#10151c'; q.fillRect(0, 0, w, h);
    q.strokeStyle = '#9aa6b4'; q.lineWidth = 2.5;
    const r = 13;
    for (let row = 0; row * r * 1.5 < h + r; row++) for (let c = 0; c * r * 1.732 < w + r; c++) {
      const [x, y] = [(c + (row % 2) / 2) * r * 1.732, row * r * 1.5];
      q.beginPath();
      for (let k = 0; k <= 3; k++) { const a = PI / 6 + (k * PI) / 3; q.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)); }
      q.stroke();
    }
  }));
  const ix = -4300;
  part(new THREE.PlaneGeometry(4600, 3200).rotateY(PI / 2).translate(ix, 1700, -900), own(std({ map: comb, roughness: 0.4, metalness: 0.5 })), inlet);
  part([box(420, 130, 4860, ix + 60, 3340, -900), box(420, 110, 4860, ix + 60, 50, -900), box(420, 3300, 130, ix + 60, 1700, 1460), box(420, 3300, 130, ix + 60, 1700, -3260)], gl.mats.cast, inlet);
  // outlet: the big fan that sucks the air through
  const outlet = new THREE.Group();
  g.add(outlet);
  const ox = 5200;
  const face = poly([[-3300, -40], [3300, -40], [3300, 6400], [-3300, 6400]]);
  const hole = new THREE.Path();
  hole.absarc(400, 1750, 1500, 0, PI * 2, true);
  face.holes.push(hole);
  const fanWall = own(std({ color: '#46515e', roughness: 0.55, metalness: 0.2 }));
  part([extrude(face, 60, 0, 0, 60).rotateY(-PI / 2).translate(ox + 60, 0, 0)], fanWall, outlet);
  part([new THREE.TorusGeometry(1520, 70, 14, 70).rotateY(PI / 2).translate(ox - 10, 1750, 400)], gl.mats.machined, outlet);
  part(new THREE.CircleGeometry(1560, 48).rotateY(-PI / 2).translate(ox + 700, 1750, 400), gl.mats.dark, outlet);
  const fan = new THREE.Group();
  fan.position.set(ox + 300, 1750, 400);
  outlet.add(fan);
  const blades = [];
  for (let k = 0; k < 9; k++) blades.push(new THREE.BoxGeometry(24, 1080, 420).rotateY(0.65).translate(0, 890, 0).rotateX((k / 9) * PI * 2));
  part(blades, gl.mats.forged, fan);
  part([lathe([[0, -330], [150, -270], [290, -60], [330, 150], [0, 150]], 40).rotateZ(-PI / 2)], gl.mats.polished, fan);
  return { group: g, belt: beltTex, fan, wall, inlet, outlet };
}

// Height of the car's top edge along one smoke sheet, found by looking straight down on the model.
function outline(car, z) {
  const ray = new THREE.Raycaster();
  car.group.updateMatrixWorld(true);
  const out = [];
  if (car.wing) car.wing.visible = false;
  for (let i = 0; i < COUNT; i++) {
    ray.set(V3(START + i * STEP, 3000, z), V3(0, -1, 0));
    const hit = ray.intersectObject(car.group, true).find((h) => {
      for (let o = h.object; o; o = o.parent) if (!o.visible) return false;
      return true;
    });
    out.push(hit ? hit.point.y : 0);
  }
  if (car.wing) car.wing.visible = true;
  return out;
}

const T = V3(0, 0, 0);
const SIDE = V3(0, 0, 0);
const VIEW = V3(0, 0, 0);
const A = V3(0, 0, 0);
class Ribbons { // soft smoke lines that always face the camera
  constructor(rows, texture, xray) {
    this.rows = rows;
    const n = rows * COUNT * 2;
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 4);
    const uv = new Float32Array(n * 2);
    const index = [];
    for (let r = 0; r < rows; r++) for (let i = 0; i < COUNT; i++) {
      const a = (r * COUNT + i) * 2;
      uv.set([0.5, 0, 0.5, 1], a * 2);
      if (i < COUNT - 1) index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(index);
    this.material = new THREE.MeshBasicMaterial({ map: texture, vertexColors: true, transparent: true, depthWrite: false, depthTest: !xray, side: THREE.DoubleSide, toneMapped: false });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = xray ? 3 : 2;
    this.y = new Float32Array(COUNT);
  }
  // heightAt(i), speedAt(i) (1 = same as the wind), puffs move with flow (mm)
  row(r, z, heightAt, speedAt, flow, strength, wide) {
    for (let i = 0; i < COUNT; i++) this.y[i] = heightAt(i);
    let travelled = 0;
    for (let i = 0; i < COUNT; i++) {
      const u = speedAt(i);
      travelled += STEP / u;
      const x = START + i * STEP;
      T.set(STEP * (i && i < COUNT - 1 ? 2 : 1), this.y[Math.min(COUNT - 1, i + 1)] - this.y[Math.max(0, i - 1)], 0);
      A.set(x, this.y[i], z);
      VIEW.copy(gl.camera.position).sub(A);
      SIDE.crossVectors(T, VIEW).setLength(wide);
      const v = (r * COUNT + i) * 2;
      this.pos.set([A.x + SIDE.x, A.y + SIDE.y, A.z + SIDE.z, A.x - SIDE.x, A.y - SIDE.y, A.z - SIDE.z], v * 3);
      const t = Math.max(-1, Math.min(1, u > 1 ? (u - 1) / 0.28 : (u - 1) / 0.4));
      const c = t >= 0 ? [0.86 - 0.82 * t, 0.93 - 0.45 * t, 1] : [1, 0.94 + 0.68 * t, 1 + 0.96 * t];
      const puff = 0.5 + 0.5 * Math.cos(((travelled - flow) / 590) * PI * 2);
      const ends = Math.min(1, i / 8, (COUNT - 1 - i) / 10);
      const a = (0.12 + 0.78 * puff) * strength * ends;
      this.col.set([...c, a, ...c, a], v * 4);
    }
  }
  done() { this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.color.needsUpdate = true; }
}

const SHEETS = [{ z: 30, rows: 11, k: 1 }, { z: 560, rows: 6, k: 0.6 }, { z: -560, rows: 6, k: 0.5 }];

function build(kind, spec) {
  const owned = [];
  const own = (m) => { owned.push(m); return m; };
  const wb = spec.wb * 1000;
  const car = buildCar(kind, { color: spec.color, wb, wing: spec.wing });
  car.set({ lip: 0.5, wingDeg: 10 });
  const tops = SHEETS.map((s) => outline(car, s.z));
  const reach = tops[0].map((y, i) => [y, START + i * STEP]).filter(([y]) => y > 0).map(([, x]) => x);
  const [nose, tail] = [reach[0], reach[reach.length - 1]];
  // the height the air has to clear along the car: its outline, smoothed, and sinking slowly behind it
  const shape = tops.map((top) => {
    const raw = (i) => {
      const x = START + i * STEP;
      if (x < nose) return 0;
      if (x > tail) return top[Math.round((tail - START) / STEP) - 1] * Math.exp(-(x - tail) / (770 + 1410 * spec.wake));
      return top[Math.max(0, Math.min(COUNT - 1, i))] || 0;
    };
    return Float32Array.from({ length: COUNT }, (_, i) => {
      let [sum, weight] = [0, 0];
      for (let k = -7; k <= 7; k++) { // the air starts to move aside before it reaches the car
        const w = Math.exp(-(k * k) / 9);
        sum += w * raw(i + k); weight += w;
      }
      return Math.max(sum / weight, raw(i));
    });
  });
  const group = new THREE.Group();
  const lab = room(own);
  group.add(lab.group, car.group);

  // load scales: a steel frame round each tyre
  const frames = [];
  for (const w of car.wheels) {
    const { x, z } = w.group.position;
    for (const s of [1, -1]) frames.push(box(620, 14, 34, x, 3, z + s * 235), box(34, 14, 504, x + s * 293, 3, z));
  }
  part(frames, own(std({ color: '#ffc52e', roughness: 0.45, metalness: 0.3 })), group);

  const soft = own(painted(8, 32, (q, w, h) => {
    const l = q.createLinearGradient(0, 0, 0, h);
    l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(0.5, '#fff'); l.addColorStop(1, 'rgba(255,255,255,0)');
    q.fillStyle = l; q.fillRect(0, 0, w, h);
  }));
  const over = new Ribbons(SHEETS.reduce((n, s) => n + s.rows, 0), soft, false);
  const under = new Ribbons(2, soft, true);
  owned.push(over.material, under.material);
  group.add(over.mesh, under.mesh);

  // force arrows
  const arrow = (color) => {
    const m = own(std({ color, emissive: color, emissiveIntensity: 0.45, roughness: 0.35 }));
    const g = new THREE.Group();
    const shaft = part([new THREE.CylinderGeometry(34, 34, 1, 24).translate(0, 0.5, 0)], m, g);
    const head = part([new THREE.ConeGeometry(92, 190, 28).translate(0, 95, 0)], m, g);
    group.add(g);
    return {
      g, m,
      set(len) { g.visible = len > 12; shaft.scale.y = Math.max(1, len); head.position.y = len; },
    };
  };
  const push = [0, 1].map((i) => {
    const a = arrow('#38ef7d');
    a.g.position.set(car.axle[i], 0, 0);
    return a;
  });
  const drag = arrow('#ff7b00');
  drag.g.position.set(tail + 160, 520, 0);
  drag.g.rotation.z = -PI / 2;
  const HEAD = Math.max(...tops[0], spec.wing.h * 1000 + 120) + 130; // where the arrows point down to
  const full = { hatch: 150, gt3: 700, lmp: 1100, formula: 1100 }[kind];
  const top = new Float32Array(COUNT);
  const rough = new Float32Array(COUNT);

  const fitPoints = [];
  for (const x of [-2850, 3250]) for (const y of [0, 2080]) for (const z of [-1000, 1000]) fitPoints.push(V3(x, y, z));
  return {
    group, view: { yaw: 106, pitch: 9 }, fitPoints, labels: [],
    places: {
      front: V3(car.axle[0], HEAD, 0), rear: V3(car.axle[1], HEAD, 0), drag: V3(tail + 160, 520, 0),
      frontPad: V3(car.axle[0], 0, 1100), rearPad: V3(car.axle[1], 0, 1100),
    },
    dispose() { car.dispose(); for (const m of owned) m.dispose(); },
    update({ air, set, ride, flow, wind, time }) {
      const { camera } = gl;
      lab.inlet.visible = camera.position.x > -3900;
      lab.outlet.visible = camera.position.x < 5000;
      lab.wall.visible = camera.position.z > -3300;
      lab.belt.offset.x = -(flow / 1600) % 1;
      lab.fan.rotation.x = time * (wind / 320) * 5;
      car.set({ lip: set.lip, wingDeg: set.wingDeg, drop: spec.ride.map((r, i) => r - ride[i]), spin: flow });

      const windy = Math.min(1, wind / 120);
      const strength = 0.12 + 0.88 * windy;
      const churn = (spec.wake + 1.2 * air.wing.stalled) * windy;
      const wingX = -wb / 2 + spec.wing.x * wb;
      let r = 0;
      SHEETS.forEach((s, si) => {
        for (let i = 0; i < COUNT; i++) {
          const past = Math.max(0, START + i * STEP - wingX + 250);
          // the wing throws air upwards, and that is what pushes the wing down
          const upwash = 333 * spec.wing.area * air.wing.cl * (1 - Math.exp(-((past / 705) ** 2))) * Math.exp(-past / 3300);
          rough[i] = shape[si][i] + 25 + upwash;
        }
        for (let i = 0; i < COUNT; i++) { // smoke never turns a sharp corner
          let sum = 0;
          for (let k = -4; k <= 4; k++) sum += rough[Math.max(0, Math.min(COUNT - 1, i + k))] * (5 - Math.abs(k));
          top[i] = sum / 25;
        }
        for (let row = 0; row < s.rows; row++) {
          const h0 = 45 + row * 235;
          const fade = (1 - h0 / 6700) ** 1.3;
          const slope = (-1.3 / 6700) * (1 - h0 / 6700) ** 0.3;
          const near = Math.exp(-h0 / 770);
          over.row(r++, s.z, (i) => {
            const x = START + i * STEP;
            const back = x - (air.wing.stalled > 0.3 ? wingX : tail);
            const swirl = back > 0 ? Math.sin((x - flow) * 0.0047 + row * 1.7 + si) * 140 * churn * near * Math.min(1, back / 770) : 0;
            return Math.max(40, h0 + top[i] * fade + swirl);
          }, (i) => {
            const x = START + i * STEP;
            const bow = Math.exp(-(((x - nose + 100) / 310) ** 2)) * Math.exp(-h0 / 360);
            const wake = x > tail ? 0.6 * spec.wake * near * Math.exp(-(x - tail) / 2050) : 0;
            return Math.max(0.35, (1 / (1 + top[i] * slope)) * (1 - 0.6 * bow - wake));
          }, flow, strength * s.k * (1 - 0.6 * (row / s.rows)), 21);
        }
      });
      over.done();
      // under the floor: a narrow gap, so the air rushes (unless it is too narrow and chokes)
      const rush = 0.12 + Math.min(1, spec.floor) * (air.choked ? -0.45 : 0.6 * air.suction);
      const inUnder = (i) => { const x = START + i * STEP; return 1 / ((1 + Math.exp(-(x - nose - 200) / 160)) * (1 + Math.exp((x - tail + 200) / 160))); };
      [40, 105].forEach((h, k) => under.row(k, 0,
        (i) => h - 0.35 * h * inUnder(i) + Math.max(0, START + i * STEP - tail) * 0.12 * air.suction,
        (i) => 1 + rush * inUnder(i), flow, strength * 0.75, 17));
      under.done();

      [air.front, air.rear].forEach((f, i) => {
        const kg = f / 9.81;
        const len = Math.min(620, (Math.abs(kg) / full) * 620);
        const a = push[i];
        a.set(wind > 15 ? len : 0);
        const down = kg >= 0;
        a.g.rotation.z = down ? PI : 0;
        a.g.position.y = down ? HEAD + len + 190 : HEAD;
        a.m.color.set(down ? '#38ef7d' : '#ff4d4d');
        a.m.emissive.copy(a.m.color);
      });
      drag.set(wind > 15 ? Math.min(900, air.drag * 0.2) : 0);
    },
  };
}

// st: { kind, spec, air, set: { lip, wingDeg }, ride, flow (mm), wind (km/h), time (s) }
// Returns where the labels go on the canvas, or null if 3D is not available.
export function draw(ctx, box2, fit, st, turn, fixedQuality) {
  const model = draw3D(ctx, { subject: `tunnel-${st.kind}`, build: () => build(st.kind, st.spec), box: box2, fit, st, turn, fixedQuality });
  if (!model) return null;
  return Object.fromEntries(Object.entries(model.places).map(([k, p]) => [k, project(p, box2)]));
}
