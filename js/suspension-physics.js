// Suspension rig maths. Pure maths, no drawing (so it can be tested in node).
// Lengths in mm, speeds in mm/s, forces in N, masses in kg, stiffness in N/mm, damping in N per mm/s.
// Points are [x, y]: x = outwards from the middle of the car, y = up from the wheel centre with the car standing still.
// Positive wheel travel = wheel up into the car (spring squashed).
const G = 9810; // mm/s2
const RAD = 180 / Math.PI;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ms = body mass on this wheel, mu = wheel, brake and arm mass that moves with it, kt/ct = tyre
// spring = [min, max, usual] coil rate, bump/droop = travel to the hard stops, rubber = where the bump stop starts
// arm = usual upper arm length compared with the lower one (only the two wishbone layouts have one)
// road = how big the bumps are for this car (a race track is far smoother than a street)
export const LAYOUTS = {
  wishbone: {
    ms: 340, mu: 38, kt: 200, ct: 0.12, spring: [25, 180, 75], bump: 85, droop: 90, rubber: 52, road: 1, tyre: [315, 215], camber0: -0.8,
    lowerIn: [345, -105], lowerOut: [655, -120], upperIn: null, upperOut: [630, 150], upperTilt: 4,
    coilTop: [470, 400], coilOnArm: 0.68, arm: 0.68,
  },
  // the same arms under a heavier luxury car, with a rubber bag of air where the steel spring was
  air: {
    ms: 420, mu: 42, kt: 230, ct: 0.12, spring: [0, 0, 0], bump: 85, droop: 90, rubber: 52, road: 1, tyre: [320, 225], camber0: -0.8,
    lowerIn: [345, -105], lowerOut: [655, -120], upperIn: null, upperOut: [630, 150], upperTilt: 4,
    coilTop: [470, 400], coilOnArm: 0.68, ride: [-70, 45],
    bag: { area: 8500, litres: [0.8, 3.5, 1.6], fill: 22, empty: 38 }, // mm2; usual size; mm/s the car rises and sinks
  },
  macpherson: {
    ms: 320, mu: 36, kt: 200, ct: 0.12, spring: [10, 70, 23], bump: 85, droop: 90, rubber: 50, road: 1, tyre: [315, 205], camber0: -0.4,
    lowerIn: [340, -115], lowerOut: [665, -130], top: [575, 470], ballOffset: 38,
  },
  multilink: {
    ms: 380, mu: 42, kt: 220, ct: 0.12, spring: [25, 180, 72], bump: 90, droop: 95, rubber: 55, road: 1, tyre: [320, 225], camber0: -0.9,
    // five rods, each [body end, wheel end], points are [x, y, z] with z = towards the front of the car
    links: [
      [[330, -95, -60], [665, -120, -45]], // big lower arm, carries the spring
      [[400, 10, 215], [660, -105, 60]], // lower front rod
      [[425, 152, 120], [640, 150, 50]], // upper front rod
      [[420, 130, -130], [635, 145, -55]], // upper rear rod
      [[298, -18, -175], [655, -25, -150]], // toe rod: stops the wheel steering itself
    ],
    coilTop: [500, 400], coilOnArm: 0.66,
  },
  pushrod: {
    ms: 155, mu: 20, kt: 265, ct: 0.75, spring: [120, 500, 280], bump: 28, droop: 28, rubber: 18, road: 0.3, tyre: [360, 305], camber0: -3,
    lowerIn: [170, 5], lowerOut: [620, -110], upperIn: null, upperOut: [610, 125], upperTilt: -9,
    rodOut: [585, -95], rocker: [205, 235], rockerRod: [48, 38], rockerCoil: [-28, 98], coilFixed: [-70, 333], arm: 0.9,
  },
  solid_axle: {
    ms: 300, mu: 75, kt: 210, ct: 0.12, spring: [12, 90, 30], bump: 85, droop: 95, rubber: 50, road: 1, tyre: [330, 225], camber0: 0,
    track: 1540, axleInertia: 3.2e7, bodyInertia: 1.6e8, seat: 520, panhard: 960,
  },
  torsion_beam: {
    ms: 240, mu: 34, kt: 200, ct: 0.12, spring: [10, 70, 26], bump: 85, droop: 90, rubber: 50, road: 1, tyre: [310, 195], camber0: -1.2,
    track: 1500, twist: 9, tilt: 0.45, bodyInertia: 1.3e8, seat: 520, mr: 0.88,
  },
};

