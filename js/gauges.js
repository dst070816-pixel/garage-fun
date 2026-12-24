// Every dial on the site: a real instrument with a machined bezel, printed face, lit needle and glass.
// drawDial (round dial), drawLcd (small readout), dashPlate (the panel they are bolted to).
// Faces and panels never change, so each is painted once and stamped from then on.
import { boltHead } from './render-kit.js?v=2';

const PI = Math.PI;
const TAU = PI * 2;
const START = PI * 0.75; // bottom left, sweeping 270 degrees clockwise
const SWEEP = PI * 1.5;
const SANS = '"Space Grotesk", "Helvetica Neue", Arial, sans-serif';
const MONO = '"JetBrains Mono", monospace';

const cache = new Map();
function stamp(ctx, key, x, y, w, h, paint) {
  const fonts = document.fonts?.check('700 12px "Space Grotesk"') ? 1 : 0; // repaint once the web font has arrived
  const id = `${key}|${fonts}`;
  let c = cache.get(id);
  if (!c) {
    if (cache.size > 60) cache.clear();
    c = document.createElement('canvas');
    const k = 2;
    c.width = Math.ceil(w * k);
    c.height = Math.ceil(h * k);
    const q = c.getContext('2d');
    q.scale(k, k);
    paint(q);
    cache.set(id, c);
  }
  ctx.drawImage(c, x, y, w, h);
}

const ring = (ctx, r, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); };

// Turned metal catches the light in streaks, so the bezel is shaded round the circle, not across it.
function turnedMetal(ctx, dark) {
  if (!ctx.createConicGradient) return dark ? '#30353c' : '#a9b0b9';
  const g = ctx.createConicGradient(-PI * 0.75, 0, 0);
  const tones = dark ? [150, 62, 34, 58, 96, 44, 30, 70, 150] : [255, 176, 96, 150, 226, 128, 84, 168, 255];
  tones.forEach((v, i) => g.addColorStop(i / (tones.length - 1), `rgb(${v},${v + 3},${v + 8})`));
  return g;
}

function paintFace(ctx, o) {
  const { r, max, step, minor, div, unit, redFrom, white } = o;
  const rim = Math.max(3, r * 0.1);
  const ink = white ? '#16191d' : '#f3efe4';
  const red = white ? '#c2201a' : '#ff4a3a';
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = r * 0.16;
  ctx.shadowOffsetY = r * 0.07;
  ring(ctx, r + rim, '#0b0d10');
  ctx.restore();
  ring(ctx, r + rim, turnedMetal(ctx, false));
  ring(ctx, r + rim * 0.74, turnedMetal(ctx, true));
  ring(ctx, r + rim * 0.3, turnedMetal(ctx, false));
  ring(ctx, r + rim * 0.1, '#050607');

  const g = ctx.createRadialGradient(0, -r * 0.2, r * 0.1, 0, 0, r);
  if (white) { g.addColorStop(0, '#fbfaf4'); g.addColorStop(0.8, '#e9e6da'); g.addColorStop(1, '#bdb9ac'); }
  else { g.addColorStop(0, '#22262b'); g.addColorStop(0.7, '#15181c'); g.addColorStop(1, '#090a0c'); }
  ring(ctx, r, g);
  if (!white && r > 30) {
    // the sunken middle of the face, turned in fine circles
    ring(ctx, r * 0.5, '#0f1114');
    ctx.lineWidth = 0.5;
    for (let q = r * 0.06; q < r * 0.49; q += 1.3) {
      ctx.strokeStyle = `rgba(255,255,255,${(Math.round(q / 1.3) % 2) * 0.035 + 0.012})`;
      ctx.beginPath(); ctx.arc(0, 0, q, 0, TAU); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.13)';
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.5, 0, TAU); ctx.stroke();
  }

  const at = (v) => START + (v / max) * SWEEP;
  if (redFrom < max) {
    ctx.strokeStyle = red;
    ctx.lineWidth = r * 0.055;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.925, at(redFrom), at(max)); ctx.stroke();
  }
  const count = Math.round((max / step) * minor);
  const size = Math.max(5.5, r * (o.digits || 0.17));
  ctx.font = `700 ${size}px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i <= count; i++) {
    const v = (i / minor) * step;
    const a = at(v);
    const whole = i % minor === 0;
    const half = !whole && minor % 2 === 0 && i % (minor / 2) === 0;
    const hot = v >= redFrom - 1e-6;
    ctx.strokeStyle = hot ? red : ink;
    ctx.lineWidth = r * (whole ? 0.032 : half ? 0.019 : 0.012);
    const inner = r * (whole ? 0.8 : half ? 0.845 : 0.875);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95);
    ctx.stroke();
    if (whole && size > 5.4 && !o.bare) {
      ctx.fillStyle = hot ? red : ink;
      ctx.fillText(String(Math.round(v / div)), Math.cos(a) * r * 0.65, Math.sin(a) * r * 0.65 + size * 0.04);
    }
  }
  if (unit) {
    ctx.fillStyle = white ? '#4a4e54' : '#b8b4a8';
    ctx.font = `500 ${Math.max(5, r * 0.105)}px ${SANS}`;
    ctx.fillText(unit, 0, r * (o.unitY ?? 0.33));
  }
}

function paintGlass(ctx, r) {
  // the bezel throws a shadow on the face
  const s = ctx.createRadialGradient(0, r * 0.07, r * 0.8, 0, r * 0.03, r * 1.02);
  s.addColorStop(0, 'rgba(0,0,0,0)');
  s.addColorStop(1, 'rgba(0,0,0,0.6)');
  ring(ctx, r, s);
  // a window reflected in the curved glass
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.95, PI * 1.03, PI * 1.72);
  ctx.quadraticCurveTo(-r * 0.05, -r * 0.38, -r * 0.945, -r * 0.09);
  ctx.closePath();
  const g = ctx.createLinearGradient(-r * 0.6, -r * 0.8, -r * 0.1, -r * 0.1);
  g.addColorStop(0, 'rgba(255,255,255,0.2)');
  g.addColorStop(1, 'rgba(255,255,255,0.015)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = r * 0.014;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.955, PI * 0.12, PI * 0.42); ctx.stroke();
}

function paintLcd(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#000000'); g.addColorStop(1, '#4b525c');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(0, 0, w, h, 3.5); ctx.fill();
  const f = ctx.createLinearGradient(0, 0, 0, h);
  f.addColorStop(0, '#120b04'); f.addColorStop(1, '#241608');
  ctx.fillStyle = f;
  ctx.beginPath(); ctx.roundRect(1, 1, w - 2, h - 2, 2.8); ctx.fill();
}

// A little lit display. ghost: the unlit segments behind the digits.
function lcdText(ctx, x, y, w, h, text, size, align = 'center', colour = '#ffb43c') {
  ctx.save();
  ctx.font = `700 ${size}px ${MONO}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = align;
  const tx = align === 'center' ? x + w / 2 : x + 7;
  const ty = y + h / 2 + size * 0.06;
  ctx.fillStyle = 'rgba(255,180,60,0.07)';
  ctx.fillText(text.replace(/[^\s.]/g, '8'), tx, ty);
  ctx.shadowColor = colour;
  ctx.shadowBlur = 5;
  ctx.fillStyle = colour;
  ctx.fillText(text, tx, ty, w - 10);
  ctx.restore();
}

