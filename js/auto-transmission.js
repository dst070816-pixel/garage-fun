// The automatic transmission: pure maths, no page, runs in node.
// Two parts, like the real thing: a torque converter (oil joins the engine to the
// gears, so it can't stall) and a shift computer that picks the gear.
// gearbox.js owns the lever and the buttons. Sources: docs/architecture.md.

const STALL_AT = 0.35; // full throttle against stopped wheels holds the engine at this part of its redline
const STALL_BOOST = 2; // how much the converter multiplies the twist when the car is standing still
const COUPLED = 0.87; // turbine / engine speed where the multiplying has faded away
// light, flat = change-up speed as part of the redline, with a light foot and flat out. eager = how much later
// it gets when driven hard. down = change-down speed when rolling. hold = seconds it remembers the pedal after
// lifting off. time = seconds for one set of clutch packs to hand over to the next.
export const STYLES = {
  calm: { light: 0.3, flat: 0.55, eager: 0.05, down: 0.14, hold: 1, time: 0.4 },
  normal: { light: 0.42, flat: 0.84, eager: 0.05, down: 0.18, hold: 2.5, time: 0.35 },
  sport: { light: 0.62, flat: 0.92, eager: 0.02, down: 0.3, hold: 5, time: 0.2 },
};
const SHIFT_GAP = 0.2; // rest between shifts, so it doesn't hunt
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * What the oil can carry. engineRpm spins the pump, shaftRpm is the turbine (both >= 0).
 * Returns { most, boost }: most = twist it can take from the engine (Nm), boost = multiplier for what comes out.
 */
export function converter(engineRpm, shaftRpm, redline, stallTorque) {
  const fast = Math.max(engineRpm, shaftRpm);
  if (fast < 1) return { most: 0, boost: 1 };
  const ratio = Math.min(engineRpm, shaftRpm) / fast;
  const full = stallTorque * (fast / (redline * STALL_AT)) ** 2; // oil drag grows with speed squared
  const idling = clamp((engineRpm - 450) / 1300, 0, 1); // the box slackens off at idle to save fuel
  return {
    most: full * idling * (1 - ratio ** 6),
    boost: engineRpm > shaftRpm ? Math.max(1, STALL_BOOST - (ratio / COUPLED) * (STALL_BOOST - 1)) : 1,
  };
}

/**
 * opts: { topGear, ratios, finalDrive(), redline(), peakTorque(), torqueAt(rpm) }
 * peakTorque = strongest twist (Nm), sizes the lock-up clutch. torqueAt = full-throttle twist after
 * friction; sizes the converter (a peaky engine gets a looser one) and sets the change-up speed. Without it, both
 * come from peakTorque and redline.
 */