const sub = (a, b) => a.map((v, i) => v - b[i]);
const dist = (a, b) => Math.hypot(...sub(a, b));
// Where two circles cross; side picks which of the two crossings.
function cross(a, ra, b, rb, side) {
  const d = dist(a, b);
  const p = (ra * ra - rb * rb + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, ra * ra - p * p)) * side;
  const ux = (b[0] - a[0]) / d;
  const uy = (b[1] - a[1]) / d;
  return [a[0] + ux * p - uy * h, a[1] + uy * p + ux * h];
}
const turn = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

// ---------- geometry: where every joint is for a given wheel travel ----------
// Each solver returns { camber (deg), coil: [top, bottom], centre, ...points }. Angles are lean seen from the front:
// negative camber = top of the wheel leaning towards the car.

function fourBar(L, travel, armRatio) {
  const upperLen = dist(L.lowerIn, L.lowerOut) * armRatio;
  const tilt = L.upperTilt / RAD; // the upper arm slopes down towards the car, so the wheel gains lean in bump
  const upperIn = [L.upperOut[0] - upperLen * Math.cos(tilt), L.upperOut[1] - upperLen * Math.sin(tilt)];
  const lowerLen = dist(L.lowerIn, L.lowerOut);
  const upright = dist(L.lowerOut, L.upperOut);
  const a0 = Math.atan2(L.lowerOut[1] - L.lowerIn[1], L.lowerOut[0] - L.lowerIn[0]);
  const k0 = Math.atan2(L.upperOut[1] - L.lowerOut[1], L.upperOut[0] - L.lowerOut[0]);
  const at = (a) => {
    const lowerOut = [L.lowerIn[0] + lowerLen * Math.cos(a), L.lowerIn[1] + lowerLen * Math.sin(a)];
    const upperOut = cross(lowerOut, upright, upperIn, upperLen, -1);
    const lean = Math.atan2(upperOut[1] - lowerOut[1], upperOut[0] - lowerOut[0]) - k0;
    const [dx, dy] = turn([780 - L.lowerOut[0], -L.lowerOut[1]], lean);
    return { lowerOut, upperOut, lean, centre: [lowerOut[0] + dx, lowerOut[1] + dy] };
  };
  const s = solveAngle(at, a0, travel, lowerLen);
  return { ...s, lowerIn: L.lowerIn, upperIn, camber: L.camber0 - s.lean * RAD };
}

// Finds the arm angle that puts the wheel centre at the wanted height.
function solveAngle(at, a0, travel, len) {
  let a = a0 + travel / len;
  let s = at(a);
  for (let i = 0; i < 6; i++) {
    const slope = (at(a + 1e-4).centre[1] - s.centre[1]) / 1e-4;
    a -= (s.centre[1] - travel) / slope;
    s = at(a);
  }
  return s;
}

function wishbone(L, travel, armRatio) {
  const s = fourBar(L, travel, armRatio);
  return { ...s, coil: [L.coilTop, mix(s.lowerIn, s.lowerOut, L.coilOnArm)] };
}

