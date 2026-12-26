// How far an electric car gets on its battery, for the Battery Trip Lab. Pure maths, no page; tested in tests/battery.test.js.
// Units: metres, seconds, kg, newtons, watts, joules, m/s, unless a name says otherwise (km/h, km, kWh, C).
//
// What is left out: speeding up and slowing down in traffic, corners, wet or snowy roads, tyres that roll less easily when cold, a battery that gives
// less and charges more slowly when cold, ageing, and efficiency that changes with load. All but the last shorten a real trip.
import { G } from './aero-physics.js?v=1';

// A family electric hatchback with a driver. Our estimates of typical figures, not one maker's.
// rolling = rolling resistance / load, out = share of the energy sent to the motor that reaches the wheels (inverter, motor, gears),
// back = share of the braking energy that gets back into the battery, electronics = computers, lights and screens
export const EV = { mass: 1800, area: 2.3, cd: 0.28, rolling: 0.01, out: 0.88, back: 0.75, electronics: 300, battery: 60 };
export const KWH = 3.6e6; // J
export const SLOPE = 0.05; // the mountain road: metres up for each metre of road

/** kg/m3 at sea level. Cold air is thicker. */
export const airDensity = (temp) => 353 / (temp + 273.15);

/** Watts to keep the cabin comfortable. Straight lines through typical figures: about 3.3 kW at -10 C, nothing at 20 to 24, 0.9 kW at 35. */
export const climate = (temp) => 110 * Math.max(0, 20 - temp) + 80 * Math.max(0, temp - 24);

/**
 * Where the power goes at a steady speed, all in watts. speed and wind in km/h (wind against the car is positive), temp in C, slope = metres up per metre of
 * road, regen = catch energy when the road pushes the car. battery is what leaves the battery; below 0 it is filling up.
 * battery = air + tyres + hill + losses + cabin + electronics, always.
 */
export function power({ speed, temp, wind, regen = true }, slope = 0) {
  const v = speed / 3.6;
  const past = v + wind / 3.6; // speed of the air past the car
  const air = 0.5 * airDensity(temp) * EV.cd * EV.area * past * Math.abs(past) * v;
  const tyres = EV.mass * G * EV.rolling * Math.sqrt(1 - slope * slope) * v;
  const hill = EV.mass * G * slope * v;
  const wheels = air + tyres + hill;
  const drive = wheels >= 0 ? wheels / EV.out : regen ? wheels * EV.back : 0;
  const [cabin, electronics] = [climate(temp), EV.electronics];
  return { air, tyres, hill, losses: drive - wheels, cabin, electronics, battery: drive + cabin + electronics };
}

/** Wh for each km on a flat road. */
export const perKm = (set) => power(set).battery / set.speed;
/** km on a flat road from this many kWh. */
export const range = (set, kwh = EV.battery) => (kwh * 1000) / perKm(set);

/** The steady speed (km/h, 10 to 130) that goes furthest on a flat road. Slower is worse: the heater and electronics run for longer. */
export function bestSpeed(set) {
  let best = 10;
  for (let speed = 10; speed <= 130; speed++) if (perKm({ ...set, speed }) < perKm({ ...set, speed: best })) best = speed;
  return best;
}

/** The road as pieces [{ to (m), slope }]: flat, up, down, flat. distance in km, mountain = metres high, in the middle. */
export function road({ distance, mountain }) {
  const [end, side] = [distance * 1000, mountain / SLOPE];
  if (!mountain) return [{ to: end, slope: 0 }];
  return [{ to: end / 2 - side, slope: 0 }, { to: end / 2, slope: SLOPE }, { to: end / 2 + side, slope: -SLOPE }, { to: end, slope: 0 }];
}
/** Height of the road in metres, x metres along. */
export const heightAt = ({ distance, mountain }, x) => Math.max(0, mountain - Math.abs(x - distance * 500) * SLOPE);

const PLACES = ['air', 'tyres', 'hill', 'losses', 'cabin', 'electronics'];
/** charge in %. used says where the energy went, J; caught is what braking put back. */
export const newTrip = ({ charge }) => ({ x: 0, time: 0, energy: (charge / 100) * EV.battery * KWH, caught: 0, slope: 0, end: null, used: Object.fromEntries(PLACES.map((p) => [p, 0])) });

/**
 * Drives on for this many seconds with these settings, which may change between calls. trip.end becomes 'there' or 'empty'.
 * It goes from one change to the next (slope, empty battery, arrival) in one step, so the answer does not depend on how often it is called.
 */
export function drive(trip, set, seconds) {
  const pieces = road(set);
  let left = seconds;
  while (left > 0 && !trip.end) {
    const piece = pieces.find((p) => p.to > trip.x + 1e-6);
    if (!piece) { trip.end = 'there'; break; }
    trip.slope = piece.slope;
    const p = power(set, piece.slope);
    const v = set.speed / 3.6;
    const toNext = (piece.to - trip.x) / v;
    const toEmpty = p.battery > 0 ? trip.energy / p.battery : Infinity;
    const dt = Math.min(left, toNext, toEmpty);
    trip.x = dt === toNext ? piece.to : trip.x + v * dt;
    trip.time += dt;
    trip.energy = dt === toEmpty ? 0 : Math.max(0, trip.energy - p.battery * dt); // exactly 0: rounding must not leave a crumb
    for (const place of PLACES) trip.used[place] += p[place] * dt;
    if (set.regen && p.air + p.tyres + p.hill < 0) trip.caught -= (p.air + p.tyres + p.hill) * EV.back * dt;
    left -= dt;
    if (trip.x >= set.distance * 1000 - 1e-6) trip.end = 'there';
    else if (dt === toEmpty) trip.end = 'empty';
  }
  return trip;
}
