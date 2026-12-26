// Straight-line braking for the Brake Lab: tyres, weight shift and ABS. Pure maths, no page; tested in tests/brake.test.js.
// Units: metres, seconds, kg, newtons, Nm, m/s, rad/s. Only the starting speed is in km/h, as on the dial.
//
// What is left out, so nobody mistakes this for a design tool: cornering and spinning, suspension movement (weight shifts
// at once), tyre heat and wear, brake fade, the slight loss of grip per kg as a tyre is pressed harder, and the loss of grip
// of a sliding tyre at high speed, which is largest in the wet.
import { AIR_DENSITY, G } from './aero-physics.js?v=1';

// A family hatchback, both wheels of an axle as one. Typical figures, not one maker's.
// front = share of the weight on the front tyres, wb = wheelbase, h = height of the centre of mass,
// rolling = rolling resistance / load; it slows the wheel, so it reaches the road through the tyre's grip like the brakes do,
// radius = rolling radius, inertia = one axle's two wheels, brakes = twist of all the brakes at full push
export const CAR = {
  mass: 1400, front: 0.62, wb: 2.68, h: 0.55, area: 2.2, cd: 0.32, rolling: 0.012, radius: 0.31, inertia: 2, brakes: 5600,
};

// Magic Formula numbers for an ordinary tyre (typical values from MathWorks' Tire-Road Interaction block).
// D is the most grip there is: 1 means the tyre can pull as hard as it is pressed down.
export const ROADS = {
  dry: { name: 'Dry road', B: 10, C: 1.9, D: 1, E: 0.97 },
  wet: { name: 'Wet road', B: 12, C: 2.3, D: 0.82, E: 1 },
  snow: { name: 'Snow', B: 5, C: 2, D: 0.3, E: 1 },
  ice: { name: 'Ice', B: 4, C: 2, D: 0.1, E: 1 },
};

/** Grip (braking force / load) at this slip. slip: 0 = rolling freely, 1 = wheel locked and sliding. */
export function grip({ B, C, D, E }, slip) {
  const x = B * slip;
  return D * Math.sin(C * Math.atan(x - E * (x - Math.atan(x))));
}

/** The slip with the most grip, and how much that is. */
export function bestSlip(road) {
  let best = 0;
  for (let s = 0; s <= 1; s += 0.001) if (grip(road, s) > grip(road, best)) best = s;
  return { slip: best, grip: grip(road, best) };
}

/**
 * Load on each axle and how hard the car slows, for the grip each axle is using. drag = air, N.
 * Slowing down presses the front tyres harder and lifts the rear by the same amount: mass x slowing x h / wb.
 */
export function axleLoads(car, gripF, gripR, drag = 0) {
  const [weight, k] = [car.mass * G, car.h / car.wb];
  const force = (gripF * weight * car.front + gripR * weight * (1 - car.front) + drag) / (1 - k * (gripF - gripR));
  return { front: weight * car.front + k * force, rear: weight * (1 - car.front) - k * force, slowing: force / car.mass };
}

// ABS works each axle's brakes in turns: let go when the wheels start to lock, hold while they catch up, then squeeze again,
// gently, from what the road could just take. Only the first squeeze is quick. It does not know which road it is on: it goes by
// slip and by how fast the wheels slow down, as real systems do. A simple controller with typical limits, not a maker's own.
const ABS = {
  off: 1.5, // m/s, stops working below this
  slip: 0.2, // lets go above this slip...
  early: 0.05, dive: 15, // ...or above this one if the tread is slowing by more than this, m/s2
  caught: 0.05, wait: 0.04, // squeezes again once slip is back under this, or after this many seconds
  letGo: 10, build: 7, // full pushes per second
  gently: 1, // from what the road took last time, build by this share of it per second...
  least: 0.05, // ...or of this much of a full push, so brakes that were let right off come back
};
const DT = 0.001;
const SLOWEST = 0.3; // m/s: the last few cm are worked out in one go
const LONGEST = 120; // s