// Round dial. o: { x, y, r, value, max, step (between numbers), minor (marks per step), div (value / div is printed),
//   unit, redFrom, lcd (text in the window), lamp (undefined = none, else lit or not), white (white face), bare (no numbers) }
export function drawDial(ctx, o) {
  const d = { minor: 5, div: 1, redFrom: Infinity, ...o };
  const { x, y, r } = d;
  const pad = r * 1.35;
  stamp(ctx, `face|${[r, d.max, d.step, d.minor, d.div, d.unit, d.redFrom, d.white, d.bare, d.digits, d.unitY]}`, x - pad, y - pad, pad * 2, pad * 2,
    (q) => { q.translate(pad, pad); paintFace(q, d); });
  ctx.save();
  ctx.translate(x, y);

  if (d.lcd !== undefined) {
    const w = r * 0.72;
    const h = r * 0.27;
    stamp(ctx, `lcd|${w}|${h}`, -w / 2, r * 0.53, w, h, (q) => paintLcd(q, w, h));
    lcdText(ctx, -w / 2, r * 0.53, w, h, String(d.lcd), r * 0.2);
  }
  if (d.lamp !== undefined) {
    const lx = 0;
    const ly = -r * 0.33;
    const lr = r * 0.062;
    ctx.fillStyle = '#6d747d';
    ctx.beginPath(); ctx.arc(lx, ly, lr * 1.35, 0, TAU); ctx.fill();
    const g = ctx.createRadialGradient(lx - lr * 0.3, ly - lr * 0.4, 0, lx, ly, lr);
    g.addColorStop(0, d.lamp ? '#fff1dc' : '#7a3a34');
    g.addColorStop(0.45, d.lamp ? '#ff4326' : '#3c1210');
    g.addColorStop(1, d.lamp ? '#d81508' : '#1c0706');
    if (d.lamp) { ctx.shadowColor = '#ff3a1c'; ctx.shadowBlur = r * 0.22; }
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(lx, ly, lr, 0, TAU); ctx.fill();
    ctx.shadowBlur = 0;
  }

  // needle: thin and tapered with a ridge down the middle, a tail to balance it, and its shadow on the face
  const a = START + Math.max(-0.008, Math.min(1.012, d.value / d.max)) * SWEEP;
  const tip = r * 0.86;
  const w = Math.max(1.1, r * 0.03);
  const outline = (side) => {
    ctx.beginPath();
    ctx.moveTo(-r * 0.2, 0);
    if (side <= 0) { ctx.lineTo(-r * 0.2, -w * 1.15); ctx.lineTo(0, -w); ctx.lineTo(tip, -w * 0.22); }
    ctx.lineTo(tip, 0);
    if (side >= 0) { ctx.lineTo(tip, w * 0.22); ctx.lineTo(0, w); ctx.lineTo(-r * 0.2, w * 1.15); }
    ctx.closePath();
  };
  ctx.save();
  ctx.translate(r * 0.018, r * 0.045);
  ctx.rotate(a);
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  outline(0); ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.rotate(a);
  const lit = Math.sin(a + PI * 0.75) > 0; // whichever side of the ridge faces the light is brighter
  if (!d.white) { ctx.shadowColor = 'rgba(255,70,30,0.55)'; ctx.shadowBlur = r * 0.06; }
  ctx.fillStyle = lit ? '#ff6a45' : '#d92c14';
  outline(-1); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = lit ? '#d92c14' : '#ff6a45';
  outline(1); ctx.fill();
  ctx.restore();
  stamp(ctx, `hub|${r}`, -r * 0.2, -r * 0.2, r * 0.4, r * 0.4, (q) => {
    q.translate(r * 0.2, r * 0.2);
    q.save();
    q.shadowColor = 'rgba(0,0,0,0.7)'; q.shadowBlur = r * 0.05; q.shadowOffsetY = r * 0.025;
    ring(q, r * 0.125, '#0a0b0d');
    q.restore();
    ring(q, r * 0.125, turnedMetal(q, true));
    const g = q.createRadialGradient(-r * 0.04, -r * 0.05, 0, 0, 0, r * 0.105);
    g.addColorStop(0, '#767d86'); g.addColorStop(0.35, '#2b2f35'); g.addColorStop(1, '#0c0d0f');
    ring(q, r * 0.1, g);
  });
  stamp(ctx, `glass|${r}`, -r, -r, r * 2, r * 2, (q) => { q.translate(r, r); paintGlass(q, r); });
  ctx.restore();
}

