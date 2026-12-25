// The ten famous engines, and the full-throttle twist of each. Pure figures, no page; tested in tests/labs.test.js.
// baseTorque: twist in Nm with NO boost. peakRpm: where our simple curve is strongest. defaultBoost: PSI.
// baseTorque, peakRpm and defaultBoost are fitted, not factory data: with them the lab shows close to the peak torque and
// power published for the road car (metric or US figures differ by a few percent). MotoGP makers publish neither: a typical guess.
import { crankTorque } from './engine-torque.js?v=1';

export const ICONIC_ENGINES = {
  v4_motogp: {
    name: 'MotoGP 1.0L V4',
    layout: 'v',
    cyls: 4,
    banks: 2,
    baseTorque: 128,
    peakRpm: 13500,
    redline: 16500,
    defaultBoost: 0,
    note: 'A racing motorbike engine: four pistons in a V shape. It revs to 16,500 RPM!',
  },
  i4_k20: {
    name: 'Honda K20A VTEC (I4)',
    layout: 'inline',
    cyls: 4,
    banks: 1,
    baseTorque: 165,
    peakRpm: 6300,
    redline: 8600,
    defaultBoost: 0,
    note: 'Four pistons in a row. At 5,800 RPM, VTEC swaps to bigger cams that open the valves further.',
  },
  i6_rb26: {
    name: 'Nissan RB26DETT (I6)',
    layout: 'inline',
    cyls: 6,
    banks: 1,
    baseTorque: 215,
    peakRpm: 5000,
    redline: 8000,
    defaultBoost: 12,
    note: 'Six pistons in one long row. Two turbos push in extra air, called boost.',
  },
  f6_gt3: {
    name: 'Porsche 4.0L Flat-6',
    layout: 'boxer',
    cyls: 6,
    banks: 2,
    baseTorque: 470,
    peakRpm: 6400,
    redline: 9000,
    defaultBoost: 0,
    note: 'Six pistons lie flat and punch outwards. That is why it is called a boxer. No turbo.',
  },
  v8_coyote: {
    name: 'Ford Coyote 5.0L V8',
    layout: 'v',
    cyls: 8,
    banks: 2,
    baseTorque: 570,
    peakRpm: 4800,
    redline: 7500,
    defaultBoost: 0,
    note: 'Eight pistons in a V shape. The uneven beat of its crossplane crankshaft makes the rumble.',
  },
  v8_flat: {
    name: 'Ferrari 458 4.5L V8',
    layout: 'v',
    cyls: 8,
    banks: 2,
    baseTorque: 540,
    peakRpm: 6200,
    redline: 9000,
    defaultBoost: 0,
    note: 'Eight pistons in a V shape. Its flat-plane crankshaft makes the two sides take turns to fire.',
  },
  v10_lfa: {
    name: 'Lexus LFA 4.8L V10',
    layout: 'v',
    cyls: 10,
    banks: 2,
    baseTorque: 480,
    peakRpm: 6800,
    redline: 9500,
    defaultBoost: 0,
    note: 'Ten pistons in a V shape. It sings like an old Formula 1 car, up to 9,500 RPM.',
  },
  v12_enzo: {
    name: 'Ferrari F140 6.5L V12',
    layout: 'v',
    cyls: 12,
    banks: 2,
    baseTorque: 720,
    peakRpm: 6500,
    redline: 8900,
    defaultBoost: 0,
    note: 'Twelve pistons in a V shape, and no turbo. The bangs come 65°, then 55°, then 65° apart.',
  },
  w16_bugatti: {
    name: 'Bugatti 8.0L W16',
    layout: 'w',
    cyls: 16,
    banks: 4,
    baseTorque: 620,
    peakRpm: 4600,
    redline: 6500,
    defaultBoost: 18,
    note: 'Sixteen pistons in four rows, and four turbos! This is one of the strongest car engines ever sold.',
  },
  rotary_13b: {
    name: 'Mazda 13B Twin-Rotor',
    layout: 'rotary',
    cyls: 4,
    banks: 1,
    baseTorque: 185,
    peakRpm: 5200,
    redline: 8000,
    defaultBoost: 12,
    note: 'Two spinning triangles (Wankel rotors) and no pistons. Two turbos push in extra air.',
  },
};

export const VTEC_RPM = 5800; // the K20A swaps to its big cams here
const DROOP = 0.52;
/** Full-throttle twist at the crank in Nm. boostPsi is what the turbo gives at this rpm. */
export function iconicTorque(key, rpm, boostPsi) {
  const bigCams = key === 'i4_k20' && rpm > VTEC_RPM ? 1.24 : 1;
  return crankTorque(ICONIC_ENGINES[key], rpm, boostPsi, DROOP) * bigCams;
}
