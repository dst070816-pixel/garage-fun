// The simple engine of the two engine labs: twist at the crank in Nm. Pure maths, no page.
// A shaped curve, not a simulation of gas flow: right in its trends, typical in its figures. (The dyno's own
// engine, in dyno-physics.js, goes deeper.) spec: { baseTorque (Nm, no boost), peakRpm }.
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Boost packs in more air: at 14.7 PSI there is twice the air, but the heat and knock it brings cost some of the gain. */
export const boostGain = (psi) => 1 + (psi / 14.7) * 0.85;
/** The turbo needs exhaust to spin it: nothing below 2200 rpm, all of it from 5200. */
export const boostAt = (rpm, maxPsi) => maxPsi * clamp((rpm - 2200) / 3000, 0, 1);
/** Full-throttle twist. droop = how quickly it fades away from peakRpm. */
export function crankTorque({ baseTorque, peakRpm }, rpm, psi, droop = 0.55) {
  const off = (rpm - peakRpm) / (peakRpm * 0.75);
  return baseTorque * Math.max(0.35, 1 - droop * off * off) * boostGain(psi);
}
/** Share of the twist left with this air-fuel ratio; 12.6:1 is best. */
export const mixtureShare = (afr) => 1 - Math.abs(afr - 12.6) * 0.04;