const SOLVE = {
  wishbone,
  air: wishbone,

  // The leg slides in the body mount and is bolted solid to the wheel carrier, so the wheel leans with the leg.
  macpherson(L, travel) {
    const len = dist(L.lowerIn, L.lowerOut);
    const axis = (ball) => {
      const d = dist(ball, L.top);
      return Math.atan2(L.top[1] - ball[1], L.top[0] - ball[0]) - Math.asin(L.ballOffset / d);
    };
    const axis0 = axis(L.lowerOut);
    const at = (a) => {
      const lowerOut = [L.lowerIn[0] + len * Math.cos(a), L.lowerIn[1] + len * Math.sin(a)];
      const lean = axis(lowerOut) - axis0;
      const [dx, dy] = turn([780 - L.lowerOut[0], -L.lowerOut[1]], lean);
      return { lowerOut, lean, centre: [lowerOut[0] + dx, lowerOut[1] + dy] };
    };
    const s = solveAngle(at, Math.atan2(L.lowerOut[1] - L.lowerIn[1], L.lowerOut[0] - L.lowerIn[0]), travel, len);
    // foot of the leg: level with the top of the wheel carrier
    const dir = axis0 + s.lean;
    const along = Math.sqrt(dist(s.lowerOut, L.top) ** 2 - L.ballOffset ** 2) - 150;
    const foot = [L.top[0] - Math.cos(dir) * along, L.top[1] - Math.sin(dir) * along];
    return { ...s, lowerIn: L.lowerIn, camber: L.camber0 - s.lean * RAD, coil: [L.top, foot] };
  },

  // Real 3D answer: the wheel carrier can move 6 ways, five rods and the wanted height leave exactly one position.
  multilink(L, travel) {
    const q = [0, travel, 0, 0, 0, 0]; // move x, y, z, then turn about x, y, z
    const lens = L.links.map(([a, b]) => dist(a, b));
    const place = (p, v) => {
      const [cx, cy, cz] = v.slice(3).map(Math.cos);
      const [sx, sy, sz] = v.slice(3).map(Math.sin);
      let [x, y, z] = [p[0] - 780, p[1], p[2]];
      [y, z] = [y * cx - z * sx, y * sx + z * cx];
      [x, z] = [x * cy + z * sy, -x * sy + z * cy];
      [x, y] = [x * cz - y * sz, x * sz + y * cz];
      return [x + 780 + v[0], y + v[1], z + v[2]];
    };
    const miss = (v) => [...L.links.map(([a, b], i) => dist(a, place(b, v)) - lens[i]), v[1] - travel];
    for (let n = 0; n < 6; n++) {
      const e = miss(q);
      if (Math.max(...e.map(Math.abs)) < 1e-6) break;
      const step = q.map((_, i) => (i < 3 ? 1e-3 : 1e-6));
      const cols = q.map((_, i) => { const v = q.slice(); v[i] += step[i]; return miss(v).map((m, r) => (m - e[r]) / step[i]); });
      const d = linear(e.map((_, r) => cols.map((c) => c[r])), e);
      for (let i = 0; i < 6; i++) q[i] -= d[i];
    }
    const links = L.links.map(([a, b]) => [a, place(b, q)]);
    return {
      links, lean: q[5], centre: [780 + q[0], q[1]], camber: L.camber0 - q[5] * RAD, toe: q[4] * RAD,
      upperOut: links[2][1].slice(0, 2), lowerOut: links[0][1].slice(0, 2),
      coil: [L.coilTop, mix(links[0][0], links[0][1], L.coilOnArm).slice(0, 2)],
    };
  },

  // The rod turns the rocker, the rocker squashes the spring that lies inside the body.
  pushrod(L, travel, armRatio) {
    const s = fourBar(L, travel, armRatio);
    const onArm = dist(L.lowerIn, L.rodOut) / dist(L.lowerIn, L.lowerOut);
    const rodOut = mix(s.lowerIn, s.lowerOut, onArm);
    const design = mix(L.lowerIn, L.lowerOut, onArm);
    const rodIn0 = [L.rocker[0] + L.rockerRod[0], L.rocker[1] + L.rockerRod[1]];
    const rodIn = cross(rodOut, dist(design, rodIn0), L.rocker, Math.hypot(...L.rockerRod), -1);
    const spin = Math.atan2(rodIn[1] - L.rocker[1], rodIn[0] - L.rocker[0]) - Math.atan2(L.rockerRod[1], L.rockerRod[0]);
    const c = turn(L.rockerCoil, spin);
    return { ...s, rodOut, rodIn, rocker: L.rocker, spin, coil: [L.coilFixed, [L.rocker[0] + c[0], L.rocker[1] + c[1]]] };
  },
};

function linear(A, b) {
  const n = b.length;
  const m = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = m[r][c] / m[c][c];
      for (let k = c; k <= n; k++) m[r][k] -= f * m[c][k];
    }
  }
  return m.map((r, i) => r[n] / r[i]);
}

