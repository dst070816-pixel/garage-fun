// The Brake Lab's road in 3D: the car, a cone, posts every 10 m, trees, skid marks and the sky, for each kind of road.
// The car stays where it is and the world rolls past it. Nose at -x, up = +y, sizes in mm; distances along the road are
// in metres from the yellow line. The car keeps left, so its driver's side faces the camera.
import { THREE, V3, gl, box, lathe, part, painted, draw3D } from './kit3d.js?v=1';
import { buildCar } from './car3d.js?v=2';
import { CAR } from './brake-physics.js?v=1';

const PI = Math.PI;
const LANE = 3650; // mm, a usual UK lane
const KERB = LANE / 2; // the left edge of the road; the car drives along z = 0
const TILE = 12; // metres of road in one piece of its picture
const FAR = 450; // metres of ground each way
const TREES = 44;
const WOOD = 330; // metres before the row of trees starts again
const MARKS = 160; // most skid marks drawn at once

const LOOK = {
  dry: { road: '#4a4d54', speck: 0.1, line: '#f4efe2', rough: 0.95, grass: '#5f7a42', leaf: '#4d7434', sky: ['#4b6fae', '#a9c4e0', '#f3dcc0'], hill: '#7288a0', mark: '#101012', dark: 0.75 },
  wet: { road: '#23282f', speck: 0.07, line: '#cfd6de', rough: 0.3, grass: '#41583a', leaf: '#38572f', sky: ['#4a5566', '#76849a', '#a9b4c0'], hill: '#64728a', mark: '#a9c0d8', dark: 0.3 },
  snow: { road: '#cfd8e2', speck: 0.05, line: '#b4c0cd', rough: 0.95, grass: '#eef3f8', leaf: '#c9d8e2', sky: ['#7d8fb0', '#b4c4da', '#e6edf4'], hill: '#c3d0e0', mark: '#71859b', dark: 0.6 },
  ice: { road: '#93bfd9', speck: 0.04, line: '#dcf0fa', rough: 0.16, grass: '#dfeaf2', leaf: '#b9d0dd', sky: ['#5574b4', '#9fbce2', '#dcebf7'], hill: '#a9bfda', mark: '#f4fbff', dark: 0.7 },
};