// Readout with a small printed label above the lit text.
export function drawLcd(ctx, x, y, w, h, label, text, colour) {
  ctx.save();
  ctx.fillStyle = '#b8b4a8';
  ctx.font = `500 9px ${SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(label, x + 1, y - 4);
  stamp(ctx, `lcd|${w}|${h}`, x, y, w, h, (q) => paintLcd(q, w, h));
  lcdText(ctx, x, y, w, h, text, Math.min(14, h * 0.6), 'center', colour);
  ctx.restore();
}

// Black crinkle-painted panel, bolted at the corners.
export function dashPlate(ctx, x, y, w, h) {
  const pad = 20;
  stamp(ctx, `plate|${w}|${h}`, x - pad, y - pad, w + pad * 2, h + pad * 2, (q) => {
    q.translate(pad, pad);
    q.save();
    q.shadowColor = 'rgba(0,0,0,0.6)'; q.shadowBlur = 14; q.shadowOffsetY = 6;
    q.fillStyle = '#1b1d21';
    q.beginPath(); q.roundRect(0, 0, w, h, 14); q.fill();
    q.restore();
    q.save();
    q.beginPath(); q.roundRect(0, 0, w, h, 14); q.clip();
    const g = q.createLinearGradient(0, 0, w * 0.35, h);
    g.addColorStop(0, '#34383e'); g.addColorStop(0.45, '#23262a'); g.addColorStop(1, '#141619');
    q.fillStyle = g;
    q.fillRect(0, 0, w, h);
    let seed = 11;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < (w * h) / 5; i++) {
      q.fillStyle = i % 2 ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.045)';
      q.fillRect(rnd() * w, rnd() * h, 0.6 + rnd() * 1.3, 0.6 + rnd() * 1.1);
    }
    q.restore();
    q.lineWidth = 1.2;
    const e = q.createLinearGradient(0, 0, 0, h);
    e.addColorStop(0, 'rgba(255,255,255,0.34)'); e.addColorStop(0.3, 'rgba(255,255,255,0.08)'); e.addColorStop(1, 'rgba(0,0,0,0.8)');
    q.strokeStyle = e;
    q.beginPath(); q.roundRect(0.8, 0.8, w - 1.6, h - 1.6, 13.4); q.stroke();
    for (const bx of [12, w - 12]) for (const by of [12, h - 12]) boltHead(q, bx, by, 4.2);
  });
}
