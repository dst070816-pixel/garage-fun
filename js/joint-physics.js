// How a bent shaft joint passes on its spin. Pure maths, no page. Angles in radians.

/** Output speed / input speed of one universal joint. beta = bend, theta = how far the input shaft has turned. */
export function jointSpeedRatio(beta, theta) {
  const s = Math.sin(beta) * Math.cos(theta);
  return Math.cos(beta) / (1 - s * s);
}
/** Fastest minus slowest output over a turn, in % of the input speed. */
export const jointRipple = (beta) => (1 / Math.cos(beta) - Math.cos(beta)) * 100;
