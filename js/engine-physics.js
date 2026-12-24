// Engine mechanics shared by every engine model. Pure maths, no drawing (so it can be tested in node).
// Conventions: lengths in mm. "cyc" = crank angle in radians since a cylinder's firing TDC, 0..4pi:
//   0..pi power, pi..2pi exhaust, 2pi..3pi intake, 3pi..4pi compression.
export const RAD = Math.PI / 180;
export const CYCLE = Math.PI * 4;
export const wrap = (a, period) => ((a % period) + period) % period;

// Typical cam timing in crank degrees (not factory figures):
// io = intake opens before TDC, ic = closes after BDC, eo = exhaust opens before BDC, ec = closes after TDC.
export const CAMS = {
  road: { io: 10, ic: 45, eo: 50, ec: 12, lift: 9 },
  sport: { io: 18, ic: 58, eo: 60, ec: 18, lift: 10.5 },
  race: { io: 35, ic: 70, eo: 72, ec: 32, lift: 12 },
  vtecLow: { io: 5, ic: 35, eo: 38, ec: 5, lift: 7 },
  vtecHigh: { io: 30, ic: 65, eo: 65, ec: 28, lift: 12 },
};

// spec: { bore, stroke, rod, vAngle (degrees between banks), cam, rows, order | fireDeg }
//   rows: [bank tilt in degrees from vertical, offset along the crank (in cylinder pitches), cylinder numbers front to back]
//   order: even firing order; fireDeg: explicit firing angles when the engine fires unevenly.
export function buildEngine(spec) {
  const eng = { cam: 'road', ...spec };
  eng.r = eng.stroke / 2;
  eng.rod = eng.rod || eng.stroke * 1.75;
  eng.crown = eng.bore * 0.34; // wrist pin centre to piston crown
  eng.deck = eng.r + eng.rod + eng.crown + eng.stroke / 10.5; // about 11.5:1 compression
  const list = [];
  eng.rows.forEach(([tilt, off, nums], row) => nums.forEach((n, i) => list.push({ n, row, tilt, x: off + i, i })));
  const count = list.length;
  for (const c of list) c.fire = (eng.fireDeg ? eng.fireDeg[c.n] : (eng.order.indexOf(c.n) * 720) / count) * RAD;

  // Two rods bolted to one crankpin must reach TDC exactly one bank angle apart. Which bank leads is
  // fixed by the firing order, so mirror the banks if needed: the crank then always turns clockwise
  // when seen from the front, like almost every real car engine.
  const err = (sign) => list.reduce((sum, a) => {
    const b = list.find((o) => o.i === a.i && o.tilt < 0 && a.tilt > 0 && Math.abs(Math.abs(o.tilt - a.tilt) - eng.vAngle) < 0.1);
    if (!b) return sum;
    const d = wrap(b.fire - a.fire - sign * (b.tilt - a.tilt) * RAD + Math.PI, Math.PI * 2) - Math.PI;
    return sum + Math.abs(d);
  }, 0);
  const sign = err(-1) < err(1) - 1e-6 ? -1 : 1;
  for (const c of list) {
    c.tilt *= sign;
    c.pin = wrap(c.tilt * RAD - c.fire, Math.PI * 2); // crankpin angle (clockwise from up) when crankAngle = 0
  }
  eng.cylinders = list.sort((a, b) => a.x - b.x || b.tilt - a.tilt);

  // Group cylinders into crank throws: neighbours whose pins line up share one crankpin.
  eng.throws = [];
  for (const c of eng.cylinders) {
    const t = eng.throws.find((o) => Math.abs(o.x0 - c.x) < 0.3
      && Math.abs(wrap(o.pin - c.pin + Math.PI, Math.PI * 2) - Math.PI) < 0.01);
    if (t) { t.cyls.push(c); t.x1 = c.x; } else eng.throws.push({ pin: c.pin, x0: c.x, x1: c.x, cyls: [c] });
  }
  eng.byFire = [...eng.cylinders].sort((a, b) => a.fire - b.fire);
  // firing pattern for the engine sound: [{ angle in degrees, bank }]
  // (single-row engines keep the default even pattern)
  eng.sound = eng.vAngle ? eng.byFire.map((c) => ({ angle: c.fire / RAD, bank: c.tilt < 0 ? 1 : 0 })) : null;
  return eng;
}

export const cycleOf = (cyl, crankAngle) => wrap(crankAngle - cyl.fire, CYCLE);

// Slider-crank: distance from the crank centre to the wrist pin along the bore. The rod never changes length,
// so the piston moves faster over the top half of the stroke than the bottom half.
export function wristDistance(cyc, r, rod) {
  const s = r * Math.sin(cyc);
  return r * Math.cos(cyc) + Math.sqrt(rod * rod - s * s);
}
export const crownDistance = (cyc, eng) => wristDistance(cyc, eng.r, eng.rod) + eng.crown;