export function solveCorner(type, travel, armRatio = 0.68) {
  return SOLVE[type](LAYOUTS[type], travel, armRatio);
}

// Motion ratio table: how much the spring moves for each mm of wheel movement, and how far it is squashed.
function springTable(type, armRatio) {
  const L = LAYOUTS[type];
  if (L.track) return () => [L.mr || 1, 0];
  const lo = -L.droop - 25;
  const hi = L.bump + 15;
  const n = 48;
  const length = (t) => dist(...solveCorner(type, t, armRatio).coil);
  const h = (hi - lo) / n;
  const rows = [];
  const rest = length(0);
  for (let i = 0; i <= n; i++) {
    const t = lo + i * h;
    rows.push([(length(t - 0.5) - length(t + 0.5)), rest - length(t)]);
  }
  return (t) => {
    const x = clamp((t - lo) / h, 0, n - 1e-6);
    const i = Math.floor(x);
    const k = x - i;
    return [rows[i][0] + (rows[i + 1][0] - rows[i][0]) * k, rows[i][1] + (rows[i + 1][1] - rows[i][1]) * k];
  };
}

// ---------- roads ----------
// Raw shapes, height in mm at a distance in mm. A tyre is round, so it can't follow a sharp edge: roadProfile() rolls a
// real-size wheel over the raw shape and stores the height of its centre.
const wobble = (i) => { const v = Math.sin(i * 127.1) * 43758.5453; return v - Math.floor(v); };
const RAW = {
  // street speed hump, 75 mm high and 3.7 m long (the usual round-topped size)
  bump: { length: 24000, at: (s) => (s > 6000 && s < 9700 ? 75 * Math.sin(((s - 6000) / 3700) * Math.PI) : 0) },
  // broken tarmac, 45 mm deep and 0.8 m long with crumbled edges
  pothole: { length: 24000, at: (s) => -45 * clamp(Math.min(s - 6000, 6800 - s) / 90, 0, 1) },
  // stones every 0.15 m with round tops, laid on ground that is not quite level
  cobble: {
    length: 18000,
    at: (s) => {
      const i = Math.floor(s / 150);
      const u = (s / 150 - i) * 2 - 1;
      const w = (2 * Math.PI * s) / 18000;
      return (wobble(i) - 0.5) * 5 - 5 * u ** 4 + 7 * Math.sin(w * 5) + 5 * Math.sin(w * 11 + 1) + 4 * Math.sin(w * 19 + 2);
    },
  },
  // long dips, 9 m from top to top
  sine: { length: 9000, at: (s) => 22 * Math.sin((2 * Math.PI * s) / 9000) },
  // up a low 55 mm kerb with a sloping face, along the pavement, down again
  curb: { length: 24000, at: (s) => 55 * clamp(Math.min(s - 5000, 17000 - s) / 160, 0, 1) },
};
export const rawRoad = (road, s) => RAW[road].at(((s % RAW[road].length) + RAW[road].length) % RAW[road].length);
const STEP = 10;
const profiles = new Map();

export function roadProfile(road, radius) {
  const key = `${road}|${radius}`;
  if (profiles.has(key)) return profiles.get(key);
  const { length, at } = RAW[road];
  const n = length / STEP;
  const raw = Float32Array.from({ length: n }, (_, i) => at(i * STEP));
  const reach = Math.floor((radius * 0.9) / STEP);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let top = -Infinity;
    for (let j = -reach; j <= reach; j++) {
      const u = j * STEP;
      top = Math.max(top, raw[(i + j + n) % n] - (radius - Math.sqrt(radius * radius - u * u)));
    }
    out[i] = top;
  }
  const height = (s) => {
    const x = ((s / STEP) % n + n) % n;
    const i = Math.floor(x);
    return out[i] + (out[(i + 1) % n] - out[i]) * (x - i);
  };
  const p = { height, length };
  profiles.set(key, p);
  return p;
}

// The right wheel of an axle gets its own bump well after the left one, so you see what one wheel does to the other.
// Long waves run right across the road, and a kerb is climbed at a slight angle.
const lag = (road, length) => (road === 'sine' ? 0 : road === 'curb' ? length - 2500 : length / 2);