/**
 * One stop. speed km/h, road = key of ROADS, push 0-1, balance = share of the braking at the front, abs true or false.
 * Returns { stopped, distance, time, heat: { brakes, tyres, air } in joules, samples }.
 * Each sample: { t, x, v, slowing, and per axle [front, rear]: slip, grip, load, wheel (m/s at the
 * tread), twist, easing (ABS is holding the brakes back) }. They are 0.02 s apart, except the last: the moment it stands still.
 */
export function brakeRun({ speed, road, push, balance = 0.84, abs = true }, car = CAR, dt = DT) {
  const surface = ROADS[road];
  const share = [balance, 1 - balance];
  const wanted = share.map((s) => s * push * car.brakes);
  let creep = 0; // a tyre rolls with a trace of slip: just enough grip to beat its rolling resistance
  while (grip(surface, creep) < car.rolling) creep += 1e-4;
  const spin = [0, 0].map(() => ((1 - creep) * speed) / 3.6 / car.radius);
  const twist = [0, 0];
  const phase = ['build', 'build'];
  const took = [Infinity, Infinity]; // twist at which the wheels last began to catch up: what the road can take
  const held = [0, 0]; // s
  const gain = [0, 0]; // how fast the tread speeds up (+) or slows, m/s2
  const heat = { brakes: 0, tyres: 0, air: 0 };
  const samples = [];
  let [v, x, t] = [speed / 3.6, 0, 0];
  const state = () => {
    const slip = spin.map((w) => Math.max(0, Math.min(1, 1 - (w * car.radius) / v)));
    const mu = slip.map((s) => grip(surface, s));
    const drag = 0.5 * AIR_DENSITY * car.cd * car.area * v * v;
    const { front, rear, slowing } = axleLoads(car, ...mu, drag);
    return { slip, mu, drag, load: [front, rear], slowing };
  };
  let s = state();
  for (let i = 0; ; i++) {
    if (i % Math.round(0.02 / dt) === 0) {
      samples.push({ t, x, v, slowing: s.slowing, slip: s.slip, grip: s.mu, load: s.load, wheel: spin.map((w) => w * car.radius), twist: [...twist], easing: phase.map((p) => p !== 'build') });
    }
    if (v <= SLOWEST || t >= LONGEST) break;
    for (const a of [0, 1]) {
      const full = share[a] * car.brakes;
      let rate = ABS.build * full; // the pedal's push takes a moment to build
      if (abs && v > ABS.off) {
        const slip = s.slip[a];
        if (phase[a] !== 'letGo' && gain[a] < 0 && (slip > ABS.slip || (slip > ABS.early && gain[a] < -ABS.dive))) phase[a] = 'letGo';
        else if (phase[a] === 'letGo' && gain[a] > 0) {
          phase[a] = 'hold';
          took[a] = twist[a];
          held[a] = 0;
        } else if (phase[a] === 'hold' && (slip < ABS.caught || (held[a] += dt) > ABS.wait)) phase[a] = 'build';
        if (phase[a] === 'letGo') rate = -ABS.letGo * full;
        else if (phase[a] === 'hold') rate = 0;
        else if (twist[a] >= took[a]) rate = ABS.gently * Math.max(took[a], ABS.least * full);
      } else phase[a] = 'build';
      twist[a] = Math.max(0, Math.min(wanted[a], twist[a] + rate * dt));
      // The road turns the wheel, the brake holds it. The tyre reacts far faster than the car near a stop, so the step
      // looks ahead along the grip curve (a linearised implicit step), which keeps it steady at any speed.
      const net = (s.mu[a] - car.rolling) * s.load[a] * car.radius - twist[a];
      const steep = Math.max(0, (grip(surface, s.slip[a] + 1e-4) - s.mu[a]) / 1e-4) * s.load[a] * car.radius ** 2 / v;
      const before = spin[a];
      spin[a] = Math.max(0, Math.min(v / car.radius, before + (dt * net) / (car.inertia + dt * steep)));
      gain[a] = ((spin[a] - before) * car.radius) / dt;
      heat.brakes += twist[a] * ((before + spin[a]) / 2) * dt;
      const tread = ((before + spin[a]) / 2) * car.radius;
      heat.tyres += s.load[a] * (s.mu[a] * Math.max(0, v - tread) + car.rolling * tread) * dt;
    }
    const next = Math.max(0.01, v - s.slowing * dt);
    const step = ((v + next) / 2) * dt;
    heat.air += s.drag * step;
    x += step;
    v = next;
    t += dt;
    s = state();
  }
  const stopped = v <= SLOWEST;
  if (stopped && s.slowing > 0) {
    x += (v * v) / (2 * s.slowing);
    t += v / s.slowing;
    samples.push({ ...samples[samples.length - 1], t, x, v: 0, slowing: 0, wheel: [0, 0], easing: [false, false] });
  }
  return { stopped, distance: x, time: t, heat, samples };
}

