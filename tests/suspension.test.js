import { test, ok, near } from './harness.js';
import { LAYOUTS, SuspensionRig, damperForce, solveCorner } from '../js/suspension-physics.js';

const settle = (rig, seconds, input) => { for (let t = 0; t < seconds; t += 0.02) rig.step(0.02, input); };

for (const [type, L] of Object.entries(LAYOUTS)) {
  test(`suspension: ${type} stands still on a flat jack`, () => {
    const rig = new SuspensionRig(type);
    settle(rig, 2, { road: 'bump', speed: 0, manual: 0 });
    near(rig.body.y, 0, 3, 'body height');
    for (const w of rig.wheels) near(w.y, 0, 3, 'wheel height');
  });
  test(`suspension: ${type} survives a pothole`, () => {
    const rig = new SuspensionRig(type);
    settle(rig, 4, { road: 'pothole', speed: 40 });
    ok(rig.wheels.every((w) => Number.isFinite(w.y) && Math.abs(w.y) < 300), 'wheel flew off');
    ok(Number.isFinite(rig.body.y) && Math.abs(rig.body.y) < 300, 'body flew off');
  });
  if (!L.track) {
    test(`suspension: ${type} joints meet at every height`, () => {
      for (const t of [-L.droop, 0, L.bump]) {
        const s = solveCorner(type, t, L.arm);
        near(s.centre[1], t, 0.01, 'wheel centre');
        ok(s.coil.flat().every(Number.isFinite));
      }
    });
  }
}
test('suspension: dampers are firmer when stretching', () => {
  ok(Math.abs(damperForce(-100, 1)) > Math.abs(damperForce(100, 1)));
});
