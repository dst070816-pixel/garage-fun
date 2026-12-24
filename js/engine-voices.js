// How each engine sounds (settings for engine-worklet.js), the exhaust responses, and one-shot turbo sounds.
import { EXHAUST_RESPONSES } from './exhaust-responses.js?v=1';

// ir = exhaust response, dry = how much bypasses it, release = what the turbo does when you lift off.
// Everything else is explained in EngineSynth.setEngine().
export const VOICES = {
  i4: { ir: 'smooth', edge: 0.75, open: 1, uneven: 0.3, lumpy: 0.14, pops: 0.45, gain: 1.14, dry: 0.3, release: 'bov' },
  v6: { ir: 'smooth', edge: 0.7, open: 1.1, uneven: 0.35, pops: 0.5, gain: 2.11, dry: 0.3, blow: 1.1, release: 'bov' },
  v8: { ir: 'min2', edge: 0.8, open: 1, uneven: 0.45, lumpy: 0.3, pops: 0.7, gain: 2.08, blow: 1.2, dry: 0.35, release: 'bov' },
  b4: { ir: 'smooth', edge: 0.65, open: 1, uneven: 1, lumpy: 0.26, pops: 0.6, gain: 1.85, dry: 0.35, blow: 1.15, release: 'bov' },
  v4_motogp: { ir: 'min1', edge: 0.75, open: 1.7, uneven: 0.05, pipe: 5.5, header: 1.2, blow: 0.6, lumpy: 0.3, pops: 1, gain: 1.03, intake: 0.6, release: 'bov' },
  i4_k20: { ir: 'smooth', edge: 0.8, open: 1.25, uneven: 0.12, pops: 0.5, gain: 1.47, intake: 1, dry: 0.25, release: 'bov' },
  i6_rb26: { ir: 'smooth', edge: 0.65, open: 1.15, uneven: 0.15, turbo: 1, pops: 0.9, gain: 0.9, release: 'flutter' },
  f6_gt3: { ir: 'smooth', edge: 0.7, open: 1.5, uneven: 0.3, pipe: 6.5, pops: 0.8, gain: 0.73, mech: 1.2, intake: 0.9, release: 'bov' },
  v8_coyote: { ir: 'min2', edge: 0.85, open: 1.15, uneven: 0.45, lumpy: 0.3, pops: 0.8, gain: 1.71, blow: 1.15, dry: 0.35, release: 'bov' },
  v8_flat: { ir: 'smooth', edge: 0.65, open: 1.3, uneven: 0.1, pops: 0.8, gain: 2.26, release: 'bov' },
  v10_lfa: { ir: 'smooth', edge: 0.75, open: 1.6, uneven: 0.05, header: 1.5, pipe: 6, pops: 0.5, gain: 1.28, intake: 1.1, release: 'bov' },
  v12_enzo: { ir: 'smooth', edge: 0.7, open: 1.5, uneven: 0.08, header: 1.6, pipe: 7, pops: 0.6, gain: 1.29, intake: 0.9, release: 'bov' },
  w16_bugatti: { ir: 'smooth', edge: 0.6, open: 1, uneven: 0.3, turbo: 1, pops: 0.6, gain: 2.3, dry: 0.3, release: 'bov' },
  rotary_13b: { ir: 'min1', edge: 0.6, open: 1.7, uneven: 0.1, header: 1, blow: 0.45, lumpy: 0.4, misfire: 0.3, rough: 1, turbo: 1, pops: 1.2, gain: 0.97, mech: 0.3, release: 'bov' },
  dyno: { ir: 'smooth', edge: 0.75, open: 1.1, uneven: 0.25, turbo: 1, pops: 1, gain: 1.01, dry: 0.25, release: 'flutter' },
};

// Exhaust response as samples at the wanted rate, scaled to unit energy.
export function exhaustResponse(name, rate) {
  const { rate: from, data } = EXHAUST_RESPONSES[name] || EXHAUST_RESPONSES.smooth;
  const raw = atob(data);
  const n = raw.length >> 1;
  const at = (i) => {
    if (i < 0 || i >= n) return 0;
    const v = raw.charCodeAt(i * 2) | (raw.charCodeAt(i * 2 + 1) << 8);
    return v > 32767 ? v - 65536 : v;
  };
  const out = new Float32Array(Math.floor((n * rate) / from));
  let energy = 0;
  for (let i = 0; i < out.length; i++) {
    const x = (i * from) / rate;
    const k = Math.floor(x);
    const f = x - k;
    const [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
    out[i] = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
    energy += out[i] * out[i];
  }
  const g = 1 / Math.sqrt(energy || 1);
  for (let i = 0; i < out.length; i++) out[i] *= g;
  return out;
}

// Turbo release when the throttle snaps shut. k = 0.3 (little boost) .. 1.4 (a lot).
//  'bov': a valve dumps the trapped air: a hard "pssshh" that drops in pitch as the pressure runs out.
//  'flutter': no valve, so the air chops backwards through the compressor: "stu-tu-tu-tu", slowing down.
export function renderTurboRelease(rate, k, style = 'bov') {
  const flutter = style === 'flutter';
  const len = Math.floor(rate * (flutter ? 0.75 : 0.42 + 0.4 * k));
  const out = new Float32Array(len);
  const st = [0, 0, 0, 0, 0, 0];
  const svf = (o, x, hz, q) => { // band-pass
    const g = Math.tan(Math.PI * Math.min(0.45, hz / rate));
    const r = 1 / q;
    const h = (x - st[o] - (g + r) * st[o + 1]) / (1 + g * (g + r));
    const b = g * h + st[o + 1];
    st[o + 1] = g * h + b;
    const l = g * b + st[o];
    st[o] = g * b + l;
    return b * r;
  };
  const chops = [];
  if (flutter) for (let t = 0.004, gap = 0.036; t < 0.6; t += gap, gap *= 1.1) chops.push({ t, a: Math.exp(-t / 0.3) * (0.8 + 0.4 * Math.random()) });
  let ci = 0;
  let slow = 0;
  for (let i = 0; i < len; i++) {
    const t = i / rate;
    const n = Math.random() * 2 - 1;
    slow += 0.002 * (n - slow);
    const fade = Math.min(1, (len - i) / (rate * 0.03));
    let y;
    if (flutter) {
      while (ci < chops.length - 1 && t >= chops[ci + 1].t) ci++;
      const u = t - chops[ci].t;
      const e = u < 0 ? 0 : Math.min(1, u / 0.003) * Math.exp(-u / 0.013) * chops[ci].a;
      const hz = 950 + 2300 * Math.exp(-Math.max(0, u) / 0.011);
      y = svf(0, n * (e + 0.05 * Math.exp(-t / 0.2)), hz, 1.3) * 2.6 + svf(2, n * e, 420, 1.5) * 2.2 + svf(4, n * e, 5200, 0.8) * 0.5;
    } else {
      const p = Math.exp(-t / (0.09 + 0.1 * k)); // pressure left in the pipe
      const e = Math.min(1, t / 0.007) * Math.pow(p, 0.8) * (1 + slow * 9);
      y = svf(0, n * e, 1000 + 3400 * p, 0.7) * 1.5 + svf(2, n * e, 700 + 1500 * p, 5) * 1.1 + svf(4, n * e * p, 7500, 0.6) * 0.8
        + Math.sin(2 * Math.PI * 95 * t) * 0.25 * Math.exp(-t / 0.03);
    }
    out[i] = Math.tanh(y * 0.8) * fade * Math.min(1, 0.35 + 0.6 * k);
  }
  return out;
}