export function createAutomatic({ topGear, ratios, finalDrive, redline, peakTorque, torqueAt }) {
  let style = 'normal';
  let demand = 0; // the throttle as the computer sees it: a dab counts as a light foot, holding it as a heavy one
  let spirit = 0; // 0-1, how hard the car has been driven lately
  let sinceShift = 9;
  let cutting = false; // changing up: the engine is eased off for a moment, so the revs can drop
  let lastRevs = 0;
  let climb = 0; // how fast the gears are speeding up, rpm per second
  let grip = 0;
  let lock = 0; // lock-up clutch: 0 = only oil, 1 = solid

  const revsIn = (gear, wheelRpm) => Math.abs(wheelRpm * ratios[gear] * finalDrive());
  /** The highest speed worth reaching in this gear: beyond it the next gear pushes the car harder. */
  function bestShift(gear) {
    const limit = redline() * 0.95;
    if (!torqueAt || gear >= topGear) return limit;
    const drop = Math.abs(ratios[gear + 1] / ratios[gear]);
    for (let i = 20; i < 40; i++) {
      const rpm = (limit * i) / 40;
      if (torqueAt(rpm * drop) * drop > torqueAt(rpm)) return rpm;
    }
    return limit;
  }
  /** Change-up speed with the pedal flat: rises gear by gear, and when the driver has been pushing on. */
  function flatOut(gear) {
    const { flat, eager } = STYLES[style];
    return Math.min(bestShift(gear), redline() * (flat + eager * spirit + 0.008 * (gear - 1)));
  }
  const between = (easy, hard) => easy + (hard - easy) * demand; // light foot: calm, heavy foot: late
  const upAt = (gear) => between(redline() * STYLES[style].light, flatOut(gear));
  /** Well under the change-up speed of the gear below, so it can't hunt between the two. */
  function downAt(gear) {
    const drop = Math.abs(ratios[gear] / ratios[gear - 1]);
    return Math.min(between(redline() * STYLES[style].down, flatOut(gear - 1) * drop * 0.9), upAt(gear - 1) * drop * 0.9);
  }

  return {
    get lock() { return lock; },
    setStyle(name) { style = name; },

    /** The lever has moved, or the lab put the car in a gear. */
    reset(gripNow = 0) { grip = gripNow; lock = gripNow; sinceShift = 9; cutting = false; climb = 0; lastRevs = 0; },

    /** The right gear for this speed, starting from scratch. */
    pick(wheelRpm) {
      let g = 1;
      while (g < topGear && revsIn(g, wheelRpm) > upAt(g)) g++;
      return g;
    },

    /** One frame in D or R. Returns the gear it wants (number, or 'R'). */
    step(dt, { gear, throttle, brake, rpm, wheelRpm }) {
      const { hold, time } = STYLES[style];
      demand += (throttle - demand) * Math.min(1, dt * (throttle > demand ? 5 : 1 / hold));
      const pushing = throttle > 0.8 || brake > 0.8;
      spirit = clamp(spirit + (pushing ? dt / 8 : -dt / 15), 0, 1);
      sinceShift += dt;
      let next = gear;
      if (gear !== 'R') {
        const g = Number(gear);
        next = g;
        const revs = revsIn(g, wheelRpm);
        if (lastRevs) climb += ((revs - lastRevs) / Math.max(dt, 0.001) - climb) * Math.min(1, dt * 12);
        lastRevs = revs;
        if (sinceShift > time + SHIFT_GAP) {
          while (next > 1 && revsIn(next, wheelRpm) < downAt(next)) next--; // may skip gears, like a real kick-down
          // look a tenth of a second ahead, so a fast-revving engine changes up before it hits the limiter
          const ahead = Math.max(revs, revs > rpm * 0.8 ? rpm * 0.95 : 0) + Math.max(0, climb) * 0.1;
          // flat out but hardly gaining: the air has won in this gear, so stop screaming and take the next one
          const stuck = demand > 0.9 && climb < redline() * 0.012 && revs > flatOut(g) * 0.92;
          if (next === g && g < topGear && brake < 0.2 && (ahead > upAt(g) || stuck)) next = g + 1;
        }
        if (next !== g) { sinceShift = 0; lock = 0; lastRevs = 0; climb = 0; cutting = next > g; }
      }
      const shaft = revsIn(next, wheelRpm);
      const solid = next !== 'R' && next > 1 && sinceShift > time
        && shaft > redline() * 0.17 && rpm > 1 && shaft / rpm > 0.85;
      lock = clamp(lock + (solid ? dt / 0.4 : -dt / 0.08), 0, 1);
      grip = sinceShift < time ? 0.6 : Math.min(1, grip + dt / 0.4);
      return next;
    },

    /** Share of the engine's twist to let through: less while changing up. */
    get torqueCut() { return cutting && sinceShift < STYLES[style].time * 0.7 ? 0.2 : 1; },

    /** How firmly the gear itself is held, 0-1. */
    get grip() { return grip; },

    /** The oil and the lock-up clutch side by side. ease = seconds the engine may take to match the gears. */
    link(engineRpm, shaftRpm) {
      const oil = converter(engineRpm, shaftRpm, redline(), Math.max(10, torqueAt ? torqueAt(redline() * STALL_AT) : peakTorque()));
      return { most: oil.most + lock * peakTorque() * 3, boost: 1 + (oil.boost - 1) * (1 - lock), ease: sinceShift < STYLES[style].time ? STYLES[style].time / 4 : 0.03 };
    },
  };
}
