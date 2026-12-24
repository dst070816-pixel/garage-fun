// The car around the engine: its weight and the air it pushes, for the two engine labs. Pure maths, runs in node.
// Units are the labs' own: wheel rpm, twist at the wheels in Nm.
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const SETTLES_AT = 0.77; // flat out in top gear the air stops the car here, as part of the redline
const ROLLING = 0.14; // tyres and bearings, Nm per wheel rpm

/**
 * A car that suits the engine as it leaves the factory (default boost, redline and final drive).
 * peakTorque = strongest twist (Nm), torqueAt(rpm) = full-throttle twist after friction, topRatio = top gear x final drive.
 */
export function carFor({ peakTorque, torqueAt, redline, topRatio }) {
  const rpm = redline * SETTLES_AT;
  const wheel = rpm / topRatio;
  const spare = torqueAt(rpm) * topRatio - ROLLING * wheel - 15;
  const inertia = clamp(peakTorque * 0.14, 14, 58) + Math.max(0, peakTorque - 414) * 0.03; // strong engines come in heavier cars, but not that much heavier
  return { inertia, air: Math.max(0, spare / wheel ** 2), brakes: inertia * 60 };
}

/** What holds the car back (Nm at the wheels), against the way it rolls. brake = 0-1. */
export function roadDrag(car, wheelRpm, brake) {
  return Math.sign(wheelRpm) * (15 + ROLLING * Math.abs(wheelRpm) + car.air * wheelRpm ** 2 + brake * car.brakes);
}
