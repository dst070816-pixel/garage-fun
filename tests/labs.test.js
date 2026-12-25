import { test, ok, near } from './harness.js';
import { boostAt, boostGain, crankTorque, mixtureShare } from '../js/engine-torque.js';
import { hpFrom } from '../js/dyno-physics.js';
import { ICONIC_ENGINES, iconicTorque } from '../js/iconic-specs.js';
import { jointRipple, jointSpeedRatio } from '../js/joint-physics.js';

const v8 = { baseTorque: 440, peakRpm: 5600 };

test('labs: torque peaks where it should, and boost adds to it', () => {
  near(crankTorque(v8, 5600, 0), 440, 1e-9);
  ok(crankTorque(v8, 3000, 0) < 440 && crankTorque(v8, 8000, 0) < 440);
  near(crankTorque(v8, 5600, 14.7), 440 * 1.85, 1e-9);
  ok(boostGain(0) === 1 && mixtureShare(12.6) === 1 && mixtureShare(15) < 1);
});
test('labs: the turbo does nothing at idle and all it can at speed', () => {
  ok(boostAt(900, 12) === 0 && boostAt(7000, 12) === 12);
});
test('joints: a straight joint has no ripple, a bent one speeds up and slows down twice a turn', () => {
  near(jointRipple(0), 0, 1e-9);
  const beta = Math.PI / 6;
  near(jointSpeedRatio(beta, 0), 1 / Math.cos(beta), 1e-9);
  near(jointSpeedRatio(beta, Math.PI / 2), Math.cos(beta), 1e-9);
  near(jointSpeedRatio(beta, 1), jointSpeedRatio(beta, 1 + Math.PI), 1e-9);
});
test('joints: one turn in is one turn out, however bent', () => {
  const n = 2000;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += jointSpeedRatio(0.7, (i / n) * Math.PI * 2);
  near(sum / n, 1, 1e-9);
});
// Published peaks: Nm, then HP. The RB26 was sold as 276 HP by agreement between Japan's makers but made nearer 300.
const PUBLISHED = {
  i4_k20: [206, 217], i6_rb26: [364, 306], f6_gt3: [470, 502], v8_coyote: [569, 460], v8_flat: [540, 562],
  v10_lfa: [480, 552], v12_enzo: [718, 789], w16_bugatti: [1250, 987], rotary_13b: [314, 276],
};
test('famous engines: peak torque and power are within 3% of the published figures', () => {
  for (const [key, [nm, hp]] of Object.entries(PUBLISHED)) {
    const { redline, defaultBoost } = ICONIC_ENGINES[key];
    let [mostNm, mostHp] = [0, 0];
    for (let rpm = 1000; rpm <= redline; rpm += 50) {
      const t = iconicTorque(key, rpm, boostAt(rpm, defaultBoost));
      mostNm = Math.max(mostNm, t);
      mostHp = Math.max(mostHp, hpFrom(t, rpm));
    }
    near(mostNm, nm, nm * 0.03, `${key} torque`);
    near(mostHp, hp, hp * 0.03, `${key} power`);
  }
});
test('famous engines: 100 Nm at 7121 rpm is 100 horsepower', () => near(hpFrom(100, 7121), 100, 1e-9));