// ---------- the rig ----------
const DT = 0.00025; // s, short enough for the hard stops
const USUAL_DAMPING = 45; // slider position of a normal road damper
const ZETA = 0.45; // damping ratio at that position
const RUBBING = 110; // N, seals and bushings that drag on every movement and stop the last little wobbles

// Damper: softer when squashed, about twice as firm when stretching, and its valves open wide on fast hits.
export function damperForce(v, c) {
  const side = v > 0 ? 0.62 : 1.38;
  const knee = 200;
  const s = Math.abs(v);
  return Math.sign(v) * c * side * (s < knee ? s : knee + (s - knee) * 0.65);
}

const AIR = 0.1013; // N/mm2, the air all around us
const SQUEEZE = 1.4; // air squashed quickly gets hot and pushes back harder than its volume alone explains

export class SuspensionRig {
  constructor(type) {
    this.setType(type);
  }

  setType(type) {
    this.type = type;
    this.L = LAYOUTS[type];
    this.dual = !!this.L.track;
    this.settings = { spring: this.L.spring[2], damper: USUAL_DAMPING, armRatio: this.L.arm || 0.68, ride: 0, litres: this.L.bag ? this.L.bag.litres[2] : 0 };
    this.level = 0; // height the air bags are filled for right now
    this.flow = 0; // 1 = pump running, -1 = letting air out
    this.table = null;
    this.bag = null;
    this.s = 0; // distance along the road
    this.plate = 0; // height of the hand-worked jack
    this.set({});
    this.reset();
  }

  set(changes) {
    const old = this.settings;
    this.settings = { ...old, ...changes };
    if (!this.table || this.settings.armRatio !== old.armRatio) this.table = springTable(this.type, this.settings.armRatio);
    const { L } = this;
    if (L.bag) { this.fillBag(); return; }
    const { spring, damper, ride } = this.settings;
    // the spring seat is wound up or down until the parked car stands at the chosen ride height
    const [mr, squash] = this.table(-ride);
    this.preload = (L.ms * G) / 1000 / mr - spring * squash - (L.track ? spring * mr * -ride : 0);
    const [mr0] = this.table(0);
    this.wheelRate = spring * mr0 * mr0;
    this.motionRatio = mr0;
    this.tuneDamper(damper, L.spring[2] * mr0 * mr0);
  }

  tuneDamper(damper, usualRate) {
    const { L } = this;
    this.c = (damper / USUAL_DAMPING) * 2 * ZETA * Math.sqrt((usualRate * L.ms) / 1000);
    // body bounce with spring and tyre in line
    this.frequency = Math.sqrt((((this.wheelRate * L.kt) / (this.wheelRate + L.kt)) * 1000) / L.ms) / (2 * Math.PI);
  }

  // How much air the bag holds when the car stands at `level`: enough pressure to carry what the bump stop does not.
  fillBag() {
    const { area, litres } = this.L.bag;
    const [mr, squash] = this.table(-this.level);
    const carry = Math.max(0, (this.L.ms * G) / 1000 - this.stops(-this.level, 0)) / mr;
    const rate = (volume) => ((SQUEEZE * (carry / area + AIR) * area * area) / volume) * mr * mr;
    this.bag = { pressure: carry / area + AIR, volume: this.settings.litres * 1e6 - area * squash };
    this.motionRatio = mr;
    this.wheelRate = rate(this.bag.volume);
    this.tuneDamper(this.settings.damper, rate(litres[2] * 1e6));
  }

  // Air can't be moved in an instant: the pump lifts the car slowly, the valve lets it sink a bit quicker.
  moveAir(dt) {
    const { fill, empty } = this.L.bag;
    const gap = this.settings.ride - this.level;
    this.flow = Math.abs(gap) < 0.5 ? 0 : Math.sign(gap);
    if (!gap) return;
    this.level += clamp(gap, -empty * dt, fill * dt);
    this.fillBag();
  }

  // Pressure above the air outside, in bar, as a gauge shows it.
  bar() { return (this.bag.pressure - AIR) * 10; }

