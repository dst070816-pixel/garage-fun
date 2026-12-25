import { test, ok, equal, near } from './harness.js';
import { CAMS, CYCLE, buildEngine, burnFraction, camLobe, sparkAdvance, valveLift, wristDistance } from '../js/engine-physics.js';
import { carFor, roadDrag } from '../js/road-load.js';

test('engine: the piston travels exactly one stroke', () => {
  const [r, rod] = [43, 150];
  near(wristDistance(0, r, rod) - wristDistance(Math.PI, r, rod), 2 * r, 1e-9);
});
test('engine: an inline four fires every 180 degrees', () => {
  const eng = buildEngine({ bore: 86, stroke: 86, vAngle: 0, rows: [[0, 0, [1, 2, 3, 4]]], order: [1, 3, 4, 2] });
  equal(eng.byFire.map((c) => c.n).join(), '1,3,4,2');
  eng.byFire.forEach((c, i) => near(c.fire, (i * CYCLE) / 4, 1e-9));
});
test('engine: valves reach full lift, and are shut on the power stroke', () => {
  for (const cam of Object.values(CAMS)) {
    for (const kind of ['in', 'ex']) {
      const lobe = camLobe(cam, kind);
      near(valveLift(lobe.peak, lobe), cam.lift, 1e-9);
      equal(valveLift(Math.PI / 4, lobe), 0);
    }
  }
});
test('engine: spark comes earlier with revs and later with boost', () => {
  ok(sparkAdvance(4000) > sparkAdvance(1000));
  ok(sparkAdvance(4000, 15) < sparkAdvance(4000));
});
test('engine: the mixture burns from nothing to all of it', () => {
  const advance = sparkAdvance(3000);
  near(burnFraction(CYCLE - advance, advance), 0, 1e-6);
  ok(burnFraction(Math.PI / 2, advance) > 0.98);
});
test('road load: brakes and air both hold the car back', () => {
  const car = carFor({ peakTorque: 200, torqueAt: () => 180, redline: 7000, topRatio: 3 });
  ok(roadDrag(car, 1000, 0) > roadDrag(car, 200, 0));
  ok(roadDrag(car, 200, 1) > roadDrag(car, 200, 0));
  ok(roadDrag(car, -200, 0) < 0, 'drag must oppose rolling backwards');
});
