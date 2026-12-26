// The driven axle of a car with a differential, for the Drivetrain Lab. Pure maths, no page; tested in tests/diff.test.js.
// Units: metres, seconds, kg, newtons, m/s. Wheels are always [left, right].
//
// What is left out: friction inside the gears, the drag of a limited-slip unit in a corner, sideways grip, weight moving from wheel to wheel, and the
// pull lost when locked wheels scrub. Speeds are walking pace, where all but the last are small. Also left out, at any speed: on a slope more of
// the weight sits on the back axle, which would give this car up to about 8% more grip on the steepest hill here.
import { G } from './aero-physics.js?v=1';
import { ROADS, bestSlip, grip } from './brake-physics.js?v=2';

// A rear-wheel-drive family car. Typical figures, not one maker's. rear = share of the weight on the driven axle,
// track = distance between the two wheels, wb = wheelbase, rolling = rolling resistance / load
export const AXLE = { mass: 1500, rear: 0.5, track: 1.55, wb: 2.7, radius: 0.31, rolling: 0.012 };

// Torque bias ratio: how many times harder a limited-slip unit can turn the wheel that grips than the one that slips.
// 3 is our own estimate of a typical figure; roughly 1.5 to 5 seems usual, but we have no source for that range.
// A constant ratio is right for the geared kind, and for plates pressed by ramps, without springs that press them all the time (preload).
export const BIAS = 3;

/** Radius of the circle that the middle of the driven axle follows. steer = front wheel angle in degrees, right is positive, and so is the radius. */
export const turnRadius = (steer) => (steer ? AXLE.wb / Math.tan((steer * Math.PI) / 180) : Infinity);

/** Metres each wheel must cover for every metre the middle of the axle covers. */
export function pathShare(steer) {
  const k = AXLE.track / 2 / turnRadius(steer);
  return [1 + k, 1 - k];
}

/** The most pull (N) the axle can pass on. grips = the most each tyre can hold, N; gears = 'open', 'lsd' or 'locked'. */
export function mostPull(gears, grips) {
  const low = Math.min(...grips);
  const both = grips[0] + grips[1];
  if (gears === 'open') return 2 * low; // it always turns both wheels equally hard
  if (gears === 'lsd') return Math.min(both, (1 + BIAS) * low);
  return both;
}

/** Pull at each tyre (N) when both turn at the same speed on a straight road: they slip alike, so the road with more grip takes most of it. */
function sameSlip(roads, grips, used) {
  const best = roads.map((r) => bestSlip(ROADS[r]));
  const at = (slip) => roads.map((r, i) => (grips[i] * grip(ROADS[r], Math.min(slip, best[i].slip))) / best[i].grip);
  let [lo, hi] = [0, 1];
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    const [l, r] = at(mid);
    if (l + r < used) lo = mid; else hi = mid;
  }
  return at(hi);
}

/**
 * What the axle does. roads = keys of ROADS for [left, right], hill = slope in % (metres up per 100 along), speed = of the ring gear, as m/s at the tyre.
 * Returns { grips, most, need (N), moves, pulls (N at each tyre, or null when locked wheels
 * scrub in a corner: one tyre then pushes and the other drags, which this does not work out), wheels (m/s at each tread), ground (m/s of road under each wheel),
 * scrub (metres the two tyres must slide between them for every metre driven) }.
 */
export function axle({ gears, roads, steer, hill, speed }) {
  const slope = Math.atan(hill / 100);
  const weight = AXLE.mass * G;
  const grips = roads.map((r) => ((weight * AXLE.rear * Math.cos(slope)) / 2) * bestSlip(ROADS[r]).grip);
  const most = mostPull(gears, grips);
  // rolling resistance is counted as pull the tyres must find; on a driven wheel the shaft beats it directly, so this is a little too high (safe side)
  const need = weight * (Math.sin(slope) + AXLE.rolling * Math.cos(slope));
  const moves = most >= need;
  const slippery = grips[0] <= grips[1] ? 0 : 1;
  const used = Math.min(moves ? need : most, most);
  let pulls = [used / 2, used / 2]; // open: always equal
  if (!moves && gears !== 'open') {
    pulls[slippery] = grips[slippery];
    pulls[1 - slippery] = used - grips[slippery];
  } else if (gears === 'locked') pulls = steer ? null : sameSlip(roads, grips, used);
  else if (gears === 'lsd' && steer) { // under power the plates push the slower, inner wheel harder, as far as each tyre can hold
    const inner = steer > 0 ? 1 : 0;
    pulls[inner] = Math.min(grips[inner], Math.max(used - grips[1 - inner], (used * BIAS) / (1 + BIAS)));
    pulls[1 - inner] = used - pulls[inner];
  } else if (gears === 'lsd') { // straight on it holds both wheels together, until one side needs more than BIAS times the other
    pulls = sameSlip(roads, grips, used);
    const low = Math.max(pulls[slippery], used / (1 + BIAS));
    pulls[slippery] = low;
    pulls[1 - slippery] = used - low;
  }

  const share = pathShare(steer);
  const ground = moves ? share.map((s) => s * speed) : [0, 0];
  let wheels = [speed, speed]; // locked together, or both slipping alike
  if (gears !== 'locked') {
    if (moves) wheels = ground;
    else if (grips[0] !== grips[1]) wheels = [0, 1].map((i) => (i === slippery ? 2 * speed : 0));
  }
  const scrub = gears === 'locked' && moves ? Math.abs(share[0] - share[1]) : 0;
  return { grips, most, need, moves, pulls, wheels, ground, scrub };
}

export const rpm = (speed) => (speed / (2 * Math.PI * AXLE.radius)) * 60;