  reset() {
    if (this.L.bag) { this.level = this.settings.ride; this.flow = 0; this.fillBag(); }
    this.body = { y: this.settings.ride, v: 0, roll: 0, rollV: 0 };
    this.wheels = (this.dual ? [-1, 1] : [1]).map((side) => ({ side, y: 0, v: 0, road: 0, load: 0, calm: null, jolt: 0, air: false, bottom: false, top: false }));
    this.accel = 0;
    this.peak = 1;
    const w = this.wheels;
    w.forEach((o) => { o.load = this.weight(); o.calm = o.load; o.travel = -this.settings.ride; o.travelV = 0; });
  }

  weight() { return ((this.L.ms + this.L.mu) * G) / 1000; }

  // Lift the whole car until the tyres are clear of the ground, then let go.
  drop(gap = this.type === 'pushrod' ? 25 : 45) {
    const hang = this.weight() / this.L.kt;
    this.reset();
    for (const w of this.wheels) { w.y = gap + hang; w.air = true; }
    this.body.y = gap + hang + this.L.droop * 0.97;
  }

  // Spring and damper together, as an upward push on the body at the wheel (N).
  strut(travel, v) {
    const { L } = this;
    const [mr, squash] = this.table(travel);
    let coil;
    if (this.bag) {
      const volume = Math.max(1e5, this.settings.litres * 1e6 - L.bag.area * squash);
      coil = Math.max(0, this.bag.pressure * (this.bag.volume / volume) ** SQUEEZE - AIR) * L.bag.area;
    } else coil = Math.max(0, this.preload + this.settings.spring * (L.track ? mr * travel : squash));
    return coil * mr + damperForce(v, this.c) + RUBBING * Math.tanh(v / 15);
  }

  // Rubber bump stop, then solid metal; at the other end the damper runs out of length.
  stops(travel, v) {
    const { L } = this;
    let f = 0;
    if (travel > L.rubber) { // rubber: soft at first, then very hard
      const x = travel - L.rubber;
      const room = L.bump - L.rubber;
      f += 14 * x * (1 + 14 * (x / room) ** 3) + 0.9 * Math.max(0, v) * Math.min(1, x / room);
    }
    if (travel > L.bump) f += (travel - L.bump) * 5000; // solid metal
    if (travel < -L.droop) f += (travel + L.droop) * 900 + Math.min(0, v) * 1.2; // the damper is fully stretched
    return f;
  }

  // speed in km/h. manual = jack height in mm, or null for a road.
  step(dt, { road, speed, manual = null }) {
    const { L, wheels, body } = this;
    const profile = manual === null ? roadProfile(road, L.tyre[0]) : null;
    if (L.bag) this.moveAir(dt);
    const n = Math.max(1, Math.round(dt / DT));
    const h = dt / n;
    const hang = this.weight() / L.kt;
    let top = 0;
    for (const w of wheels) { w.jolt = 0; w.bottom = false; w.top = false; w.air = false; }
    for (let i = 0; i < n; i++) {
      this.s += (speed / 3.6) * 1000 * h;
      if (manual !== null) this.plate += (manual - this.plate) * Math.min(1, h / 0.045);
      let push = 0;
      let twist = 0;
      const net = [];
      for (const w of wheels) {
        // how much later the right side of an axle meets the same bump
        const before = w.road;
        w.road = profile ? profile.height(this.s + (w.side < 0 || !this.dual ? 0 : lag(road, profile.length))) * L.road : w.side < 0 || !this.dual ? this.plate : 0;
        const squash = hang + w.road - w.y;
        const load = squash > 0 ? Math.max(0, squash * L.kt + ((w.road - before) / h - w.v) * L.ct) : 0; // a tyre can push, never pull
        const seat = this.dual ? (w.side * L.seat) : 0;
        const wy = this.dual ? this.axleAt(seat, 'y') : w.y;
        const wv = this.dual ? this.axleAt(seat, 'v') : w.v;
        const f = this.strut(wy - (body.y + body.roll * seat), wv - (body.v + body.rollV * seat));
        // travel is measured at the wheel, which on a tilting axle moves further than the spring
        const out = this.dual ? (w.side * L.track) / 2 : 0;
        w.travel = w.y - (body.y + body.roll * out);
        w.travelV = w.v - (body.v + body.rollV * out);
        const stop = this.stops(w.travel, w.travelV);
        push += f + stop;
        twist += f * seat + stop * out;
        net.push([load - stop, f]);
        w.load = load;
        w.calm += (load - w.calm) * Math.min(1, h / 0.012);
        w.jolt = Math.max(w.jolt, load - w.calm);
        if (load === 0) w.air = true;
        if (w.travel > L.bump * 0.93) w.bottom = true;
        if (w.travel < -L.droop) w.top = true;
      }
      if (this.dual) this.moveAxle(net, h);
      else {
        const w = wheels[0];
        w.v += (((net[0][0] - net[0][1]) * 1000) / L.mu - G) * h;
        w.y += w.v * h;
      }
      const a = (push * 1000) / (L.ms * wheels.length) - G;
      body.v += a * h;
      body.y += body.v * h;
      if (this.dual) {
        body.rollV += ((twist * 1000) / L.bodyInertia) * h;
        body.roll += body.rollV * h;
      }
      this.accel += (a - this.accel) * Math.min(1, h / 0.004);
      if (Math.abs(this.accel) > Math.abs(top)) top = this.accel;
    }
    this.load = 1 + top / G;
  }