// the same "random" world every time
const dice = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function pictures(look) {
  const rnd = dice(11);
  const speckle = (q, w, h, n, size, strength) => {
    for (let i = 0; i < n; i++) {
      q.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},${strength * rnd()})`;
      q.fillRect(rnd() * w, rnd() * h, size, size);
    }
  };
  const road = painted(1024, 512, (q, w, h) => { // across: top of the picture = far kerb, by the car
    q.fillStyle = look.road; q.fillRect(0, 0, w, h);
    speckle(q, w, h, 9000, 3, look.speck);
    const m = w / TILE;
    q.fillStyle = look.line;
    for (let x = 0; x < TILE; x += 6) q.fillRect(x * m, h / 2 - 4, 4 * m, 8); // UK centre line: 4 m painted, 2 m gap
    q.fillRect(0, 14, w, 7); q.fillRect(0, h - 21, w, 7);
  });
  const grass = painted(512, 512, (q, w, h) => {
    q.fillStyle = look.grass; q.fillRect(0, 0, w, h);
    speckle(q, w, h, 7000, 5, 0.16);
  });
  for (const t of [road, grass]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  road.repeat.set((2 * FAR) / TILE, 1);
  grass.repeat.set((2 * FAR) / TILE, 200 / TILE);
  const sky = painted(4096, 512, (q, w, h) => { // from 40 degrees up to 4 below the horizon
    const level = (h * 40) / 44;
    const g = q.createLinearGradient(0, 0, 0, level);
    look.sky.forEach((c, i) => g.addColorStop([0, 0.6, 1][i], c));
    q.fillStyle = g; q.fillRect(0, 0, w, h);
    for (const [height, alpha, a, b] of [[46, 0.45, 9, 23], [26, 0.85, 14, 37]]) {
      q.globalAlpha = alpha;
      q.fillStyle = look.hill;
      q.beginPath(); q.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) { const t = (x / w) * PI * 2; q.lineTo(x, level - height * (0.55 + 0.28 * Math.sin(t * a) + 0.17 * Math.sin(t * b + 1))); }
      q.lineTo(w, h); q.fill();
    }
    q.globalAlpha = 1;
    q.fillStyle = look.grass; q.fillRect(0, level + 1, w, h);
  });
  return { road, grass, sky };
}

function build() {
  const owned = [];
  const own = (m) => { owned.push(m); return m; };
  const std = (o) => own(new THREE.MeshStandardMaterial(o));
  const group = new THREE.Group();
  const flat = (geometry, material, parent = group) => { const m = part(geometry, material, parent); m.castShadow = false; return m; };
  const many = (geometry, material, count) => {
    const m = new THREE.InstancedMesh(geometry, material, count);
    m.frustumCulled = false; // its pieces move, the box round them does not
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return m;
  };

  // ---- car, and last time's car as a ghost ----
  const car = buildCar('hatch', { color: '#ffd23f', wb: CAR.wb * 1000 });
  car.group.updateMatrixWorld(true);
  const size = new THREE.Box3().setFromObject(car.body);
  const [nose, tail] = [size.min.x, size.max.x];
  const ghost = car.group.clone();
  const pale = std({ color: '#ffffff', emissive: '#ffd23f', emissiveIntensity: 0.25, transparent: true, opacity: 0.2, depthWrite: false });
  ghost.traverse((o) => { if (o.isMesh) { o.material = pale; o.castShadow = false; } });
  const lights = [1, -1].map((side) => {
    const s = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: gl.glow, color: '#ff1a10', toneMapped: false, depthWrite: false })));
    s.scale.set(340, 340, 1);
    s.position.set(tail - 75, 800, side * 850);
    car.body.add(s);
    return s;
  });
  group.add(car.group, ghost);

  // ---- ground and sky ----
  const looks = {};
  const roadMat = std({ roughness: 0.95 });
  const grassMat = std({ roughness: 1, envMapIntensity: 0.6 });
  const skyMat = own(new THREE.MeshBasicMaterial({ side: THREE.BackSide, toneMapped: false, depthWrite: false }));
  flat(new THREE.PlaneGeometry(FAR * 2000, LANE * 2).rotateX(-PI / 2).translate(0, 0, KERB - LANE), roadMat);
  for (const z of [KERB + 100000, KERB - 2 * LANE - 100000]) flat(new THREE.PlaneGeometry(FAR * 2000, 200000).rotateX(-PI / 2).translate(0, -10, z), grassMat);
  const sky = flat(new THREE.SphereGeometry(600000, 48, 12, 0, PI * 2, (50 * PI) / 180, (44 * PI) / 180), skyMat);
  sky.receiveShadow = false;
  sky.renderOrder = -1;

  // ---- things beside and on the road ----
  const posts = many(box(90, 900, 90, 0, 450, KERB + 700), std({ color: '#f1ece0', roughness: 0.7 }), 60);
  const line = flat(new THREE.PlaneGeometry(260, LANE).rotateX(-PI / 2).translate(0, 6, 0), std({ color: '#ffd23f', roughness: 0.8 }));
  const rnd = dice(5);
  const wood = Array.from({ length: TREES }, (_, i) => ({ at: ((i + rnd() * 0.8) / TREES) * WOOD, z: 9000 + rnd() * 22000, tall: 0.75 + rnd() * 0.7 }));
  const leafMat = std({ roughness: 1 });
  const trunks = many(new THREE.CylinderGeometry(130, 190, 1900, 8).translate(0, 950, 0), std({ color: '#5b4636', roughness: 1 }), TREES);
  const leaves = many(lathe([[0, 1300], [1250, 1600], [1650, 2500], [1350, 3500], [650, 4400], [0, 4800]], 14), leafMat, TREES);

  const cone = new THREE.Group();
  part([lathe([[150, 30], [30, 700], [0, 700]], 28), box(400, 34, 400, 0, 17, 0)], std({ color: '#ff6a14', roughness: 0.55 }), cone);
  part([lathe([[113, 262], [79, 455]], 28), lathe([[62, 545], [44, 640]], 28)], std({ color: '#fff8ea', roughness: 0.4, side: THREE.DoubleSide }), cone);
  group.add(cone);

  const markMat = std({ roughness: 0.9, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const marks = many(new THREE.PlaneGeometry(1, 175).rotateX(-PI / 2).translate(0, 5, 0), markMat, MARKS);
  marks.castShadow = false;

  const M = new THREE.Matrix4();
  const fitPoints = [];
  for (const y of [0, 1700]) for (const z of [-900, 900]) for (const x of [nose, tail + 900]) fitPoints.push(V3(x, y, z));
  fitPoints.push(V3(nose - 7200, 0, 0), V3(nose - 7200, 900, KERB + 700));
  let shown = null;
  return {
    group, view: { yaw: -58, pitch: 11 }, fitPoints, labels: [], nose, sun: V3(3000, 9000, -5200),
    dispose() {
      car.dispose();
      for (const m of owned) m.dispose();
      for (const l of Object.values(looks)) for (const t of Object.values(l)) t.dispose();
    },
    update({ road, x, turned, nod, braking, hardest, coneAt, gone, last, sliding }) {
      const { camera } = gl;
      camera.far = 900000; // the horizon, not just the car
      camera.updateProjectionMatrix();
      sky.position.copy(camera.position);
      const here = (m) => nose - (m - x) * 1000; // metres past the line -> where that is now
      if (shown !== road) {
        shown = road;
        const look = LOOK[road];
        const l = (looks[road] ||= pictures(look));
        roadMat.map = l.road; roadMat.roughness = look.rough; roadMat.envMapIntensity = look.rough < 0.5 ? 0.5 : 0.6;
        grassMat.map = l.grass;
        skyMat.map = l.sky;
        leafMat.color.set(look.leaf);
        markMat.color.set(look.mark); markMat.opacity = look.dark;
        for (const m of [roadMat, grassMat, skyMat]) m.needsUpdate = true;
      }
      const l = looks[road];
      l.road.offset.x = l.grass.offset.x = -((x / TILE) % 1);

      car.set({ drop: [nod * car.axle[1], nod * car.axle[0]] });
      for (const w of car.wheels) w.spin.rotation.z = (w.side * turned[w.axle]) / CAR.radius;
      for (const s of lights) { s.visible = braking; s.material.opacity = 0.55 + 0.35 * Math.min(1, hardest); }
      ghost.visible = last !== null && Math.abs(last - x) > 0.25;
      if (ghost.visible) ghost.position.x = here(last) - nose;

      line.position.x = here(0);
      const first = Math.max(0, Math.ceil((x - 60) / 10));
      for (let i = 0; i < 60; i++) posts.setMatrixAt(i, M.makeTranslation(here((first + i) * 10), 0, 0));
      posts.instanceMatrix.needsUpdate = true;
      wood.forEach((t, i) => {
        const ahead = (((t.at - x) % WOOD) + WOOD) % WOOD - 70;
        M.makeScale(t.tall, t.tall, t.tall).setPosition(nose - ahead * 1000, 0, KERB + t.z);
        trunks.setMatrixAt(i, M);
        leaves.setMatrixAt(i, M);
      });
      trunks.instanceMatrix.needsUpdate = leaves.instanceMatrix.needsUpdate = true;

      // a cone that was hit hops on to the grass and lies there
      cone.position.set(here(coneAt) - gone * 5200, Math.max(0, gone * 5200 - gone * gone * 7200) + (gone ? 150 : 0), gone * 4600);
      cone.rotation.set(Math.min(1.45, gone * 6), 0, -gone * 3);

      let n = 0;
      sliding.forEach((list, a) => {
        for (const [from, to] of list) {
          const back = here(from) + car.axle[a] - nose;
          const front = here(Math.min(to, x)) + car.axle[a] - nose;
          if (back <= front || front > 80000 || n > MARKS - 2) continue;
          for (const side of [1, -1]) marks.setMatrixAt(n++, M.makeScale(back - front, 1, 1).setPosition((back + front) / 2, a, side * car.track[a]));
        }
      });
      marks.count = n;
      marks.instanceMatrix.needsUpdate = true;
    },
  };
}

const P = V3(0, 0, 0);
/**
 * st: { road, x (m past the line), turned [front, rear] (m rolled), nod (radians), braking, hardest (g), coneAt (m), gone (0-0.72, how far a hit
 * cone has flown), last (m, or null), sliding [front, rear] lists of [from, to] in metres }.
 * Returns at(metres past the line, height mm, sideways mm) -> { x, y, size (px per metre there) } on the canvas, or null if it is behind the camera;
 * at.car is the box the car fills. The whole answer is null if 3D is not available.
 */
export function draw(ctx, frame, fit, st, turn, fixedQuality) {
  const model = draw3D(ctx, { subject: 'brakes', build, box: frame, fit, st, turn, fixedQuality });
  if (!model) return null;
  const at = (metres, height = 0, side = 0) => {
    P.set(model.nose - (metres - st.x) * 1000, height, side).applyMatrix4(gl.camera.matrixWorldInverse);
    const deep = -P.z;
    if (deep < gl.camera.near) return null;
    P.applyMatrix4(gl.camera.projectionMatrix);
    return { x: frame.x + (P.x * 0.5 + 0.5) * frame.w, y: frame.y + (0.5 - P.y * 0.5) * frame.h, size: (fit.h * 500) / (Math.tan((gl.camera.fov * PI) / 360) * deep) };
  };
  // the part of the picture the car covers
  const spots = [-900, 900].flatMap((z) => [0, 1450].flatMap((y) => [0, 4.3].map((back) => at(st.x - back, y, z)))).filter(Boolean);
  const [xs, ys] = [spots.map((p) => p.x), spots.map((p) => p.y)];
  at.car = { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
  return at;
}
