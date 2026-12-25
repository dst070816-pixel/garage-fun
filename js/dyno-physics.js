// Turbo engine and rolling road maths for ECU & Dyno Tuning. Pure maths, no drawing (runs in node).
// The engine is a 2.0 litre turbo four (86 x 85.9 mm, 9.8:1). Pressures in bar unless a name says PSI,
// temperatures in C, spark in degrees before the piston reaches the top.
export const ENGINE = { bore: 0.086, stroke: 0.0859, cyl: 4, inertia: 0.14 };
export const DISPLACEMENT = (Math.PI / 4) * ENGINE.bore ** 2 * ENGINE.stroke * ENGINE.cyl; // m3
export const PSI_PER_BAR = 14.504;
const AIR = 1.013; // bar outside
const ROOM = 25;

// Parts fitted with each preset. The sliders are the ECU's tune; these are the metal.
// spool = revs where the turbo reaches full boost, flow = most air it can pump (kg/s), cooler = intercooler
// effectiveness, breathe = how well the engine fills at its best revs (peakRpm), octane = fuel (RON),
// valves = revs the valve springs can follow
export const PARTS = {
  stock: { label: 'small turbo, 95 fuel', spool: 2500, flow: 0.2, cooler: 0.6, breathe: 0.93, peakRpm: 4200, octane: 95, valves: 7200 },
  sport: { label: 'small turbo, free-flow pipes, 98 fuel', spool: 2700, flow: 0.24, cooler: 0.65, breathe: 0.97, peakRpm: 4600, octane: 98, valves: 7700 },
  stage2: { label: 'bigger turbo and intercooler, 98 fuel', spool: 3400, flow: 0.33, cooler: 0.75, breathe: 0.99, peakRpm: 5000, octane: 98, valves: 8400 },
  race: { label: 'huge turbo, race cams, race fuel', spool: 4400, flow: 0.5, cooler: 0.82, breathe: 1.04, peakRpm: 6300, octane: 108, valves: 9600 },
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// How full each cylinder gets. Best near peakRpm; past the valve springs' limit the valves bounce and it collapses.
export function filling(parts, rpm) {
  const off = (rpm - parts.peakRpm) / (rpm > parts.peakRpm ? 5600 : 5200);
  const bounce = clamp((rpm - parts.valves) / 900, 0, 1);
  return parts.breathe * (1 - 0.42 * off * off) * (1 - 0.6 * bounce);
}

// Squeezing air heats it (that is why there is an intercooler).
export function chargeTemp(parts, boostPsi) {
  const ratio = 1 + Math.max(0, boostPsi) / PSI_PER_BAR / AIR;
  const heated = (ROOM + 273) * ((ratio ** 0.286 - 1) / 0.72);
  return ROOM + 8 + heated * (1 - parts.cooler);
}

export function airFlow(parts, rpm, boostPsi, throttle = 1) {
  const pressure = (AIR + boostPsi / PSI_PER_BAR) * (0.28 + 0.72 * throttle) * 1e5;
  const density = pressure / (287 * (chargeTemp(parts, boostPsi) + 273));
  return filling(parts, rpm) * density * DISPLACEMENT * (rpm / 120); // kg/s, one fill every two turns
}

// The boost the turbo could hold here if you waited for it: little at low revs (not enough exhaust to spin it),
// what you asked for in the middle, and less again when the turbo is pumping all the air it can.
export function steadyBoost(parts, wantPsi, rpm, throttle = 1) {
  const spin = clamp((rpm - parts.spool * 0.45) / (parts.spool * 0.55), 0, 1);
  let boost = wantPsi * spin * spin * (3 - 2 * spin) * throttle ** 1.5;
  for (let i = 0; i < 3; i++) {
    const flow = airFlow(parts, rpm, boost, throttle);
    if (flow > parts.flow) boost = Math.max(0, (boost + 14.7) * (parts.flow / flow) - 14.7);
  }
  return boost;
}
// Turbo lag: a bigger turbo at lower revs takes longer to speed up. Seconds.
export const turboLag = (parts, rpm) => clamp(0.28 * (parts.spool / 2500) * (3500 / Math.max(1200, rpm)), 0.12, 1.2);

// ---- spark ----
// The ECU's base map: earlier with revs, about 2 degrees later for every 0.2 bar of boost.
export const mapSpark = (rpm, psi) => 10 + 20 * clamp((rpm - 900) / 4600, 0, 1) - psi * 0.6;
// The spark that would make the most torque. Dense boosted mixture burns quicker, so it needs less.
export const bestSpark = (rpm, psi) => 14 + 20 * clamp((rpm - 900) / 4600, 0, 1) - psi * 0.3;
// The earliest spark before the last of the mixture goes off by itself.
export function knockLimit(parts, rpm, psi, afr) {
  return mapSpark(rpm, psi) + 5
    + (parts.octane - 95) * 0.9 // better fuel resists knock
    - Math.max(0, chargeTemp(parts, psi) - 40) * 0.25 // hot air makes it worse
    + clamp((12.5 - afr) * 1.6, -6, 2.5) // extra fuel cools the mixture
    + 2 * clamp((rpm - 4500) / 3000, 0, 1) // at high revs there is less time for it to happen
    + 6 * clamp(1 - psi / 8, 0, 1); // little boost, little squeeze
}

// Power for a given mixture, 1 = best (about 12.6:1).
export function mixturePower(afr) {
  const d = afr - 12.6;
  return 1 - (d < 0 ? 0.026 : 0.0125) * d * d;
}

// Rubbing and pumping losses, as a pressure on the pistons (bar). Grows with piston speed.
export function friction(rpm, throttle = 1) {
  const speed = (2 * ENGINE.stroke * rpm) / 60;
  return 0.75 + 0.09 * speed + 0.0009 * speed * speed + 0.7 * (1 - throttle);
}
const barToNm = (bar) => (bar * 1e5 * DISPLACEMENT) / (4 * Math.PI);

// tune: { afr, timing }. Returns crank torque in Nm and what the engine is up to.
export function engineTorque(parts, tune, rpm, psi, throttle = 1, fuelCut = false) {
  const flow = airFlow(parts, rpm, psi, throttle);
  const limit = knockLimit(parts, rpm, psi, tune.afr);
  const asked = mapSpark(rpm, psi) + tune.timing;
  const over = throttle > 0.5 ? asked - limit : -9;
  // The knock sensor hears it and the ECU quickly makes the spark later, which costs power.
  const spark = over > 0 ? limit - 2 - Math.min(8, over) : asked;
  const miss = bestSpark(rpm, psi) - spark;
  const timing = Math.max(0.5, 1 - 0.0006 * miss * miss);
  const airPerCycle = flow / (rpm / 120);
  const gas = (airPerCycle * (44e6 / 14.7) * 0.385) / DISPLACEMENT / 1e5; // bar
  const push = fuelCut ? 0 : gas * mixturePower(tune.afr) * timing;
  return { torque: barToNm(push - friction(rpm, throttle)), flow, spark, limit, over };
}

/** Mechanical horsepower (745.7 W) from Nm and rpm. */
export const hpFrom = (nm, rpm) => (nm * rpm) / 7121;

// Worst case over a whole pull, so the health light works before you run one.
export function tuneHealth(parts, tune) {
  let over = -99;
  let at = 0;
  let hot = false;
  for (let rpm = 2000; rpm <= tune.redline; rpm += 250) {
    const psi = steadyBoost(parts, tune.maxBoost, rpm);
    const e = engineTorque(parts, tune, rpm, psi);
    if (e.over > over) { over = e.over; at = rpm; }
    if (psi > 7 && tune.afr > 13.6) hot = true;
  }
  return { over, at, hot, bounce: tune.redline > parts.valves + 100, rich: tune.afr < 11.2 };
}

// ---- rolling road ----
export const DYNO = {
  drums: 900, // kg the car feels when it spins the drums up (typical size, not one make's figure)
  wheels: 45, // kg equivalent of the car's own wheels, tyres and shafts
  tyre: 0.32, // m
  grip: 0.87, // share of the engine's power that gets through gearbox, axle and tyres
};
// One time step with the clutch home. total = gear x final drive. Returns the new engine revs and what the
// dyno reads: it only knows how fast its heavy drums are speeding up.
export function pullStep(torque, rpm, total, dt) {
  const reach = total / DYNO.tyre; // road speed (m/s) x reach = engine speed (rad/s)
  const mass = DYNO.drums + DYNO.wheels + ENGINE.inertia * reach * reach;
  const push = torque * reach * (torque > 0 ? DYNO.grip : 1);
  const accel = push / mass;
  const speed = ((rpm * Math.PI) / 30) / reach;
  const watts = DYNO.drums * accel * speed;
  return { rpm: rpm + (accel * dt * reach * 30) / Math.PI, hp: watts / 745.7, tq: watts / ((rpm * Math.PI) / 30) };
}
