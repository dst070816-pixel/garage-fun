// Plays between clicking a lab card and arriving in the lab, about two seconds.
// The menu pushes in towards the card while its picture grows to fill the screen, the lab loads
// behind it, then a part from that lab uncovers it. A click, Enter, Space or Escape skips it.
// The parts are pictures of lit 3D models, made with /transition-parts, so nothing heavy runs here.
import { drawCover, studio, COVER_W, COVER_H, PHOTOS } from './covers.js?v=10';
import { drawDial } from './gauges.js?v=1';
import { alpha } from './render-kit.js?v=2';
import { audio } from './audio.js?v=12';
import { suspensionSound } from './suspension-sound.js?v=6';

const GROW = 0.6; // seconds
const REVEAL = 1.35;
const DUSK = '#2a1c31';
const CREAM = '#fff6e4';
const GLOW = '#ffc793';
const TAU = Math.PI * 2;

const clamp = (v) => Math.min(1, Math.max(0, v));
const span = (p, a, b) => clamp((p - a) / (b - a));
const smooth = (k) => k * k * (3 - 2 * k);
const easeInOut = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (2 - 2 * k) ** 3 / 2);
const easeIn = (k) => k * k * k;
const easeOut = (k) => 1 - (1 - k) ** 3;
const mix = (a, b, k) => a + (b - a) * k;

/* ------------------------------------------------ pictures ------------------------------------------------ */
const NEEDS = { 'suspension-lab': ['wheel', 'brake'], 'engine-sim': ['piston'], 'drivetrain-joints': ['coupling'] };
const parts = {};
function loadParts() {
  for (const name of Object.values(NEEDS).flat()) {
    const img = new Image();
    img.src = new URL(`../img/part-${name}.webp?v=1`, import.meta.url).href;
    img.decode().then(() => { parts[name] = img; }, () => {}); // without it, that lab gets the plain light sweep
  }
}
setTimeout(loadParts, 1200); // after the front page has what it needs

const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

let softDot = null; // a round glow, stretched and tinted by alpha wherever light is needed
function glowDot() {
  if (softDot) return softDot;
  softDot = canvasOf(128, 128);
  const x = softDot.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,240,214,1)');
  g.addColorStop(0.18, 'rgba(255,214,160,0.62)');
  g.addColorStop(0.5, 'rgba(255,170,110,0.16)');
  g.addColorStop(1, 'rgba(255,150,90,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return softDot;
}
function light(ctx, x, y, rx, ry, a) {
  if (a <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(1, a);
  ctx.drawImage(glowDot(), x - rx, y - ry, rx * 2, ry * 2);
  ctx.restore();
}

// A straight fade from one side to the other: soft shadows and light beside an edge.
function fade(ctx, x0, y0, x1, y1, colour, a, X, Y, W, H, add = false) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const k of [0, 0.25, 0.5, 0.75, 1]) g.addColorStop(k, alpha(colour, a * (1 - k) ** 2));
  ctx.save();
  if (add) ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.fillRect(X, Y, W, H);
  ctx.restore();
}

// Dust drifting through the light.
const MOTES = Array.from({ length: 22 }, (_, i) => {
  const r = (n) => { const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v); };
  return { x: r(1), y: r(2), size: 2 + r(3) ** 3 * 16, a: 0.18 + r(4) * 0.4, vx: (r(5) - 0.3) * 0.12, vy: -0.03 - r(6) * 0.08 };
});
function motes(ctx, W, H, t, a) {
  const s = Math.min(W, H) / 800;
  for (const m of MOTES) light(ctx, (m.x + m.vx * t) * W, (m.y + m.vy * t) * H, m.size * s * 2, m.size * s * 2, m.a * a);
}

/* ------------------------------------------------ the reveals ------------------------------------------------ */
// Each scene draws one frame. p runs 0 to 1: the picture covers everything at 0, nothing at 1.
// s = { ctx, W, H, p, picture(dx, dy), room(dx, a), place(x, y), once(name, fn) }
// picture() paints the cover full screen; room() paints the same studio with nothing in it; place() says where a point of the cover is on the screen.