  // Nothing going on: the parts have settled and the road is flat for the next stretch (so slow motion can skip it).
  quiet(road) {
    if (this.body.v ** 2 > 60 ** 2 || this.wheels.some((w) => Math.abs(w.travelV) > 90 || w.air)) return false;
    if (!road) return true;
    const { height, length } = roadProfile(road, this.L.tyre[0]);
    const sides = this.dual ? [0, lag(road, length)] : [0];
    return sides.every((o) => [100, 250, 400].every((d) => Math.abs(height(this.s + o + d) - height(this.s + o)) < 1));
  }

  // Height or speed of the axle at x mm from its middle.
  axleAt(x, key) {
    const [l, r] = this.wheels;
    if (this.type !== 'solid_axle') return x < 0 ? l[key] : r[key]; // each trailing arm moves with its own wheel
    return (l[key] + r[key]) / 2 + ((r[key] - l[key]) * x) / this.L.track;
  }

  moveAxle(net, h) {
    const { L } = this;
    const [l, r] = this.wheels;
    if (this.type === 'solid_axle') { // one rigid bar: it can rise and it can tip, nothing else
      const lift = net[0][0] + net[1][0] - net[0][1] - net[1][1];
      const tip = ((net[1][0] - net[0][0]) * L.track) / 2 - (net[1][1] - net[0][1]) * L.seat;
      const a = (lift * 1000) / (2 * L.mu) - G;
      const b = ((tip * 1000) / L.axleInertia) * (L.track / 2);
      l.v += (a - b) * h;
      r.v += (a + b) * h;
    } else { // two arms joined by a bar that twists
      const hold = L.twist * (l.y - r.y);
      l.v += (((net[0][0] - net[0][1] - hold) * 1000) / L.mu - G) * h;
      r.v += (((net[1][0] - net[1][1] + hold) * 1000) / L.mu - G) * h;
    }
    l.y += l.v * h;
    r.y += r.v * h;
  }

  // Lean of the first (left) wheel in degrees, measured against the road.
  camber() {
    const { L } = this;
    if (!this.dual) return solveCorner(this.type, clamp(this.wheels[0].travel, -L.droop - 20, L.bump + 12), this.settings.armRatio).camber;
    return L.camber0 - this.tilt() * RAD;
  }

  // How far the wheels lean together, in radians, positive = the picture's left wheel is higher.
  tilt() {
    const { L } = this;
    const [l, r] = this.wheels;
    return Math.atan2(l.y - r.y, L.track) * (L.tilt || 1);
  }

  // Sideways shift of a solid axle: its Panhard rod swings in an arc.
  sideShift() {
    const L = this.L;
    if (!L.panhard) return 0;
    const t = (this.wheels[0].travel + this.wheels[1].travel) / 2;
    return -(L.panhard - Math.sqrt(L.panhard ** 2 - t * t));
  }
}
