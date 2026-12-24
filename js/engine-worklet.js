// Engine sound, built from what makes the noise in a real car. No oscillators.
//
//   cylinder -> exhaust valve -> header pipe -> collector and tail pipe -> (audio.js: recorded exhaust response)
//
// Every cylinder holds a pressure after it fires. When its exhaust valve opens, that pressure bursts out: fast at
// first, then the piston pushes the rest. The gas is turbulent, so the pulse is rough noise and not a clean tone.
// Unburnt fuel that lights in the hot pipe gives the pops and bangs. The intake, valve gear and turbo are separate.
//
// The same class runs in an AudioWorklet or, where a browser has none, on the main thread (see audio.js).
// It must stay self-contained: audio.js can also load it from its own source text.
// Output channels: 0/1 = exhaust left/right (goes through the exhaust response), 2/3 = engine bay left/right.

export class EngineSynth {
  constructor(sr) {
    this.sr = sr;
    this.seed = 12345;
    this.theta = 0;
    this.rpm = 900; this.thr = 0; this.boost = 0;
    this.spool = 0; this.heat = 0; this.fuel = 0;
    this.hunt = 0; this.wasOpen = false;
    this.N = 8192; // ring buffer length (power of two)
    this.w = 0;
    this.banks = [0, 1].map(() => ({
      head: new Float32Array(this.N), pipe: new Float32Array(this.N), jit: new Float32Array(this.N),
      nz: 0, lp: 0, dc: 0, mf: 0, mf2: 0, y1: 0, steep: 0, jn: 0, pops: [],
    }));
    this.f = {}; // state of the small resonant filters
    this.ticks = 0;
    this.a0 = 0; this.a1 = 0; this.a2 = 0; this.a3 = 0;
    this.whPh = 0; this.whDrift = 0;
    this.setEngine({ cylinders: 4 });
  }

  rand() { // white noise, -1..1
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 2147483648 - 1;
  }

  // roughly bell-shaped, spread about 0.5
  bell() { return (this.rand() + this.rand() + this.rand()) * 0.5; }

  // pattern: real firing angles [{ angle, bank }]; without one the engine is a single even row.
  setEngine({ cylinders = 4, pattern = null, voice = {} }) {
    const n = Math.max(1, Math.min(16, Math.round(cylinders)));
    const v = this.v = {
      header: 1.9, // time for a pulse to run down its header pipe, ms
      uneven: 0.25, // how different the header lengths are, 0..1 (burble)
      pipe: 9, // there-and-back time of the main pipe, ms
      ring: 0.34, // how strongly the pipe rings
      open: 1, // muffler openness: 0.5 quiet road car, 1.5 race
      edge: 0.5, // sharpness of the exhaust note
      rough: 0.8, // turbulence
      lumpy: 0.12, // cycle-to-cycle variation at idle
      misfire: 0, // share of missed bangs at idle
      blow: 0.95, // how fast the cylinder empties, ms
      pops: 0.6, // overrun pops and bangs
      intake: 0.6, mech: 0.6, turbo: 1, gain: 1, ...voice,
    };
    const same = pattern && pattern.length === n;
    this.fire = [];
    for (let i = 0; i < n; i++) {
      const spread = ((i * 5 + 2) % 7) / 6 - 0.5; // fixed, so each cylinder keeps its own character
      this.fire.push({
        angle: same ? pattern[i].angle : (i * 720) / n,
        bank: same ? pattern[i].bank : 0,
        delay: Math.max(1, Math.round((v.header * (1 + v.uneven * spread) * this.sr) / 1000)),
        trim: 1 + v.uneven * 0.3 * (((i * 3 + 1) % 5) / 4 - 0.5),
        a: 0, p: 0, p0: 0.2, wasOpen: false,
      });
    }
    for (const c of this.fire) c.a = (((this.theta - c.angle) % 720) + 720) % 720;
    this.single = !this.fire.some((c) => c.bank === 1);
    this.norm = 1.5 / Math.pow(n, 0.42);
  }

  // A bang in the exhaust, for example when a game shows a flame. strength 0.3 (pop) .. 1.5 (gunshot)
  backfire(strength = 1) {
    this.addPop(0, strength * 5, 0);
    this.addPop(this.single ? 0 : 1, strength * 3.2, Math.round(this.sr * 0.004));
    if (strength > 0.6) this.addPop(0, strength * 2.2, Math.round(this.sr * (0.07 + 0.03 * this.rand())));
  }