// Light sweeping across. Used when a lab's part has not arrived yet.
function sweep({ ctx, W, H, p, picture }) {
  const x = mix(-W * 0.2, W * 1.2, easeInOut(p));
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, 0, W * 2, H);
  ctx.clip();
  picture();
  fade(ctx, x, 0, x + W * 0.16, 0, GLOW, 0.8, x, 0, W * 0.16, H, true);
  ctx.restore();
  fade(ctx, x, 0, x - W * 0.1, 0, '#000000', 0.5, x - W * 0.1, 0, W * 0.1, H);
}

// Wind: a silky front with fine streaks. Worked out on a small canvas and scaled up, which keeps it soft.
const MW = 128;
const MH = 160;
let windMaps = null;
const rowNoise = Array.from({ length: MH }, (_, j) => {
  const y = j / MH;
  const broad = Math.sin(y * 9.1 + 0.6) * 0.5 + Math.sin(y * 21.7 + 2.1) * 0.27;
  const v = Math.sin(j * 91.7) * 43758.5453;
  return { broad, fine: Math.sin(y * 74 + 1) * 0.12 + (v - Math.floor(v) - 0.5) * 0.2, wisp: 0.35 + 0.65 * (v - Math.floor(v)) };
});
function windFront(k) {
  if (!windMaps) {
    windMaps = [0, 1].map(() => { const c = canvasOf(MW, MH); const x = c.getContext('2d'); return { c, x, data: x.createImageData(MW, MH) }; });
  }
  const [mask, smoke] = windMaps;
  for (let j = 0; j < MH; j++) {
    const n = rowNoise[j];
    const front = mix(-0.35, 1.5, k) + (n.broad + n.fine) * 0.17;
    for (let i = 0; i < MW; i++) {
      const d = front - i / MW; // how far behind the front this spot is
      const at = (j * MW + i) * 4;
      mask.data.data[at + 3] = 255 * smooth(clamp(d / 0.09 + 0.5));
      const a = d < 0 ? Math.exp(d / 0.025) : Math.exp(-d / (0.05 + 0.2 * n.wisp));
      smoke.data.data[at] = 255;
      smoke.data.data[at + 1] = 240;
      smoke.data.data[at + 2] = 222;
      smoke.data.data[at + 3] = 205 * a * n.wisp;
    }
  }
  mask.x.putImageData(mask.data, 0, 0);
  smoke.x.putImageData(smoke.data, 0, 0);
  return [mask.c, smoke.c];
}

