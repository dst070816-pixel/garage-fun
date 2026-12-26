import { test, ok, near } from './harness.js';
import { G } from '../js/aero-physics.js';
import { EV, KWH, SLOPE, airDensity, bestSpeed, climate, drive, heightAt, newTrip, perKm, power, range, road } from '../js/battery-physics.js';

const usual = { speed: 100, temp: 15, wind: 0, mountain: 0, distance: 300, charge: 100, regen: true };
const go = (set) => { const s = { ...usual, ...set }; return drive(newTrip(s), s, 1e7); };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

test('battery: air at 15 C is the usual 1.225 kg/m3, and colder air is thicker', () => {
  near(airDensity(15), 1.225, 0.001);
  ok(airDensity(-10) > airDensity(15));
});
test('battery: every watt that leaves the battery goes somewhere', () => {
  for (const speed of [20, 80, 130]) for (const temp of [-15, 20, 35]) for (const wind of [-40, 0, 60]) for (const slope of [-SLOPE, 0, SLOPE]) for (const regen of [true, false]) {
    const p = power({ speed, temp, wind, regen }, slope);
    near(p.air + p.tyres + p.hill + p.losses + p.cabin + p.electronics, p.battery, 1e-6);
    ok(p.losses >= -1e-9, 'nothing is for free');
  }
});
test('battery: twice the speed is four times the push of the air, and eight times the power', () => {
  const at = (speed) => power({ ...usual, speed }).air;
  near(at(100) / at(50), 8, 1e-9);
});
test('battery: use and range are like a real family electric car', () => {
  ok(perKm({ ...usual, speed: 110, temp: 20 }) > 150 && perKm({ ...usual, speed: 110, temp: 20 }) < 200, `${perKm({ ...usual, speed: 110, temp: 20 })} Wh/km`);
  ok(range({ ...usual, speed: 50 }) > 1.6 * range({ ...usual, speed: 110 }));
});
// Geotab, from real cars: furthest at about 31 km/h at 20 C and 60 km/h at 0 C. Ours should be in the same area, not equal.
test('battery: the best speed is slow, and higher when it is cold', () => {
  const [warm, cold] = [bestSpeed({ ...usual, temp: 20 }), bestSpeed({ ...usual, temp: 0 })];
  near(warm, 31, 8);
  near(cold, 60, 12);
  ok(climate(22) === 0 && climate(-10) > climate(0));
});
test('battery: a trip on the flat uses use per km x distance', () => {
  const trip = go({});
  ok(trip.end === 'there');
  near(trip.x, 300000, 1e-6);
  near(trip.time, 3 * 3600, 1e-3);
  near(EV.battery * KWH - trip.energy, perKm(usual) * 300 * 3600, 1);
  near(sum(trip.used), EV.battery * KWH - trip.energy, 1);
});
test('battery: an empty battery stops the car, exactly where the range says', () => {
  const trip = go({ charge: 20 });
  ok(trip.end === 'empty' && trip.energy === 0);
  near(trip.x / 1000, range(usual, EV.battery * 0.2), 0.001);
});
test('battery: empty means exactly nothing left, at any setting', () => {
  for (let speed = 20; speed <= 130; speed += 5) for (let charge = 20; charge <= 100; charge += 5) for (const temp of [-15, 3, 20, 35]) {
    const trip = go({ speed, charge, temp, distance: 500 });
    ok(trip.end !== 'empty' || trip.energy === 0, `${speed} km/h, ${charge}%, ${temp} C leaves ${trip.energy} J`);
  }
});
test('battery: many small steps give the same trip as one big one', () => {
  const set = { ...usual, mountain: 1200, temp: -5, wind: 20 };
  const steps = newTrip(set);
  while (!steps.end) drive(steps, set, 7.3);
  const once = go(set);
  near(steps.energy, once.energy, 100);
  near(steps.time, once.time, 1e-3);
});
test('battery: a mountain costs energy, and catching some on the way down gives part of it back', () => {
  const [flat, caught, lost] = [go({}), go({ mountain: 1500 }), go({ mountain: 1500, regen: false })];
  ok(flat.energy > caught.energy && caught.energy > lost.energy);
  ok(caught.caught > 0 && lost.caught === 0 && caught.caught < EV.mass * G * 1500, 'never more than it took to climb');
  near(caught.energy - lost.energy, caught.caught, 1);
  near(caught.used.hill, 0, 1, 'up and down cancel out');
});
test('battery: the road is as long as it says and the mountain as high', () => {
  for (const mountain of [0, 700, 1500]) for (const distance of [100, 500]) {
    const set = { mountain, distance };
    const pieces = road(set);
    ok(pieces.at(-1).to === distance * 1000 && pieces.every((p, i) => p.to > (pieces[i - 1]?.to ?? 0)));
    near(heightAt(set, distance * 500), mountain, 1e-9);
    ok(heightAt(set, 0) === 0 && heightAt(set, distance * 1000) === 0);
  }
});
test('battery: the trip the lab starts with fails at 110 km/h and works at 90', () => {
  const first = { charge: 80 };
  ok(go({ ...first, speed: 110 }).end === 'empty' && go({ ...first, speed: 90 }).end === 'there');
});
