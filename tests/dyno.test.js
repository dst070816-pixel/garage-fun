import { test, ok, near } from './harness.js';
import { PARTS, chargeTemp, engineTorque, knockLimit, mixturePower, pullStep, steadyBoost, turboLag } from '../js/dyno-physics.js';

const { stock, race } = PARTS;

test('dyno: boost makes torque', () => {
  const at = (psi) => engineTorque(stock, { afr: 12.6, timing: 0 }, 4000, psi).torque;
  ok(at(10) > at(0) && at(0) > 0);
});
test('dyno: no fuel means the engine only drags', () => {
  ok(engineTorque(stock, { afr: 12.6, timing: 0 }, 4000, 0, 1, true).torque < 0);
});
test('dyno: a mixture of 12.6 is best', () => {
  near(mixturePower(12.6), 1, 1e-9);
  ok(mixturePower(11) < 1 && mixturePower(14.7) < 1);
});
test('dyno: boost heats the air, a better intercooler cools it', () => {
  ok(chargeTemp(stock, 15) > chargeTemp(stock, 5));
  ok(chargeTemp(race, 15) < chargeTemp(stock, 15));
});
test('dyno: better fuel resists knock', () => {
  ok(knockLimit({ ...stock, octane: 108 }, 4000, 15, 12.5) > knockLimit(stock, 4000, 15, 12.5));
});
test('dyno: a big turbo is slower to wake up', () => {
  ok(turboLag(race, 3000) > turboLag(stock, 3000));
  ok(steadyBoost(race, 15, 2500) < steadyBoost(stock, 15, 2500));
});
test('dyno: engine torque speeds the rollers up', () => {
  const s = pullStep(300, 3000, 4, 0.016);
  ok(s.rpm > 3000 && s.hp > 0);
});
