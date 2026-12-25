import { test, ok, near } from './harness.js';
import { CARS, aeroForces, balance, groundEffect, settle, wingCoefficients } from '../js/aero-physics.js';

test('aero: twice the speed gives four times the drag', () => {
  const at = (kmh) => aeroForces(CARS.gt3, { kmh, lip: 0.5, wingDeg: 8 }, CARS.gt3.ride).drag;
  near(at(200) / at(100), 4, 1e-9);
});
test('aero: a wing loses push and gains drag past its stall angle', () => {
  for (const { wing } of Object.values(CARS)) {
    const best = wingCoefficients(wing, wing.stall);
    const steep = wingCoefficients(wing, wing.stall + 10);
    ok(steep.cl < best.cl && steep.cd > best.cd);
  }
});
test('aero: ground effect is strongest at its best height', () => {
  near(groundEffect(40, 40), 1, 1e-9);
  ok(groundEffect(20, 40) < 1 && groundEffect(80, 40) < 1);
});
test('aero: every car settles above its bump stops', () => {
  for (const [id, car] of Object.entries(CARS)) {
    const s = settle(car, { kmh: 320, lip: 1, wingDeg: 10 }, car.spring[2]);
    ok(s.ride.every((h) => Number.isFinite(h) && h >= car.stop - 1e-6), id);
  }
});
test('aero: no balance figure for a car that is not pushed down', () => {
  ok(balance({ front: 0, rear: 0 }) === null);
  near(balance({ front: 40, rear: 60 }), 40, 1e-9);
});