// Automatic emergency braking (AEB), as simple as it can be. Both numbers are our own choice, not any maker's: real systems combine
// several sensors, usually warn the driver first, and their makers rarely publish their exact settings. It waits on purpose, because braking hard for nothing is dangerous too.
export const AEB = {
  check: 0.3, // s to be sure that something is there
  ttc: 1.5, // s, brakes once the time to collision (gap / closing speed) is this short
};
/** Seconds from the cone popping up, gap metres ahead, to the helper braking. */
export const aebDelay = (kmh, gap) => Math.max(AEB.check, gap / (kmh / 3.6) - AEB.ttc);

/** The least time to collision, s, from which tyres alone can stop the car: speed / (2 x best grip x g). */
export const leastWarning = (kmh, road) => kmh / 3.6 / (2 * bestSlip(ROADS[road]).grip * G);

/**
 * The same stop with a delay before it, s, in which the car rolls on at a steady speed. It is rounded to the 0.02 s between samples.
 * Time and distance then count from the moment the cone popped up; delay and rolled (m) say where the brakes went on.
 */
export function withDelay(run, seconds) {
  const n = Math.round(seconds / 0.02);
  const [first] = run.samples;
  const delay = n * 0.02;
  const rolled = first.v * delay;
  const before = Array.from({ length: n }, (_, i) => ({ ...first, t: i * 0.02, x: first.v * i * 0.02, slowing: 0 }));
  const samples = [...before, ...run.samples.map((s) => ({ ...s, t: s.t + delay, x: s.x + rolled }))];
  return { ...run, delay, rolled, distance: run.distance + rolled, time: run.time + delay, samples };
}

/** Speed in m/s when the front of the car is this many metres along, or 0 if it stops first. */
export function speedAt({ samples }, metres) {
  const i = samples.findIndex((s) => s.x >= metres);
  if (i < 1) return i ? 0 : samples[0].v;
  const [a, b] = [samples[i - 1], samples[i]];
  return a.v + ((b.v - a.v) * (metres - a.x)) / (b.x - a.x || 1);
}

/**
 * The Highway Code's typical distances in metres, from its rule of thumb: 1 foot of thinking per mph, and mph x mph / 20 feet of braking.
 * They are for a dry road, and long on purpose: people, tyres and roads are rarely at their best.
 */
export function highwayCode(kmh) {
  const mph = kmh / 1.609344;
  return { thinking: mph * 0.3048, braking: ((mph * mph) / 20) * 0.3048 };
}

const COLUMNS = {
  time_s: (s) => s.t, distance_m: (s) => s.x, speed_m_s: (s) => s.v, slowing_m_s2: (s) => s.slowing,
  front_slip: (s) => s.slip[0], rear_slip: (s) => s.slip[1], front_grip: (s) => s.grip[0], rear_grip: (s) => s.grip[1],
  front_load_N: (s) => s.load[0], rear_load_N: (s) => s.load[1], front_brake_Nm: (s) => s.twist[0], rear_brake_Nm: (s) => s.twist[1],
};
/** The samples of a stop as a table for a spreadsheet, SI units in the headings. */
export const samplesCsv = (samples) => [
  Object.keys(COLUMNS).join(','),
  ...samples.map((s) => Object.values(COLUMNS).map((get) => Number(get(s).toFixed(4))).join(',')),
].join('\n');