const SCENES = {
  // The car slides away and pulls the picture off after it, in a cloud of tyre smoke.
  'brake-lab'({ ctx, W, H, p, picture, place, once }) {
    const [x0, y0] = place(118, 85); // exactly over the car in the picture
    const [x1, y1] = place(358, 160);
    const [cw, ch] = [x1 - x0, y1 - y0];
    const shift = easeIn(span(p, 0.36, 1)) * (Math.max(0, x0) + cw) * 1.25;
    if (p > 0.36) once('skid', () => audio.playTireSkid(1));
    const edge = p < 0.42 ? mix(W * 1.1, x0 + 1, easeInOut(span(p, 0, 0.42))) : x0 + 1 - shift; // never behind the bumper once it moves
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, Math.min(edge, x0 + 1 - shift + (p < 0.42 ? W * 2 : 0)), H);
    ctx.clip();
    picture();
    ctx.restore();
    ctx.save();
    for (let i = 0; i < 16; i++) { // the smoke along the edge
      const y = H * ((i * 0.618) % 1);
      const r = H * (0.12 + 0.1 * ((i * 0.37) % 1));
      const x = edge + r * 0.5 * Math.sin(i * 2.4 + p * 5);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,238,222,0.5)');
      g.addColorStop(1, 'rgba(255,238,222,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const car = PHOTOS['brake-lab'];
    if (car.naturalWidth) ctx.drawImage(car, x0 - shift, y0, cw, ch);
    ctx.restore();
  },

  // A battery fills up from the left, block by block, and the lab shows through each full one.
  'battery-trip'({ ctx, W, H, p, picture, once }) {
    const n = 8;
    const w = W / n;
    const full = p * (n + 2);
    if (p > 0.05) once('charge', () => audio.playPop());
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < n; i++) { // what is still covered
      const k = smooth(clamp(full - i));
      ctx.rect(i * w, 0, w + 1, H * (1 - k));
    }
    ctx.clip();
    picture();
    ctx.restore();
    ctx.save();
    for (let i = 0; i < n; i++) {
      const k = smooth(clamp(full - i));
      const gone = clamp(full - i - 1);
      if (!k || gone >= 1) continue;
      ctx.globalAlpha = 0.85 * (1 - gone);
      const g = ctx.createLinearGradient(0, H * (1 - k), 0, H * (1 - k) + H * 0.5);
      g.addColorStop(0, '#d6ffe6');
      g.addColorStop(0.08, '#7dffae');
      g.addColorStop(1, 'rgba(46,196,182,0)');
      ctx.fillStyle = g;
      ctx.fillRect(i * w + 3, H * (1 - k), w - 6, H * k);
    }
    ctx.restore();
  },

  // A race wheel rolls across, over a bump, with the evening light following it.
  'suspension-lab'({ ctx, W, H, p, picture, once }) {
    const R = H * 0.62;
    const travel = (q) => mix(-R * 1.25, W + R * 1.25, easeInOut(q) * 0.5 + q * 0.5);
    const x = travel(p);
    const speed = (travel(p + 0.01) - x) / R; // turn per hundredth of the scene
    const bump = smooth(Math.max(0, 1 - Math.abs(x - W * 0.5) / (R * 0.8)));
    const y = H * 0.5 - H * 0.05 * bump;
    if (x > W * 0.5) once('bump', () => suspensionSound.bump(0.6));
    if (x < W) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(Math.max(0, x), 0, W, H);
      ctx.clip();
      picture();
      ctx.restore();
    }
    // light and shade on both sides of the tyre
    const reach = R * 1.45;
    const g = ctx.createRadialGradient(x, y, R * 0.9, x, y, reach);
    g.addColorStop(0, 'rgba(14,6,18,0.75)');
    g.addColorStop(0.45, 'rgba(14,6,18,0.25)');
    g.addColorStop(1, 'rgba(14,6,18,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - reach, 0, reach * 2, H);
    light(ctx, x - R * 0.95, H * 0.42, R * 0.5, H * 0.85, 0.5);

    const size = R / 0.472; // the tyre fills this much of its picture
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#141017';
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.74, 0, TAU);
    ctx.fill();
    ctx.save(); // the disc and caliper stay put while the wheel turns round them
    ctx.rotate(-0.5);
    ctx.drawImage(parts.brake, -size / 2, -size / 2, size, size);
    ctx.restore();
    ctx.save();
    ctx.rotate(x / R);
    for (let i = 0; i < 6; i++) { // six instants blended together: the blur of a turning wheel
      ctx.globalAlpha = 1 / (i + 1);
      ctx.drawImage(parts.wheel, -size / 2, -size / 2, size, size);
      ctx.rotate(-speed * 0.2);
    }
    ctx.restore();
    const shine = ctx.createLinearGradient(-R * 0.7, -R * 0.75, R * 0.6, R * 0.8);
    shine.addColorStop(0, 'rgba(255,226,190,0.2)');
    shine.addColorStop(0.42, 'rgba(255,226,190,0)');
    shine.addColorStop(1, 'rgba(10,4,16,0.42)');
    ctx.fillStyle = shine;
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.995, 0, TAU);
    ctx.fill();
    ctx.restore();
  },

  // A row of pistons rises over the picture, then each fires in order, 1-3-4-2, and drops to show the lab.
  'engine-sim'({ ctx, W, H, p, picture, once }) {
    const n = Math.max(2, Math.min(5, Math.round(W / (H * 0.42))));
    const order = { 2: [0, 1], 3: [0, 2, 1], 4: [0, 3, 1, 2], 5: [0, 4, 1, 3, 2] }[n]; // when each one fires
    const w = W / n;
    const top = H * 0.075;
    const turns = Array.from({ length: n }, (_, i) => {
      const wait = (order[i] / (n - 1)) * 0.2;
      const up = easeInOut(span(p, wait * 0.6, wait * 0.6 + 0.4));
      const fired = span(p, 0.44 + wait, 0.8 + wait);
      const down = fired * fired * (1.6 - 0.6 * fired);
      return { up, fired, y: fired > 0 ? mix(top, H * 1.06, down) : mix(H * 1.06, top, up) };
    });
    turns.forEach(({ fired }, i) => { if (fired > 0) once(`fire${i}`, () => audio.playThud(0.5)); });
    ctx.save();
    ctx.beginPath();
    turns.forEach(({ fired, y }, i) => { if (!fired) ctx.rect(i * w - 0.5, 0, w + 1, y); });
    ctx.clip();
    picture();
    ctx.restore();
    turns.forEach(({ up, fired, y }, i) => {
      const x = i * w;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, 0, w + 0.5, H);
      ctx.clip();
      // the charge glows as it is squeezed, burns, then fades to the lab
      const hot = fired > 0 ? (1 - span(fired, 0, 0.75)) ** 1.6 : easeIn(span(up, 0.72, 1));
      if (hot > 0) {
        const g = ctx.createLinearGradient(0, 0, 0, Math.max(1, y));
        g.addColorStop(0, alpha('#ffe9bd', hot));
        g.addColorStop(0.55, alpha('#ffb562', hot * (fired > 0 ? 0.92 : 1)));
        g.addColorStop(1, alpha('#e8672f', hot));
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, w + 0.5, y);
      } else if (!fired) fade(ctx, 0, y, 0, y - H * 0.16, '#180b1c', 0.55, x, y - H * 0.16, w + 0.5, H * 0.16);
      // honed bore, lit across like the inside of a tube
      const bore = ctx.createLinearGradient(x, 0, x + w, 0);
      for (const [k, c] of [[0, '#08070b'], [0.07, '#1c1a22'], [0.3, '#393640'], [0.48, '#24222a'], [0.8, '#17151b'], [0.93, '#33262a'], [1, '#08070b']]) bore.addColorStop(k, c);
      ctx.fillStyle = bore;
      ctx.fillRect(x, y, w + 0.5, H);
      const ih = (w / parts.piston.width) * parts.piston.height;
      const iy = y - w * 0.088; // the crown's edge sits a little below the top of its picture
      ctx.drawImage(parts.piston, x, iy, w, ih);
      const deep = Math.max(y + w * 0.5, H * 0.35);
      if (deep < H) fade(ctx, 0, H, 0, deep, '#0b070e', 0.85, x, deep, w + 0.5, H - deep);
      if (hot > 0) light(ctx, x + w / 2, y, w * 0.8, w * 0.28, hot);
      ctx.restore();
    });
  },

  // A rev counter swings to the redline, wiping the picture away, and the view flies through the dial.
  'iconic-engines'({ ctx, W, H, p, picture, once }) {
    const cx = W / 2;
    const cy = H / 2;
    const k = easeInOut(span(p, 0.14, 0.82));
    const from = Math.PI * 0.75;
    const needle = from + k * Math.PI * 1.5;
    const back = from - k * Math.PI * 0.5; // the gap under the dial opens the other way, so both edges meet at the redline
    const far = Math.hypot(W, H);
    if (k > 0) once('rev', () => audio.playTurboBOV(0.9));
    if (k < 1) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, far, needle, back + TAU);
      ctx.closePath();
      ctx.clip();
      picture();
      ctx.fillStyle = alpha(DUSK, 0.4 * smooth(span(p, 0, 0.16)));
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
      if (k > 0) {
        // the needle's light, trailing off behind it
        const a = Math.sin(Math.PI * k) ** 0.4;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(needle);
        ctx.globalCompositeOperation = 'lighter';
        const tail = Math.min(0.55, needle - from + 0.01);
        for (let i = 0; i < 22; i++) {
          ctx.fillStyle = alpha('#ff9a5c', 0.05 * a);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, far, -tail * ((i + 1) / 22) ** 1.7, 0);
          ctx.fill();
        }
        ctx.restore();
        for (const [edge, wide] of [[needle, 1], [back, 0.45]]) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(edge);
          light(ctx, far * 0.35, 0, far * 0.55, 15 * wide, a);
          light(ctx, far * 0.35, 0, far * 0.6, 4 * wide, a);
          ctx.restore();
        }
      }
    }
    const come = easeOut(span(p, 0, 0.2));
    const go = easeIn(span(p, 0.8, 1));
    const r = Math.min(W, H) * 0.33;
    ctx.save();
    ctx.globalAlpha = smooth(span(p, 0, 0.14)) * (1 - go);
    ctx.translate(cx, cy);
    ctx.scale(mix(0.72, 1, come) + go * 1.6, mix(0.72, 1, come) + go * 1.6);
    drawDial(ctx, { x: 0, y: 0, r, value: 9000 * k, max: 9000, step: 1000, div: 1000, unit: 'x1000 RPM', redFrom: 7500, lamp: k > 0.8 });
    ctx.restore();
    light(ctx, cx, cy, r * 2.2, r * 2.2, 0.35 * Math.sin(Math.PI * span(p, 0.7, 1)));
  },

  // Smoke streams through and carries the room away. The car holds its ground, then drives off into the wind.
  'wind-tunnel'({ ctx, W, H, p, picture, place, once }) {
    const k = span(p, 0, 0.74);
    if (k < 1) picture();
    const [mask, smoke] = windFront(mix(k, smooth(k), 0.6));
    ctx.imageSmoothingQuality = 'high';
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(mask, 0, 0, W, H);
    ctx.restore();
    if (k >= 1) ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.globalAlpha = 1 - span(p, 0.66, 0.8);
    ctx.drawImage(smoke, 0, 0, W, H);
    ctx.restore();

    const car = PHOTOS['wind-tunnel'];
    if (!car.naturalWidth) return;
    const [x0, y0] = place(80, 97); // exactly over the car in the picture
    const [x1, y1] = place(380, 162);
    const cw = x1 - x0;
    const ch = y1 - y0;
    const leave = (q) => span(q, 0.52, 1) ** 2.6 * (Math.max(W, cw) + cw) * 1.15;
    const shift = leave(p);
    if (shift > 0) once('go', () => audio.playTurboBOV(0.7));
    ctx.fillStyle = 'rgba(12,5,16,0.55)';
    ctx.beginPath();
    ctx.ellipse(x0 + cw / 2 - shift, y1 - ch * 0.02, cw * 0.47, ch * 0.07, 0, 0, TAU);
    ctx.save();
    ctx.globalAlpha = smooth(span(p, 0.2, 0.5));
    ctx.fill();
    ctx.restore();
    const blur = (shift - leave(p - 0.008)) * 0.9;
    ctx.save();
    for (let i = 0; i < 5; i++) {
      ctx.globalAlpha = 1 / (i + 1);
      ctx.drawImage(car, x0 - shift + (blur * i) / 5, y0, cw, ch);
      if (blur < 1) break;
    }
    ctx.restore();
    if (shift > 0) light(ctx, x0 + cw - shift + cw * 0.18, y0 + ch * 0.6, cw * 0.4, ch * 0.16, span(p, 0.52, 0.66) * 0.8);
  },

  // A power curve lights up across the picture, which then opens along it.
  'dyno-tuner'({ ctx, W, H, p, picture, once }) {
    const drawn = easeInOut(span(p, 0.02, 0.5));
    const open = easeInOut(span(p, 0.46, 1)) * H * 1.08;
    if (open > 0) once('split', () => audio.playTurboBOV(1));
    // real shape: slow start, boost arrives, peak, gentle fall
    const curve = (u) => H * (0.86 - 0.66 * (1 / (1 + Math.exp(-(u - 0.42) * 9))) + 0.6 * Math.max(0, u - 0.8) ** 1.2);
    const trace = (to, dy) => {
      ctx.moveTo(0, curve(0) + dy);
      for (let i = 1; i <= 90; i++) ctx.lineTo((i / 90) * to * W, curve((i / 90) * to) + dy);
    };
    const s = Math.min(W, H) / 800;
    const dim = smooth(span(p, 0, 0.18));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const [edge, dy] of [[-H * 2, -open], [H * 3, open]]) {
      if (open > 0) for (const [w, a] of [[90, 0.09], [56, 0.12], [28, 0.16]]) { // each half casts a soft shadow on the lab
        ctx.lineWidth = w * s;
        ctx.strokeStyle = `rgba(10,4,14,${a})`;
        ctx.beginPath();
        trace(1, dy);
        ctx.stroke();
      }
      ctx.save();
      ctx.beginPath();
      trace(1, dy);
      ctx.lineTo(W, edge);
      ctx.lineTo(0, edge);
      ctx.closePath();
      ctx.clip();
      picture(0, dy);
      ctx.fillStyle = alpha(DUSK, 0.55 * dim);
      ctx.fillRect(0, dy, W, H);
      ctx.strokeStyle = alpha(CREAM, 0.13 * dim); // graph paper
      ctx.lineWidth = 1;
      ctx.beginPath();
      const step = Math.max(W, H) / 12;
      for (let x = step; x < W; x += step) { ctx.moveTo(x, dy); ctx.lineTo(x, dy + H); }
      for (let y = H - step; y > 0; y -= step) { ctx.moveTo(0, y + dy); ctx.lineTo(W, y + dy); }
      ctx.stroke();
      if (edge > 0) { // warm light under the curve, as far as it has got
        const g = ctx.createLinearGradient(0, H * 0.2 + dy, 0, H + dy);
        g.addColorStop(0, 'rgba(255,170,100,0.55)');
        g.addColorStop(1, 'rgba(255,120,80,0)');
        ctx.fillStyle = g;
        const tip = drawn * W;
        const soft = Math.min(tip, W * 0.14) * (1 - span(p, 0.4, 0.5)); // its front edge fades out
        ctx.fillRect(0, dy, tip - soft, H);
        for (let i = 0; i < 24 && soft > 1; i++) {
          ctx.globalAlpha = 1 - (i + 0.5) / 24;
          ctx.fillRect(tip - soft + (soft * i) / 24, dy, soft / 24, H);
        }
        ctx.globalAlpha = 1;
      }
      ctx.restore();
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const [w, a] of [[44, 0.07], [26, 0.12], [13, 0.28]]) {
        ctx.lineWidth = w * s;
        ctx.strokeStyle = alpha('#ff9e5e', a);
        ctx.beginPath();
        trace(drawn, dy);
        ctx.stroke();
      }
      ctx.restore();
      ctx.lineWidth = 4 * s;
      ctx.strokeStyle = CREAM;
      ctx.beginPath();
      trace(drawn, dy);
      ctx.stroke();
    }
    const head = 1 - span(p, 0.46, 0.5); // the bright point drawing the line
    light(ctx, drawn * W, curve(drawn), 95 * s, 95 * s, head);
    light(ctx, drawn * W, curve(drawn), 420 * s, 12 * s, head * 0.8);
  },

  // Two turning shafts lock together in a flash, then draw apart and open the picture like a pair of doors.
  'drivetrain-joints'({ ctx, W, H, p, picture, room, once }) {
    const join = easeInOut(span(p, 0, 0.36));
    const pull = span(p, 0.5, 1);
    const size = Math.min(W * 0.62, H) * 0.42; // height of the flange on screen
    const apart = pull * pull * (1.7 - 0.7 * pull) * (W / 2 + size * 1.8);
    const flash = p < 0.34 ? 0 : (1 - span(p, 0.34, 0.62)) ** 2;
    if (join > 0.97) once('lock', () => audio.playShiftClunk());
    const sheet = parts.coupling;
    const [fw, fh] = [sheet.width, sheet.height / 10];
    const s = size / fh;
    const turn = (p * 7 + p * p * 6) / (Math.PI / 4); // in eighths of a turn, one bolt to the next
    const frame = Math.floor((turn - Math.floor(turn)) * 10) * fh;
    for (const side of [-1, 1]) {
      const edge = W / 2 + side * apart;
      ctx.save();
      ctx.beginPath();
      if (apart > 0) ctx.rect(side < 0 ? edge - W * 2 : edge, 0, W * 2, H);
      else ctx.rect(0, 0, W, H); // still shut: no seam
      ctx.clip();
      picture(side * apart, 0);
      room(side * apart, smooth(span(p, 0, 0.24))); // the small joint makes way for the big one
      if (apart > 0) fade(ctx, edge, 0, edge + side * W * 0.1, 0, GLOW, 0.4, side < 0 ? edge - W * 0.1 : edge, 0, W * 0.1, H, true);
      ctx.restore();
      if (apart > 0) fade(ctx, edge, 0, edge - side * W * 0.07, 0, '#0a040e', 0.6, side < 0 ? edge : edge - W * 0.07, 0, W * 0.07, H);
    }
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(W / 2 + side * (apart + (1 - join) * (W / 2 + size * 1.8)), H / 2);
      ctx.scale(side, 1);
      const long = fw * s;
      const g = ctx.createLinearGradient(0, -size * 0.2, 0, size * 0.62); // its shadow on the picture
      g.addColorStop(0, 'rgba(10,4,14,0)');
      g.addColorStop(0.55, 'rgba(10,4,14,0.45)');
      g.addColorStop(1, 'rgba(10,4,14,0)');
      ctx.fillStyle = g;
      ctx.fillRect(size * 0.1, -size * 0.2, W, size * 0.82);
      ctx.drawImage(sheet, fw - 12, frame, 8, fh, long - 2, -size / 2, W, size); // the shaft carries on past its picture
      ctx.drawImage(sheet, 0, frame, fw, fh, 0, -size / 2, long, size);
      ctx.restore();
    }
    if (flash > 0) {
      const grow = easeOut(span(p, 0.34, 0.62));
      light(ctx, W / 2, H / 2, size * 0.35, size * 1.1, flash);
      light(ctx, W / 2, H / 2, W * 0.55, size * 0.07, flash);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = alpha(GLOW, 0.5 * flash);
      ctx.lineWidth = size * 0.05 * (1 - grow) + 1;
      ctx.beginPath();
      ctx.ellipse(W / 2, H / 2, size * mix(0.1, 1.1, grow), size * mix(0.5, 1.5, grow), 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  },
};

