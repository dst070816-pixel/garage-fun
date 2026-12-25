import { test, ok, equal } from './harness.js';
import { converter, createAutomatic } from '../js/auto-transmission.js';

const box = () => createAutomatic({
  topGear: 5, ratios: { R: -3.2, 1: 3.4, 2: 2.1, 3: 1.4, 4: 1, 5: 0.8 },
  finalDrive: () => 3.7, redline: () => 7000, peakTorque: () => 250, torqueAt: () => 230,
});

test('automatic: the converter multiplies twist only when the car is slower than the engine', () => {
  equal(converter(2500, 0, 7000, 200).boost, 2);
  equal(converter(2500, 2500, 7000, 200).boost, 1);
  equal(converter(0, 0, 7000, 200).most, 0);
});
test('automatic: picks first at rest and top gear at speed', () => {
  equal(box().pick(0), 1);
  equal(box().pick(2000), 5);
});
test('automatic: changes up as the car speeds up, one gear at a time', () => {
  const auto = box();
  let gear = 1;
  for (let i = 0; i < 1500; i++) {
    const wheelRpm = i;
    const next = auto.step(0.02, { gear, throttle: 0.5, brake: 0, rpm: Math.max(900, wheelRpm * 3.7), wheelRpm });
    ok(next === gear || next === gear + 1, `jumped from ${gear} to ${next}`);
    gear = next;
  }
  equal(gear, 5);
});
