import { test, ok, near } from './harness.js';
import { G } from '../js/aero-physics.js';
import { AEB, CAR, ROADS, aebDelay, axleLoads, bestSlip, brakeRun, grip, highwayCode, leastWarning, samplesCsv, speedAt, withDelay } from '../js/brake-physics.js';
import { readSetup, writeSetup } from '../js/setup-link.js';

const stop = (set, car, dt) => brakeRun({ speed: 100, road: 'dry', push: 1, ...set }, car, dt);

test('brakes: a rolling tyre has no braking grip, and a locked one has less than the best', () => {
  for (const road of Object.values(ROADS)) {
    near(grip(road, 0), 0, 1e-12);
    const best = bestSlip(road);
    near(best.grip, road.D, 1e-4, road.name);
    ok(best.slip > 0.05 && best.slip < 0.45 && grip(road, 1) < best.grip, road.name);
  }
});
test('brakes: weight moves to the front, and none of it is lost', () => {
  const still = axleLoads(CAR, 0, 0);
  const hard = axleLoads(CAR, 0.9, 0.9);
  near(still.front, CAR.mass * G * CAR.front, 1e-6);
  near(hard.front + hard.rear, CAR.mass * G, 1e-6);
  near(hard.slowing, 0.9 * G, 1e-9);
  near(hard.front - still.front, (CAR.mass * hard.slowing * CAR.h) / CAR.wb, 1e-6);
});
test('brakes: locked wheels stop in v^2 / (2 x grip x g)', () => {
  const slab = { ...CAR, cd: 0, rolling: 0, brakes: 60000, inertia: 0.5 }; // locks at once, no air
  near(stop({ road: 'wet', abs: false }, slab).distance, (100 / 3.6) ** 2 / (2 * G * grip(ROADS.wet, 1)), 0.6);
});
test('brakes: all the energy of the moving car turns into heat', () => {
  const v = 100 / 3.6;
  const energy = 0.5 * CAR.mass * v * v + CAR.inertia * (v / CAR.radius) ** 2; // the car, and four turning wheels
  for (const road of Object.keys(ROADS)) {
    for (const abs of [true, false]) {
      const { heat } = stop({ road, abs });
      near(heat.brakes + heat.tyres + heat.air, energy, energy * 0.01, `${road} abs ${abs}`);
    }
  }
});
test('brakes: finer time steps give the same stop', () => {
  for (const road of Object.keys(ROADS)) {
    const usual = stop({ road }).distance;
    near(stop({ road }, CAR, 0.00025).distance, usual, usual * 0.02, road);
  }
});
test('brakes: ABS keeps the wheels turning, and stops much sooner on a wet road', () => {
  for (const road of Object.keys(ROADS)) {
    const moving = stop({ road }).samples.filter((s) => s.v > 3);
    ok(moving.every((s) => Math.max(...s.slip) < 0.6), `${road}: a wheel locked with ABS on`);
    ok(stop({ road, abs: false }).samples.some((s) => s.slip[0] > 0.99), `${road}: nothing locked without ABS`);
    ok(stop({ road }).distance > 0.99 * brakeRunBest(road), `${road}: better than the tyres allow`);
  }
  ok(stop({ road: 'wet' }).distance < 0.9 * stop({ road: 'wet', abs: false }).distance);
});
// the shortest stop these tyres could make, with the air helping as much as it does at the start, from first to last
function brakeRunBest(road) {
  const v = 100 / 3.6;
  const drag = 0.5 * 1.225 * CAR.cd * CAR.area * v * v;
  return (v * v) / (2 * (ROADS[road].D * G + drag / CAR.mass));
}
test('brakes: too much braking at the back locks the rear wheels first', () => {
  const firstLock = (balance, axle) => stop({ balance, push: 0.75, abs: false }).samples.find((s) => s.slip[axle] > 0.99)?.t ?? Infinity;
  ok(firstLock(0.5, 1) < firstLock(0.5, 0));
  ok(firstLock(0.95, 0) < firstLock(0.95, 1));
});
test('brakes: the usual balance locks the front first on every road, so the car would slide straight on', () => {
  for (const road of Object.keys(ROADS)) for (let push = 0.1; push <= 1; push += 0.02) {
    const first = brakeRun({ speed: 80, road, push, abs: false }).samples.find((s) => s.v > 2 && Math.max(...s.slip) > 0.9);
    ok(!first || first.slip[0] >= first.slip[1], `${road} at ${Math.round(push * 100)}%`);
  }
});
test('brakes: nothing locks and the ABS light goes out by the end, at any speed on the dial', () => {
  for (const road of Object.keys(ROADS)) for (let speed = 20; speed <= 130; speed += 5) {
    const { samples } = brakeRun({ speed, road, push: 1 });
    ok(samples.every((s) => s.v <= 2 || Math.max(...s.slip) < 0.9), `${road} ${speed}: locked with ABS on`);
    ok(samples.every((s) => s.v > 1.45 || !s.easing.some(Boolean)), `${road} ${speed}: the light stayed on`);
  }
});
test('brakes: every setting gives a sensible stop', () => {
  for (const road of Object.keys(ROADS)) {
    for (const speed of [10, 90, 200]) {
      for (const push of [0.05, 0.5, 1]) {
        for (const balance of [0, 0.5, 1]) {
          for (const abs of [true, false]) {
            const r = brakeRun({ speed, road, push, balance, abs });
            const name = `${road} ${speed} ${push} ${balance} ${abs}`;
            ok(r.stopped && Number.isFinite(r.distance) && r.distance > 0, name);
            ok(r.samples.every((s, i) => !i || (s.x >= r.samples[i - 1].x && s.v <= r.samples[i - 1].v)), `${name}: rolls back or speeds up`);
            ok(r.samples.every((s) => Math.min(...s.load) > 0), `${name}: a tyre left the road`);
          }
        }
      }
    }
  }
});
test('brakes: the Highway Code rule gives the distances in its table', () => {
  for (const [mph, thinking, braking] of [[20, 6, 6], [30, 9, 14], [40, 12, 24], [50, 15, 38], [60, 18, 55], [70, 21, 75]]) {
    const got = highwayCode(mph * 1.609344);
    near(got.thinking, thinking, 0.5, `${mph} mph thinking`);
    near(got.braking, braking, 0.5, `${mph} mph braking`);
  }
});
test('watch out: thinking adds speed x time, and changes nothing else', () => {
  const plain = stop();
  const late = withDelay(plain, 1.5);
  near(late.rolled, (100 / 3.6) * 1.5, 1e-9);
  near(late.distance - plain.distance, late.rolled, 1e-9);
  near(late.time - plain.time, 1.5, 1e-9);
  ok(late.samples.every((s, i, all) => !i || (s.t > all[i - 1].t && s.x >= all[i - 1].x && s.v <= all[i - 1].v + 1e-9)), 'time and distance only go up');
  ok(late.samples.slice(0, -1).every((s, i) => Math.abs(s.t - i * 0.02) < 1e-6), 'samples stay 0.02 s apart');
  ok(withDelay(plain, 0).distance === plain.distance);
});
test('watch out: the helper brakes when time to collision is short, but always checks first', () => {
  near(aebDelay(72, 60), 60 / 20 - AEB.ttc, 1e-9);
  near(aebDelay(72, 10), AEB.check, 1e-9);
});
test('watch out: our helper, which waits until 1.5 s are left, stops in time on a dry road but never on ice', () => {
  const helper = (road, speed, gap) => withDelay(brakeRun({ speed, road, push: 1 }), aebDelay(speed, gap)).distance;
  ok(helper('dry', 80, 60) < 60);
  for (let speed = 20; speed <= 130; speed += 5) for (const gap of [5, 60, 400]) ok(helper('ice', speed, gap) > gap, `${speed} km/h, ${gap} m`);
});
test('watch out: least warning is the time to collision that just fits an ideal stop', () => {
  const v = 80 / 3.6;
  near(leastWarning(80, 'dry') * v, (v * v) / (2 * G * bestSlip(ROADS.dry).grip), 1e-9);
});
test('watch out: speed at the cone', () => {
  const run = withDelay(stop(), 1);
  near(speedAt(run, 5), 100 / 3.6, 1e-9);
  near(speedAt(run, 0), 100 / 3.6, 1e-9);
  ok(speedAt(run, run.distance + 1) === 0 && speedAt(run, run.distance - 5) > 0);
});
test('brakes: the data file has a number in every cell', () => {
  const { samples } = stop();
  const [head, ...rows] = samplesCsv(samples).split('\n').map((r) => r.split(','));
  ok(rows.length === samples.length && head[1] === 'distance_m');
  ok(rows.every((r) => r.length === head.length && r.every((c) => c !== '' && Number.isFinite(Number(c)))));
});
test('links: a setup survives the trip', () => {
  const setup = { road: 'ice', speed: 65, push: 42, balance: 71, cone: 120, abs: 'off', who: 'tinker', think: 150 };
  ok(JSON.stringify(readSetup(writeSetup('brake-lab', setup))) === JSON.stringify({ id: 'brake-lab', setup }));
});
test('links: anything we did not write is ignored', () => {
  for (const bad of ['', '#', '#menu', '#wind-tunnel?speed=80', '#constructor?a=1', '#__proto__?speed=80']) ok(readSetup(bad) === null, bad);
  const only = (query) => JSON.stringify(readSetup(`#brake-lab?${query}`).setup);
  for (const bad of ['speed=999', 'speed=-5', 'speed=1e2', 'speed=<b>', 'road=lava', 'road=%3Cscript%3E', 'abs=maybe', 'name=sam', 'toString=1', '__proto__=1', 'speed', '=', '&&&']) ok(only(bad) === '{}', bad);
  ok(only('speed=83&road=wet&x=1') === '{"speed":85,"road":"wet"}', 'keeps the good parts and lands on a slider step');
});