// Cam lobe = base circle + smaller nose circle pushed out by e. A flat tappet resting on it gives
// lift = e * (cos(phi) - cos(half duration)). The camshaft turns at half crank speed.
export function camLobe(cam, kind) {
  const [open, close] = kind === 'in' ? [360 - cam.io, 540 + cam.ic] : [180 - cam.eo, 360 + cam.ec];
  const half = ((close - open) / 4) * RAD; // half the lobe's duration, in cam angle
  const e = cam.lift / (1 - Math.cos(half));
  const base = 17;
  return { peak: ((open + close) / 2) * RAD, half, e, base, nose: base - e * Math.cos(half), open: open * RAD, close: close * RAD };
}
export function valveLift(cyc, lobe) {
  const phi = wrap((cyc - lobe.peak) / 2 + Math.PI, Math.PI * 2) - Math.PI;
  return Math.max(0, lobe.e * (Math.cos(phi) - Math.cos(lobe.half)));
}

// Spark timing: earlier as revs rise (the flame needs the same time but the crank moves further), later with boost.
export function sparkAdvance(rpm, boostPsi = 0) {
  const base = 10 + 24 * Math.min(1, Math.max(0, (rpm - 900) / 3600));
  return Math.max(6, base - boostPsi * 0.7) * RAD;
}
// Fraction of the mixture burnt (Wiebe curve), about 55 crank degrees from the spark.
export function burnFraction(cyc, advance) {
  const since = wrap(cyc + advance, CYCLE);
  if (since > Math.PI) return 1;
  return 1 - Math.exp(-5 * Math.pow(Math.min(1, since / (55 * RAD)), 3));
}
// Brightness of the flame: grows after the spark, then fades as the gas expands and cools.
export function flameGlow(cyc, advance) {
  const since = wrap(cyc + advance, CYCLE);
  if (since > 100 * RAD) return 0;
  return Math.min(1, since / (12 * RAD)) * Math.pow(1 - since / (100 * RAD), 0.8);
}

// Push on the crank from one cylinder (arbitrary units): gas pressure times the rod's leverage.
function gasTorque(cyc, eng, load, advance) {
  if (cyc > Math.PI && cyc < Math.PI * 3) return 0; // valves open: next to no pressure
  const x = eng.r + eng.rod - wristDistance(cyc, eng.r, eng.rod);
  const clear = eng.stroke / 10.5;
  const vr = (eng.stroke + clear) / (x + clear);
  const burnt = cyc < Math.PI || cyc > CYCLE - advance ? burnFraction(cyc, advance) : 0;
  const p = (0.25 + 0.75 * load) * Math.pow(vr, 1.3) * (1 + 2.6 * burnt) - 1;
  const s = Math.sin(cyc);
  const lever = s * (1 + (eng.r * Math.cos(cyc)) / Math.sqrt(eng.rod * eng.rod - (eng.r * s) ** 2));
  return p * lever;
}
// The crank speeds up on every bang and slows on every squash. Strong at idle, smoothed out by the flywheel at speed.
export function speedRipple(eng, crankAngle, rpm, load, advance, flywheelKg = 8) {
  if (rpm < 1) return 1;
  let t = 0;
  for (const c of eng.cylinders) t += gasTorque(cycleOf(c, crankAngle), eng, load, advance);
  const n = eng.cylinders.length;
  const k = 0.016 * (8 / flywheelKg) * Math.min(1.3, (900 / Math.max(500, rpm)) ** 2);
  return Math.max(0.55, Math.min(1.45, 1 + (k * (t - n * 0.6 * (0.25 + 0.75 * load))) * (4 / n)));
}

// On-screen crank speed in rad/s. Far slower than real life so the eye can follow, but always rising with rpm.
export function displaySpeed(rpm, slow) {
  const w = (rpm / 60) * 0.45;
  return slow ? 0.6 + w * 0.05 : 52 * (1 - Math.exp(-w / 52));
}

// ---- Rotary (Wankel): real 13B sizes, generating radius 105 mm, eccentricity 15 mm ----
export const ROTARY = { R: 105, e: 15 };
// Housing curve at parameter a (long axis along x).
export const housingPoint = (a, { R, e } = ROTARY) => [e * Math.cos(3 * a) + R * Math.cos(a), e * Math.sin(3 * a) + R * Math.sin(a)];
// Rotor flank from apex to apex, t = 0..1, in rotor coordinates centred on the rotor; flank 0 faces angle 60 deg.
const FLANK = (() => {
  const { R, e } = ROTARY;
  const half = R * Math.sin(Math.PI / 3);
  const mid = R - 2 * e - 1.2; // just clears the housing waist
  const sag = mid - R / 2;
  const rad = (half * half + sag * sag) / (2 * sag);
  return { mid, rad, cx: mid - rad, span: Math.asin(half / rad) };
})();
export function flankPoint(i, t) {
  const a = (t * 2 - 1) * FLANK.span;
  const x = FLANK.cx + FLANK.rad * Math.cos(a);
  const y = FLANK.rad * Math.sin(a);
  const g = Math.PI / 3 + (i * Math.PI * 2) / 3;
  return [x * Math.cos(g) - y * Math.sin(g), x * Math.sin(g) + y * Math.cos(g)];
}
// Shaft angle s: the rotor centre goes round once per shaft turn while the rotor itself turns a third as far.
export const rotorPose = (s) => ({ x: ROTARY.e * Math.cos(s), y: ROTARY.e * Math.sin(s), rot: s / 3 });
// Phase of chamber i, 0..6pi of shaft angle since its ignition TDC (each stroke lasts 270 degrees of shaft).
export const chamberPhase = (s, i) => wrap((s / 3 + Math.PI / 3 + (i * Math.PI * 2) / 3 - Math.PI / 2) * 3, Math.PI * 6);
