// Wind tunnel maths for the Aero Load-Scale Rig. Pure maths, no drawing (so it can be tested in node).
// Units: metres, newtons, degrees, except ride heights and spring travel in mm.
// Everything is an "area": force = air pressure q x area. Positive lift area = pushes DOWN.
// x = position along the car: 0 = front axle, 1 = rear axle. A push behind the rear axle therefore
// loads the rear by more than itself and lifts the front, like a see-saw.
export const AIR_DENSITY = 1.225; // kg/m3, 15 C at sea level
export const G = 9.81;

// mass (kg, no driver), front = share of the weight on the front tyres, wb = wheelbase, h = drag height
// ride = static floor height [front, rear] mm, best = floor height with the most suction, stop = bump stops
// body = [front, rear] push areas of the bodywork itself (minus = lift), floor = underfloor suction at its best
// lip = splitter / front wing at 100 %, spring = [min, max, usual] N/mm at each wheel
export const CARS = {
  hatch: {
    name: 'Street Hot Hatch', color: '#ffd23f', roofH: 92, wake: 1,
    mass: 1400, front: 0.62, wb: 2.68, area: 2.2, cd: 0.32, h: 0.55,
    ride: [140, 145], best: 60, stop: 70, body: [0.03, -0.32], floor: 0.06, floorX: 0.5,
    lip: { area: 0.3, x: -0.3, drag: 0.03 },
    wing: { area: 0.26, ar: 5, cl0: 0.25, stall: 15, x: 1.24, h: 1.35 },
    spring: [20, 80, 35],
  },
  gt3: {
    name: 'GT3 Track Coupe', color: '#3a86ff', roofH: 74, wake: 0.6,
    mass: 1300, front: 0.46, wb: 2.6, area: 2.0, cd: 0.37, h: 0.42,
    ride: [60, 80], best: 38, stop: 12, body: [0.06, -0.32], floor: 1.3, floorX: 0.45,
    lip: { area: 1.0, x: -0.3, drag: 0.07 },
    wing: { area: 0.6, ar: 6, cl0: 0.35, stall: 17, x: 1.33, h: 1.15 },
    spring: [60, 300, 160],
  },
  lmp: {
    name: 'Le Mans Prototype', color: '#ff4d4d', roofH: 60, wake: 0.4,
    mass: 1030, front: 0.48, wb: 3.1, area: 1.8, cd: 0.4, h: 0.32,
    ride: [45, 58], best: 30, stop: 10, body: [-0.05, -0.15], floor: 2.75, floorX: 0.47,
    lip: { area: 1.1, x: -0.26, drag: 0.06 },
    wing: { area: 0.6, ar: 6, cl0: 0.5, stall: 19, x: 1.2, h: 0.95 },
    spring: [80, 400, 240],
  },
  formula: {
    name: 'Formula Open-Wheel', color: '#2ec4b6', roofH: 54, wake: 0.8,
    mass: 800, front: 0.46, wb: 3.6, area: 1.5, cd: 0.52, h: 0.35,
    ride: [32, 60], best: 24, stop: 6, body: [0, -0.05], floor: 2.15, floorX: 0.56,
    lip: { area: 1.75, x: -0.24, drag: 0.14 },
    wing: { area: 0.48, ar: 3.2, cl0: 1.0, stall: 25, x: 1.14, h: 0.9 },
    spring: [80, 500, 280],
  },
};

// Rear wing: push grows steadily with angle until the air can no longer follow the wing's underside.
// Past that (stall) the push falls away and the drag jumps.
export function wingCoefficients(wing, deg) {
  const slope = ((2 * Math.PI * wing.ar) / (wing.ar + 2)) * (Math.PI / 180); // real wings lose some push round the tips
  const peak = wing.cl0 + slope * wing.stall;
  const over = Math.max(0, deg - wing.stall);
  const stalled = 1 - Math.exp(-Math.pow(over / 5, 2)); // 0 = smooth air, 1 = fully stalled
  const cl = (over ? peak + slope * 0.25 * over : wing.cl0 + slope * deg) * (1 - 0.45 * stalled);
  const cd = 0.025 + (cl * cl) / (Math.PI * wing.ar * 0.85) + 0.62 * stalled;
  return { cl, cd, stalled };
}

// Ground effect: squeezing air under the car speeds it up and drops its pressure, until the gap is so
// small that the air can't get through any more (it chokes).
export function groundEffect(height, best) {
  const r = Math.pow(Math.max(1, height) / best, height < best ? 1.6 : 1);
  return (2 * r) / (1 + r * r);
}

// car: a CARS entry; set: { kmh, lip 0..1, wingDeg }; ride: [front, rear] floor height in mm
export function aeroForces(car, set, ride) {
  const v = set.kmh / 3.6;
  const q = 0.5 * AIR_DENSITY * v * v;
  const wing = wingCoefficients(car.wing, set.wingDeg);
  const mean = (ride[0] + ride[1]) / 2;
  const suction = groundEffect(mean, car.best);
  const rake = (ride[1] - ride[0]) / 1000 / car.wb; // nose-down lean, slides the suction forwards
  const lipGround = groundEffect(ride[0], car.best);

  const lipDown = car.lip.area * set.lip * lipGround;
  const floorDown = car.floor * suction;
  const wingDown = car.wing.area * wing.cl;
  const bodyDrag = car.cd * car.area + car.lip.drag * set.lip + 0.05 * floorDown;
  const wingDrag = car.wing.area * wing.cd;

  let front = car.body[0];
  let rear = car.body[1];
  for (const [push, x] of [[lipDown, car.lip.x], [floorDown, car.floorX - 6 * rake], [wingDown, car.wing.x]]) {
    front += push * (1 - x);
    rear += push * x;
  }
  // Drag pushes well above the road, so it also tips the car backwards.
  const tip = (bodyDrag * car.h + wingDrag * car.wing.h) / car.wb;
  front -= tip;
  rear += tip;
  const dragArea = bodyDrag + wingDrag;
  const drag = q * dragArea;
  return {
    q, front: q * front, rear: q * rear, drag, cd: dragArea / car.area,
    power: drag * v, // watts needed to push the car through this air
    wing, suction, choked: mean < car.best * 0.8 && car.floor > 0.5,
    lipPush: q * lipDown, floorPush: q * floorDown, wingPush: q * wingDown,
  };
}

// Where the springs want the car to sit with this push on them (two springs per axle).
export function rideTarget(car, forces, springK) {
  return [forces.front, forces.rear].map((f, i) => Math.max(car.stop, car.ride[i] - f / (2 * springK)));
}

// Let the car settle: push squashes the springs, and the new height changes the push.
export function settle(car, set, springK, ride = [...car.ride]) {
  for (let i = 0; i < 400; i++) {
    const want = rideTarget(car, aeroForces(car, set, ride), springK);
    ride = ride.map((r, k) => r + (want[k] - r) * 0.1);
  }
  return { ride, ...aeroForces(car, set, ride) };
}

// Front share of the total push in %, or null when the car isn't being pushed down at all.
export function balance(f) {
  const total = f.front + f.rear;
  return total > 5 ? (100 * f.front) / total : null;
}
