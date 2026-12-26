import { test, ok, near } from './harness.js';
import { G } from '../js/aero-physics.js';
import { AXLE, BIAS, axle, mostPull, pathShare, turnRadius } from '../js/diff-physics.js';
import { ROADS } from '../js/brake-physics.js';

const at = (set) => axle({ gears: 'open', roads: ['dry', 'dry'], steer: 0, hill: 8, speed: 1, ...set });
const every = (check) => {
  for (const gears of ['open', 'lsd', 'locked']) for (const l of Object.keys(ROADS)) for (const r of Object.keys(ROADS)) {
    for (const steer of [-30, 0, 14, 30]) for (const hill of [0, 8, 20]) {
      const set = { gears, roads: [l, r], steer, hill };
      check(at(set), set, JSON.stringify(set));
    }
  }
};

test('differential: left + right is always twice the ring gear', () => every((a, _, name) => near(a.wheels[0] + a.wheels[1], 2, 1e-12, name)));
test('differential: in a 6 m turn the outer wheel goes about 30% faster', () => {
  const steer = (Math.atan(AXLE.wb / 6) * 180) / Math.PI;
  near(turnRadius(steer), 6, 1e-9);
  const [left, right] = pathShare(steer); // to the right, so left is outside
  near(left / right, (6 + 1.55 / 2) / (6 - 1.55 / 2), 1e-9);
  near(left / right, 1.3, 0.01);
  const [l, r] = pathShare(-steer);
  ok(l === right && r === left, 'the same the other way round');
});
test('differential: an open one pulls twice what the slippery wheel can hold', () => {
  near(mostPull('open', [400, 4000]), 800, 1e-9);
  near(mostPull('lsd', [400, 4000]), 400 * (1 + BIAS), 1e-9);
  near(mostPull('lsd', [3000, 4000]), 7000, 1e-9);
  near(mostPull('locked', [400, 4000]), 4400, 1e-9);
});
test('differential: no tyre ever pulls more than it can hold, and a moving car gets the pull it needs', () => every((a, set, name) => {
  if (set.gears === 'locked' && set.steer && a.moves) { ok(a.pulls === null, name); return; }
  ok(a.pulls.every((p, i) => p >= 0 && p <= a.grips[i] + 1e-6), name);
  near(a.pulls[0] + a.pulls[1], a.moves ? a.need : a.most, 1e-6, name);
  if (set.gears === 'open') near(a.pulls[0], a.pulls[1], 1e-6, name);
}));
test('differential: a limited-slip one never pulls more than its ratio allows', () => every((a, set, name) => {
  if (set.gears === 'lsd') ok(Math.max(...a.pulls) <= BIAS * Math.min(...a.pulls) + 1e-6, name);
}));
test('differential: locked wheels slip alike, so the dry side does nearly all the work', () => {
  const [ice, dry] = at({ gears: 'locked', roads: ['ice', 'dry'] }).pulls;
  near(dry / ice, (10 * 1.9) / (4 * 2 * 0.1), 1.5); // the ratio of B x C x D, which is how steeply grip starts to climb with slip
});
test('differential: in a corner the inner wheel of a limited-slip one is pushed harder', () => {
  const [outer, inner] = at({ gears: 'lsd', steer: 20 }).pulls;
  near(inner / outer, BIAS, 1e-9);
});
test('differential: locking never pulls less, and never helps with both wheels on ice', () => {
  every((a, set, name) => ok(a.most <= at({ ...set, gears: 'locked' }).most + 1e-6, name));
  ok(!at({ gears: 'locked', roads: ['ice', 'ice'] }).moves);
});
test('differential: one wheel on ice on the hill the lab starts with', () => {
  const roads = ['ice', 'dry'];
  const open = at({ roads });
  ok(!open.moves && open.wheels[0] === 2 && open.wheels[1] === 0, 'open: the wheel on ice spins, the other stands still');
  ok(at({ roads, gears: 'lsd' }).moves && at({ roads, gears: 'locked' }).moves);
  ok(at({ roads, hill: 0 }).moves, 'on the flat even an open one creeps away');
  near(at({ hill: 0 }).need, AXLE.mass * G * AXLE.rolling, 1e-9);
});
test('differential: only locked wheels scrub, by track / radius', () => {
  const steer = 20;
  near(at({ gears: 'locked', steer }).scrub, AXLE.track / turnRadius(steer), 1e-9);
  ok(at({ steer }).scrub === 0 && at({ gears: 'locked' }).scrub === 0);
});