  addPop(bank, amp, wait) {
    const b = this.banks[bank].pops;
    if (b.length > 5) return;
    b.push({ t: -wait, amp, fall: 0.0011 + 0.0011 * Math.abs(this.rand()), hiss: 0.007 + 0.013 * Math.abs(this.rand()) });
  }

  // small resonant filter (state variable); returns the band-pass
  band(key, x, hz, q) {
    const s = this.f[key] || (this.f[key] = { l: 0, b: 0 });
    const g = Math.tan(Math.PI * Math.min(0.45, hz / this.sr));
    const k = 1 / q;
    const h = (x - s.l - (g + k) * s.b) / (1 + g * (g + k));
    const b = g * h + s.b;
    s.b = g * h + b;
    const l = g * b + s.l;
    s.l = g * b + l;
    return b * k;
  }

  // out: four Float32Arrays. rpm, throttle 0..1, boost in psi, cut = 1 while the rev limiter cuts the spark
  render(out, len, rpmT, thrT, boostT, cut) {
    const { sr, v, N, banks, fire } = this;
    const mask = N - 1;
    const ease = 1 - Math.exp(-1 / (sr * 0.012));
    const coef = (hz) => 1 - Math.exp((-2 * Math.PI * hz) / sr);

    // things that change slowly are worked out once per block
    const dt = len / sr;
    const lift = thrT < 0.1 && this.rpm > 2600;
    this.heat += ((thrT > 0.5 && this.rpm > 3000 ? 1 : 0) - this.heat) * Math.min(1, dt / (thrT > 0.5 ? 0.7 : 0.9));
    if (lift && this.wasOpen) this.fuel = 0.3 + 0.7 * this.heat;
    if (thrT > 0.5) this.wasOpen = true; else if (lift) this.wasOpen = false;
    this.fuel *= Math.exp(-dt / 0.75);
    if (thrT > 0.2) this.fuel = 0;
    const spoolT = Math.min(1, Math.max(0, boostT) / 20);
    this.spool += (spoolT - this.spool) * Math.min(1, dt / (spoolT > this.spool ? 0.28 : 0.7));
    this.hunt = this.hunt * 0.985 + this.rand() * 0.0022;
    this.whDrift = this.whDrift * 0.99 + this.rand() * 0.004;

    const idle = Math.max(0, 1 - this.rpm / 2600);
    const speed = Math.min(1.4, this.rpm / 7000);
    const vary = 0.022 + v.lumpy * idle;
    const kBlow = 1000 / (v.blow * sr);
    const nCoef = coef(3800);
    const jCoef = coef(900);
    const muff = coef((1700 + 3400 * this.thr + 2200 * speed) * v.open);
    const loopLp = coef(1500);
    const jitter = (1.2 + 2.2 * speed) * v.rough * (sr / 48000) * 0.75;
    const pipeD = (v.pipe * sr) / 1000;
    const edge = v.edge * (0.55 + 0.45 * this.thr);
    const dScale = sr / (2 * Math.PI * 900);
    const bangsPerSec = (Math.max(300, this.rpm) * fire.length) / 120;
    const level = 0.62 * v.gain * Math.max(1, Math.min(2.4, Math.pow(330 / bangsPerSec, 0.5)));
    const turbine = 1 - 0.2 * Math.min(1, this.spool * 3); // a turbine soaks up some of each pulse

    for (let s = 0; s < len; s++) {
      this.rpm += (rpmT - this.rpm) * ease;
      this.thr += (thrT - this.thr) * ease;
      this.boost += (boostT - this.boost) * ease;
      const dps = (this.rpm * 6 / sr) * (1 + this.hunt * (0.05 + idle * 2.4));
      this.theta += dps;
      if (this.theta >= 720) this.theta -= 720;
      const w = this.w = (this.w + 1) & mask;
      const load = (0.3 + 0.7 * this.thr) * (1 + Math.max(0, this.boost) * 0.02);
      let suck = 0;

      for (let i = 0; i < fire.length; i++) {
        const c = fire[i];
        c.a += dps;
        if (c.a >= 720) { // this cylinder's turn to fire
          c.a -= 720;
          const missed = cut || (v.misfire && this.rand() * 0.5 + 0.5 < v.misfire * idle);
          c.p0 = missed ? 0.07 : load * c.trim * (1 + 2 * vary * this.bell());
          // fuel that did not burn in the cylinder can light in the pipe
          // (about 25 a second on the limiter, 20 and falling after a lift, however many cylinders there are)
          const chance = (v.pops * (cut ? 25 : this.fuel * 20) * 120) / (Math.max(900, this.rpm) * fire.length);
          if (chance > 0.0002 && this.rand() * 0.5 + 0.5 < chance) {
            const r = Math.abs(this.rand());
            this.addPop(c.bank, (0.7 + 3.6 * r * r * r) * (cut ? 0.8 : 0.45 + 0.55 * this.fuel), Math.round(sr * 0.003 * r));
          } else if (missed && !cut) this.addPop(c.bank, 0.35, 0);
        }
        const x = c.a - 135; // degrees since the exhaust valve began to open
        if (x > 0 && x < 245) {
          if (!c.wasOpen) { c.wasOpen = true; c.p = c.p0; }
          const area = Math.min(1, x / 55) * Math.min(1, (245 - x) / 60);
          const flow = Math.min(0.5, kBlow * area) * c.p;
          c.p -= flow;
          let q = flow * v.blow * sr / 1000 * c.trim;
          if (x > 45 && x < 225) q += area * Math.sin(Math.PI * (x - 45) / 180) * 0.13 * speed * (0.35 + load);
          banks[c.bank].head[(w + c.delay) & mask] += q;
        } else if (c.wasOpen) {
          c.wasOpen = false;
          this.ticks += 0.5 + 0.5 * Math.abs(this.rand()); // valve lands on its seat
        }
        const y = c.a - 365; // intake stroke
        if (y > 0 && y < 215) { const z = Math.sin((Math.PI * y) / 215); suck += z * z * z * z; }
      }

      const nb = this.single ? 1 : 2;
      let e0 = 0;
      let e1 = 0;
      for (let b = 0; b < 2; b++) {
        const k = banks[b];
        let y;
        if (b < nb) {
          let x = k.head[w] * this.norm * turbine;
          k.head[w] = 0;
          const white = this.rand();
          k.nz += nCoef * (white - k.nz);
          const mag = Math.abs(x);
          // turbulence: the gas is roughest when it moves fastest
          x = x * (1 + v.rough * 0.85 * k.nz) + white * v.rough * 0.3 * mag * Math.sqrt(mag);
          for (let i = k.pops.length - 1; i >= 0; i--) {
            const p = k.pops[i];
            p.t++;
            if (p.t < 0) continue;
            const t = p.t / sr;
            if (t > p.hiss * 7) { k.pops.splice(i, 1); continue; }
            // blast wave: instant rise, fast fall, a suck-back, and a burst of hot turbulent gas
            const u = t / p.fall;
            x += p.amp * ((1 - u * 0.55) * Math.exp(-u) + (white * 0.75 + k.nz * 1.4) * 0.55 * Math.exp(-t / p.hiss));
          }
          // main pipe: the wave runs to the open end and comes back upside down; loud waves travel faster
          let d = pipeD - Math.max(-6, Math.min(6, k.steep * 5));
          const di = Math.floor(d);
          d -= di;
          const back = k.pipe[(w - di) & mask] * (1 - d) + k.pipe[(w - di - 1) & mask] * d;
          k.lp += loopLp * (back - k.lp);
          y = x - v.ring * k.lp;
          k.pipe[w] = y;
          k.steep = y;
          k.mf += muff * (y - k.mf);
          k.mf2 += muff * (k.mf - k.mf2);
          y = k.mf2;
          k.dc += 0.0022 * (y - k.dc);
          const diff = (y - k.y1) * dScale;
          k.y1 = y;
          y = (y - k.dc) * (1 - edge) + diff * edge;
          k.jit[w] = y;
        } else {
          k.jit[w] = banks[0].jit[(w - 19) & mask]; // one pipe: same sound, a touch later on the other side
        }
        // the hot gas in the pipe is never still, which smears the high notes more than the low ones
        k.jn += jCoef * (this.rand() - k.jn);
        let r = 26 + Math.max(-24, Math.min(24, k.jn * jitter * 5));
        const ri = Math.floor(r);
        r -= ri;
        y = k.jit[(w - ri) & mask] * (1 - r) + k.jit[(w - ri - 1) & mask] * r;
        if (b === 0) e0 = y; else e1 = y;
      }
      const air = 0.62; // hot, damp exhaust gas and air swallow the very top of the sound
      this.a0 += air * (e0 - this.a0); this.a1 += air * (e1 - this.a1);
      this.a2 += air * (this.a0 - this.a2); this.a3 += air * (this.a1 - this.a3);
      e0 = this.a2; e1 = this.a3;
      // quieter off the throttle and at low revs, but less than in real life: a real idle would vanish under the music
      const g = level * (1 + (1 - this.thr) * (0.5 + 1.2 * idle));
      const eL = Math.tanh((e0 * 0.8 + e1 * 0.45) * g);
      const eR = Math.tanh((e1 * 0.8 + e0 * 0.45) * g);
      out[0][s] = eL;
      out[1][s] = eR;

      // ---- engine bay: intake roar, valve gear, turbo ----
      const n1 = this.rand();
      const n2 = this.rand();
      const pull = suck * this.norm * (0.06 + 0.94 * this.thr) * Math.min(1.2, this.rpm / 5000);
      const roar = pull * (1 + 0.42 * n1);
      const inl = this.band('i1', roar, 210 + 60 * speed, 1.6) * 1.1 + this.band('i2', roar, 520 + 260 * speed, 1.8) * 0.8
        + this.band('i3', roar, 1500, 0.8) * 0.16;
      this.ticks *= 0.9965 - 0.0009 * speed;
      const mech = this.band('m1', n2 * this.ticks, 3400, 1.4) * 0.5 + this.band('m2', n2 * (0.2 + this.ticks), 1500, 1.2) * 0.22 * speed;
      let bay = Math.tanh(inl * v.intake * 0.32) * 0.75 + mech * v.mech * 0.045;
      let bayR = bay;
      if (v.turbo && this.spool > 0.004) {
        const sp = this.spool;
        const hz = 1900 + 5000 * Math.pow(sp, 0.75) + 500 * speed + 900 * this.whDrift;
        this.whPh = (this.whPh + hz / sr) % 1;
        // whistle: a narrow band of rushing air with only a thin tone inside it
        const wh = this.band('t1', n1, hz, 28) * 5.5 + Math.sin(this.whPh * 2 * Math.PI) * 0.10 * (1 + 6 * this.whDrift);
        const rush = this.band('t2', n2, 1500 + 2600 * sp, 0.7);
        const t = v.turbo * (sp * sp * wh * 0.05 + sp * (0.25 + 0.75 * this.thr) * rush * 0.075);
        bay += t;
        bayR += t * 0.8 + v.turbo * sp * this.band('t3', n1, 2100 + 2400 * sp, 0.7) * 0.015;
      }
      out[2][s] = bay;
      out[3][s] = bayR;
    }
  }
}

// Runs inside the audio thread. Self-contained for the same reason as the class above.
export function registerEngine(Synth) {
  registerProcessor('garage-engine', class extends AudioWorkletProcessor {
    static get parameterDescriptors() {
      return [['rpm', 900, 20000], ['throttle', 0, 1], ['boost', 0, 60], ['cut', 0, 1]]
        .map(([name, defaultValue, maxValue]) => ({ name, defaultValue, minValue: 0, maxValue, automationRate: 'k-rate' }));
    }

    constructor() {
      super();
      this.synth = new Synth(sampleRate);
      this.live = true;
      this.port.onmessage = ({ data }) => {
        if (data.engine) this.synth.setEngine(data.engine);
        if (data.backfire) this.synth.backfire(data.backfire);
        if (data.stop) this.live = false;
      };
    }

    process(inputs, outputs, p) {
      const [ex, bay] = outputs;
      this.synth.render([ex[0], ex[1], bay[0], bay[1]], ex[0].length, p.rpm[0], p.throttle[0], p.boost[0], p.cut[0] > 0.5);
      return this.live;
    }
  });
}

if (typeof registerProcessor === 'function') registerEngine(EngineSynth);