/* ------------------------------------------------ playing it ------------------------------------------------ */
let playing = false;

/**
 * id: the game. from: the card picture's element. load(): opens the lab, called while the picture hides it.
 * done(): called once the lab is in full view.
 */
export function playGameTransition({ id, from, load, done }) {
  if (playing) return;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const W = window.innerWidth;
  const H = window.innerHeight;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const start = from.getBoundingClientRect();
  const img = document.createElement('canvas');
  let ready = false;
  try { ready = drawCover(id, img, Math.min(4, Math.max(W / COVER_W, H / COVER_H) * dpr)); } catch (err) { console.warn('transition picture failed', id, err); }
  if (!ready) { load(); done(); return; }

  playing = true;
  const canvas = canvasOf(Math.round(W * dpr), Math.round(H * dpr));
  canvas.className = 'game-transition';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');

  // Where a box of w x h shows the cover: filled without stretching, then zoomed in a touch.
  const fit = (w, h, zoom = 1) => {
    const s = Math.max(w / COVER_W, h / COVER_H) * zoom;
    return { s, x: (w - COVER_W * s) / 2, y: (h - COVER_H * s) / 2 };
  };
  let zoom = 1; // the picture keeps drifting closer, so it never stands still
  const picture = (dx = 0, dy = 0) => {
    const f = fit(W, H, zoom);
    ctx.drawImage(img, f.x + dx, f.y + dy, COVER_W * f.s, COVER_H * f.s);
  };
  const room = (dx, a) => {
    const f = fit(W, H, zoom);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(f.x + dx, f.y);
    ctx.scale(f.s, f.s);
    studio(ctx, COVER_W, COVER_H, 176);
    ctx.fillStyle = alpha(DUSK, 0.3);
    ctx.fillRect(0, 0, COVER_W, COVER_H);
    ctx.restore();
  };
  const place = (x, y) => { const f = fit(W, H, zoom); return [f.x + x * f.s, f.y + y * f.s]; };
  const heard = new Set();
  const once = (name, fn) => { if (!heard.has(name)) { heard.add(name); fn(); } };

  // The page moves too: the menu pushes in towards the card, and the lab settles into place.
  const moves = [];
  const move = (el, frames, seconds, easing) => { if (el && el.animate && !calm) moves.push(el.animate(frames, { duration: seconds * 1000, easing, fill: 'both' })); };
  const hub = from.closest('.hub-view');
  const stage = document.getElementById('game-view');
  const root = document.documentElement;
  root.classList.add('lab-opening');
  if (hub) {
    const r = hub.getBoundingClientRect();
    hub.style.transformOrigin = `${start.left + start.width / 2 - r.left}px ${start.top + start.height / 2 - r.top}px`;
    move(hub, [{ transform: 'none' }, { transform: 'scale(1.14)' }], GROW, 'cubic-bezier(.6,0,.3,1)');
  }

  let loaded = false;
  let raf = 0;
  const loadOnce = () => {
    if (loaded) return;
    loaded = true;
    load();
    move(stage, [{ transform: 'scale(1.07)' }, { transform: 'none' }], REVEAL, 'cubic-bezier(.2,.7,.2,1)');
  };
  function finish() {
    if (!playing) return;
    playing = false;
    cancelAnimationFrame(raf);
    canvas.remove();
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', finish);
    loadOnce();
    for (const m of moves) m.cancel();
    if (hub) hub.style.transformOrigin = '';
    root.classList.remove('lab-opening');
    done();
  }
  function onKey(e) {
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat) finish();
  }
  const opened = performance.now();
  // the second half of a double click on the card is not a wish to skip
  canvas.addEventListener('click', () => { if (performance.now() - opened > 400) finish(); });
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('resize', finish);

  function grow(k) {
    const e = easeInOut(k);
    const x = mix(start.left, 0, e);
    const y = mix(start.top, 0, e);
    const w = mix(start.width, W, e);
    const h = mix(start.height, H, e);
    const r = 20 * (1 - e);
    ctx.fillStyle = alpha(DUSK, 0.86 * smooth(k));
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(8,2,12,0.055)'; // it lifts off the page, so its shadow spreads
    for (let i = 1; i <= 7; i++) {
      const d = i * 9 * Math.sin(Math.PI * Math.min(1, k * 1.2));
      ctx.beginPath();
      ctx.roundRect(x - d, y - d * 0.5, w + d * 2, h + d * 2, r + d);
      ctx.fill();
    }
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.clip();
    const f = fit(w, h);
    ctx.drawImage(img, x + f.x, y + f.y, COVER_W * f.s, COVER_H * f.s);
    // a gleam slides across it
    ctx.translate(x + w * mix(-0.4, 1.5, smooth(k)), y + h / 2);
    ctx.rotate(0.35);
    light(ctx, 0, 0, w * 0.16, h * 1.1, 0.5 * Math.sin(Math.PI * k));
    ctx.restore();
  }

  const usable = (NEEDS[id] || []).every((name) => parts[name]);
  const scene = (usable && SCENES[id]) || sweep;
  let t = 0;
  let last = 0;
  function frame(now) {
    // a slow frame (the lab loading) pauses the picture instead of jumping it ahead
    if (last) t += Math.min(0.05, (now - last) / 1000);
    last = now;
    try {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (calm) {
        ctx.globalAlpha = 1 - clamp(t / 0.3);
        picture();
        loadOnce();
        if (t >= 0.3) { finish(); return; }
      } else if (t < GROW) {
        grow(t / GROW);
      } else if (!loaded) {
        picture();
        t = GROW;
        loadOnce();
      } else {
        const p = clamp((t - GROW) / REVEAL);
        if (p >= 1) { finish(); return; }
        zoom = 1 + 0.05 * p;
        scene({ ctx, W, H, p, picture, room, place, once });
        motes(ctx, W, H, t, Math.sin(Math.PI * p));
      }
    } catch (err) {
      console.error('transition stopped', id, err);
      finish();
      return;
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
}
