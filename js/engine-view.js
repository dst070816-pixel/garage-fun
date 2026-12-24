// Draws any engine from engine-physics.js, to scale, in two views:
//   drawEngineLong  - looking at the crank from the side (inline) or from above (V, W, boxer)
//   drawEngineFront - looking along the crank: rod swing, cams, chain and valves
//   drawFiringStrip - whose turn it is to fire; drawRotary - the 13B
// All motion comes from the crank angle; nothing here is animated on its own.
import { addTurning as turning } from './turning.js?v=1';
import {
  combustion, sparkPlug, piston, conRod, crankPin, boltHead, tube, cylinderBore, withShadow,
} from './render-kit.js?v=2';
import {
  RAD, CAMS, cycleOf, wristDistance, camLobe, valveLift, flameGlow, sparkAdvance, wrap,
  ROTARY, housingPoint, flankPoint, rotorPose, chamberPhase,
} from './engine-physics.js?v=1';

const PI = Math.PI;

/* ------------------------------------------------ 3D engine, with the flat drawings below as the backup ------------------------------------------------ */
let model3d = null; // null = still loading, false = not possible on this device
let loading = null;
const load3D = () => {
  loading = loading || import('./engine3d.js?v=2').then((m) => { model3d = m; }, (err) => { console.warn('3D engines not available', err); model3d = false; });
};

// The lit bay the engine stands in.
let bay = null;
function drawBay(ctx, x, y, w, h) {
  if (!bay || bay.w !== w || bay.h !== h) {
    const c = document.createElement('canvas');
    c.width = w * 2; c.height = h * 2;
    const q = c.getContext('2d');
    q.scale(2, 2);
    const g = q.createRadialGradient(w * 0.46, h * 0.4, 10, w / 2, h / 2, w * 0.68);
    g.addColorStop(0, '#77808c'); g.addColorStop(0.45, '#434b56'); g.addColorStop(1, '#171b21');
    q.fillStyle = g;
    q.beginPath(); q.roundRect(0, 0, w, h, 12); q.fill();
    q.clip();
    const s = q.createRadialGradient(w / 2, 0, 4, w / 2, 0, w * 0.5); // the engine's soft shadow on the ground
    s.addColorStop(0, 'rgba(0,0,0,0.5)'); s.addColorStop(1, 'rgba(0,0,0,0)');
    q.save(); q.translate(0, h - 34); q.scale(1, 0.13); q.fillStyle = s; q.fillRect(0, -w, w, w * 2); q.restore();
    q.strokeStyle = 'rgba(0,0,0,0.75)'; q.lineWidth = 5;
    q.beginPath(); q.roundRect(0, 0, w, h, 12); q.stroke();
    q.strokeStyle = 'rgba(255,255,255,0.16)'; q.lineWidth = 1;
    q.beginPath(); q.roundRect(3, 3, w - 6, h - 6, 9.5); q.stroke();
    bay = { c, w, h };
  }
  ctx.drawImage(bay.c, x, y, w, h);
}

// Draws an engine ('rotary' or one from buildEngine) in its bay. frame = the bay, box = the room for the engine.
export function drawEngine(ctx, eng, frame, box, st, look) {
  load3D();
  drawBay(ctx, frame.x, frame.y, frame.w, frame.h);
  const front = look.frontView && eng !== 'rotary';
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(frame.x, frame.y, frame.w, frame.h, 12);
  ctx.clip();
  let labels = null;
  if (model3d) {
    try { labels = model3d.draw3D(ctx, eng, box, st, { front, turn: look.turn }); } catch (err) { console.warn('3D engines not available', err); model3d = false; }
  }
  if (model3d === null) {
    ctx.fillStyle = '#e6ebf1';
    ctx.font = 'bold 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('Rolling the engine in...', box.x + box.w / 2, box.y + box.h / 2);
  } else if (labels) {
    ctx.font = FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const l of labels) {
      ctx.fillStyle = 'rgba(10,12,16,0.78)';
      const w = Math.max(16, ctx.measureText(l.text).width + 9);
      ctx.beginPath(); ctx.roundRect(l.x - w / 2, l.y - 8, w, 16, 8); ctx.fill();
      ctx.fillStyle = l.c && st.running ? strokeOf(cycleOf(l.c, st.crankAngle)).color : '#ffffff';
      ctx.fillText(l.text, l.x, l.y + 0.5);
    }
    if (front) strokeNames(ctx, eng, box, st);
    if (!look.turned) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = 'bold 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText('DRAG TO TURN', frame.x + frame.w - 12, frame.y + 20);
    }
  } else if (eng === 'rotary') drawRotary(ctx, box, st);
  else if (front) drawEngineFront(ctx, eng, box, st);
  else drawEngineLong(ctx, eng, box, st);
  ctx.restore();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

export const addTurning = (canvas, frame, look) => turning(canvas, frame, look, { ready: () => !!model3d });
const IN = '#5aa0ff';
const EX = '#ff8a3a';
const FONT = 'bold 10px "JetBrains Mono", monospace';
export const STROKES = [
  { name: 'BANG', color: '#ffd23f' }, { name: 'BLOW', color: '#c9a48a' },
  { name: 'SUCK', color: '#7db8ff' }, { name: 'SQUASH', color: '#b79bff' },
];
export const strokeOf = (cyc) => STROKES[Math.min(3, Math.floor(cyc / PI))];

function steel(ctx, x, y, w, h, light = 0) {
  if (h < 0) { y += h; h = -h; }
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  const c = (v) => { const k = Math.round(Math.max(0, Math.min(255, v + light * 45))); return `rgb(${k},${k + 6},${k + 14})`; };
  g.addColorStop(0, c(70)); g.addColorStop(0.3, c(196)); g.addColorStop(0.55, c(150)); g.addColorStop(1, c(48));
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(8,10,14,0.8)';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(x, y, w, h);
}

// Colour of whatever is in the cylinder right now (blue = fresh mixture, brown = burnt gas).
function fillGas(ctx, x, y, w, h, cyc, st) {
  if (h <= 0) return;
  const squash = cyc > PI * 3 ? (cyc - PI * 3) / PI : 0;
  let col;
  if (cyc > PI * 2) col = `rgba(80,150,255,${(0.14 + squash * 0.4) * (st.running ? 1 : 0.4)})`;
  else col = `rgba(150,105,75,${(cyc < PI ? 0.4 : 0.4 - ((cyc - PI) / PI) * 0.22) * (st.running ? 1 : 0.3)})`;
  ctx.fillStyle = col;
  ctx.fillRect(x, y, w, h);
  const glow = st.sparkOn ? flameGlow(cyc, sparkAdvance(st.rpm, st.boost)) : 0;
  if (glow > 0) combustion(ctx, x, y, w, h, glow * (0.5 + st.throttle * 0.5), st.rich);
}
const sparking = (cyc, st) => st.sparkOn && wrap(cyc + sparkAdvance(st.rpm, st.boost), PI * 4) < 14 * RAD;

const TAPPET = 38; // valve seat to top of the closed tappet, mm
const HEAD = TAPPET + 17 + 30; // room for the head, valves and cams above the deck

function lobes(eng, st) {
  const cam = CAMS[st.cam || eng.cam];
  return { in: camLobe(cam, 'in'), ex: camLobe(cam, 'ex') };
}

// One valve standing on the deck at (x, 0) with up = -y, plus its spring and tappet.
function valve(ctx, x, lift, r, tint) {
  ctx.strokeStyle = '#aeb7c3';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); // the spring really squashes as the valve opens
  for (let k = 0; k <= 8; k++) ctx.lineTo(x + (k % 2 ? 7 : -7), -13 - (k / 8) * (TAPPET - 18 - lift));
  ctx.stroke();
  ctx.fillStyle = '#d5dbe3';
  ctx.fillRect(x - 1.8, lift - TAPPET + 4, 3.6, TAPPET - 5);
  ctx.fillStyle = tint;
  ctx.beginPath();
  ctx.moveTo(x - 2, lift - 7); ctx.lineTo(x + 2, lift - 7);
  ctx.lineTo(x + r, lift - 1); ctx.lineTo(x + r, lift + 1.5);
  ctx.lineTo(x - r, lift + 1.5); ctx.lineTo(x - r, lift - 1);
  ctx.closePath(); ctx.fill();
  steel(ctx, x - 10, lift - TAPPET, 20, 6, 0.6);
}

/* ------------------------------------------------ side / top view ------------------------------------------------ */
export function drawEngineLong(ctx, eng, box, st) {
  const top = eng.vAngle > 0;
  const comp = top ? Math.sin : Math.cos; // the part of a crank movement you can see from this side
  const B = eng.bore;
  const vis = (c) => Math.abs(comp(c.tilt * RAD));
  const maxF = Math.max(...eng.cylinders.map(vis));
  const cw = eng.r + B * 0.26;
  const reach = (eng.deck + HEAD) * maxF;
  const xs = eng.cylinders.map((c) => c.x);
  const span = Math.max(...xs) + 1;
  const minPitch = B * (eng.pitch || 1.14);
  const chainW = 22;
  const s = Math.min(box.h / (top ? reach * 2 : reach + cw + 4), (box.w - chainW) / (span * minPitch));
  const pitch = Math.min((box.w - chainW) / span, B * s * (eng.pitch || 1.14) * 1.35);
  const X = (u) => box.x + chainW + (box.w - chainW - span * pitch) / 2 + (u + 0.5) * pitch;
  const cy = top ? box.y + box.h / 2 : box.y + box.h - (cw + 2) * s;
  const lob = lobes(eng, st);
  const rodW = Math.min(B * 0.2, (pitch / s) * 0.2);
  const inFrame = (c, fn) => { // mm, crank centre at 0, bore pointing to -y, squashed by the viewing angle
    const f = comp(c.tilt * RAD);
    ctx.save();
    ctx.translate(X(c.x), cy);
    ctx.scale(s, s * f);
    fn(cycleOf(c, st.crankAngle), f);
    ctx.restore();
  };
  // steepest rows are furthest from the eye in the top view
  const order = [...eng.cylinders].sort((a, b) => vis(b) - vis(a));

  // --- chain (seen edge-on) and camshafts ---
  const chainX = X(Math.min(...xs)) - pitch / 2 - 11;
  const camD = eng.deck + TAPPET + 17;
  const tilts = [...new Set(eng.cylinders.map((c) => c.tilt))];

  for (const c of order) {
    inFrame(c, (cyc) => {
      const wrist = wristDistance(cyc, eng.r, eng.rod);
      const crownY = -(wrist + eng.crown);
      const deckY = -eng.deck;
      const h = eng.stroke + eng.crown * 1.75;
      cylinderBore(ctx, -B / 2, deckY, B, h);
      ctx.fillStyle = '#59636f';
      ctx.fillRect(-B / 2 - 3, deckY - 12, B + 6, 12);
      const li = valveLift(cyc, lob.in);
      const le = valveLift(cyc, lob.ex);
      const vx = B * 0.25;
      // ports light up while gas is flowing
      ctx.fillStyle = `rgba(90,160,255,${0.18 + (li / 12) * 0.8})`;
      ctx.fillRect(-vx - B * 0.17, deckY - 12, B * 0.34, 11);
      ctx.fillStyle = `rgba(255,138,58,${0.18 + (le / 12) * 0.8})`;
      ctx.fillRect(vx - B * 0.17, deckY - 12, B * 0.34, 11);
      fillGas(ctx, -B / 2, deckY, B, crownY - deckY + 2, cyc, st);
      ctx.save();
      ctx.translate(0, deckY);
      valve(ctx, -vx, li, B * 0.17, IN);
      valve(ctx, vx, le, B * 0.17, EX);
      sparkPlug(ctx, 0, 2, 1.1, sparking(cyc, st));
      ctx.restore();

      // piston, cut open so the wrist pin shows
      const ph = eng.crown * 1.6;
      const g = ctx.createLinearGradient(-B / 2, 0, B / 2, 0);
      g.addColorStop(0, '#6f7884'); g.addColorStop(0.25, '#f1f4f8'); g.addColorStop(0.6, '#c3cad3'); g.addColorStop(1, '#5d6570');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(-B / 2 + 0.8, crownY, B - 1.6, ph, [2, 2, 5, 5]);
      ctx.fill();
      ctx.fillStyle = 'rgba(25,28,34,0.85)';
      for (const k of [0.13, 0.25, 0.37]) ctx.fillRect(-B / 2 + 0.8, crownY + eng.crown * k, B - 1.6, 2);
      ctx.fillStyle = '#12161c';
      ctx.beginPath();
      ctx.roundRect(-B * 0.2, crownY + eng.crown * 0.55, B * 0.4, ph, 5);
      ctx.fill();
      steel(ctx, -B * 0.36, -wrist - B * 0.11, B * 0.72, B * 0.22, 0.4);
    });
  }

  // cam lobes: their edge is exactly the valve lift away from the base circle, so they always touch the tappet
  for (const t of tilts) {
    const row = eng.cylinders.filter((c) => c.tilt === t);
    const f = comp(t * RAD);
    const camY = cy - camD * s * f;
    const last = X(Math.max(...row.map((c) => c.x))) + pitch * 0.45;
    tube(ctx, chainX, camY, last, camY, Math.max(3, 15 * s * Math.abs(f)), '#8d96a2', { cap: 'butt' });
    for (const c of row) {
      inFrame(c, (cyc) => {
        for (const [k, x] of [['in', -B * 0.25], ['ex', B * 0.25]]) {
          const down = 17 + valveLift(cyc, lob[k]);
          const up = 17 + valveLift(cyc + PI * 2, lob[k]);
          steel(ctx, x - 7, -camD - up, 14, up + down, 0.3);
          ctx.fillStyle = k === 'in' ? IN : EX;
          ctx.globalAlpha = 0.45;
          ctx.fillRect(x - 7, -camD - up, 14, up + down);
          ctx.globalAlpha = 1;
        }
      });
    }
  }

  // --- crankshaft: one solid part, main journals + webs + pins ---
  const pinR = B * 0.24;
  const mainR = B * 0.28;
  const webT = Math.min(B * 0.13, (pitch / s) * 0.13) * s;
  const ends = [chainX - 8, X(Math.max(...xs)) + pitch / 2 + 6];
  tube(ctx, ends[0], cy, ends[1], cy, mainR * 2 * s, '#8d96a2', { cap: 'butt' });
  const parts = eng.throws.map((t) => {
    const a = t.pin + st.crankAngle;
    // depth: how far the pin is towards the viewer. Front of engine is on the left.
    return { t, a, up: eng.r * comp(a), depth: top ? Math.cos(a) : -Math.sin(a) };
  });
  const web = (x, w, p) => {
    let hi = p.up + pinR * 1.2;
    let lo = p.up - pinR * 1.2;
    for (let k = -1.15; k <= 1.16; k += 0.23) {
      const v = cw * comp(p.a + PI + k);
      hi = Math.max(hi, v); lo = Math.min(lo, v);
    }
    steel(ctx, x, cy - hi * s, w, (hi - lo) * s, p.depth * 0.5 - 0.35);
  };
  parts.sort((p, q) => p.depth - q.depth);
  for (const p of parts) {
    const others = parts.filter((o) => o !== p);
    const splitL = others.some((o) => o.t.x1 < p.t.x0 && p.t.x0 - o.t.x1 < 0.3); // split pin: shares its web
    const splitR = others.some((o) => o.t.x0 > p.t.x1 && o.t.x0 - p.t.x1 < 0.3);
    const xa = X(p.t.x0) - rodW * 0.58 * s;
    const xb = X(p.t.x1) + rodW * 0.58 * s;
    ctx.fillStyle = '#06080b'; // no shaft between the webs, only the pin
    ctx.fillRect(xa, cy - mainR * s - 1, xb - xa, mainR * 2 * s + 2);
    steel(ctx, xa, cy - (p.up + pinR) * s, xb - xa, pinR * 2 * s, p.depth * 0.5 + 0.3);
    if (!splitL) web(xa - webT, webT, p);
    if (!splitR) web(xb, webT, p);
  }

  // --- con rods: real length, so what you see is the true slope of the rod ---
  for (const c of order) {
    inFrame(c, (cyc, f) => {
      const wrist = -wristDistance(cyc, eng.r, eng.rod);
      const pin = -(eng.r * comp(c.pin + st.crankAngle)) / f;
      steel(ctx, -rodW * 0.32, wrist, rodW * 0.64, pin - wrist, 0.1);
      steel(ctx, -rodW / 2, wrist - B * 0.14, rodW, B * 0.28, 0.5);
      const big = (pinR * 1.3) / Math.abs(f); // big end is round, so it is not squashed by the view
      steel(ctx, -rodW / 2, pin - big, rodW, big * 2, 0.35);
      ctx.fillStyle = 'rgba(10,12,16,0.75)';
      ctx.fillRect(-rodW / 2, pin - 0.8, rodW, 1.6); // cap split line
    });
  }

  // --- chain, edge-on: small crank sprocket, cam sprocket twice the size = half the speed ---
  for (const t of tilts) {
    const f = comp(t * RAD);
    const camY = cy - camD * s * f;
    if (!eng.gearDrive) {
    ctx.strokeStyle = '#2b313a';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(chainX, cy); ctx.lineTo(chainX, camY); ctx.stroke();
    ctx.strokeStyle = '#d9b23a';
    ctx.lineWidth = 3;
    ctx.setLineDash([4, 3]);
    ctx.lineDashOffset = wrap(st.crankAngle * 16 * s, 7) * Math.sign(f);
    ctx.stroke();
    ctx.setLineDash([]);
    }
    const sh = 33 * s * Math.max(0.35, Math.abs(f));
    steel(ctx, chainX - 4, camY - sh, 8, sh * 2, 0);
  }
  steel(ctx, chainX - 4, cy - 16.5 * s, 8, 33 * s, 0.2);

  // --- numbers, plus a flash of the stroke colour ---
  ctx.font = FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const c of eng.cylinders) {
    const f = comp(c.tilt * RAD);
    const cyc = cycleOf(c, st.crankAngle);
    const y = cy - (eng.deck - 9) * s * f;
    const x = X(c.x) - B * 0.5 * s + 8;
    ctx.fillStyle = 'rgba(6,8,11,0.8)';
    ctx.beginPath(); ctx.arc(x, y, 7.5, 0, PI * 2); ctx.fill();
    ctx.fillStyle = st.running ? strokeOf(cyc).color : '#ffffff';
    ctx.fillText(String(c.n), x, y + 0.5);
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

/* ------------------------------------------------ front view ------------------------------------------------ */
function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => {
    const out = [];
    for (const q of list) {
      while (out.length > 1) {
        const [a, b] = out.slice(-2);
        if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(q);
    }
    out.pop();
    return out;
  };
  return [...half(p), ...half(p.reverse())];
}

export function drawEngineFront(ctx, eng, box, st) {
  const B = eng.bore;
  const lob = lobes(eng, st);
  // the cylinders on the front crank throw (a boxer has one throw per piston, so take both)
  const first = eng.cylinders.find((c) => c.i === 0 && c.row === 0);
  const partner = eng.cylinders.find((c) => c.i === 0 && Math.abs(Math.abs(c.tilt - first.tilt) - eng.vAngle) < 0.1 && c !== first);
  const shown = partner ? [partner, first] : [first];
  const pinR = B * 0.24;
  const cw = eng.r + B * 0.26;
  const splay = 14 * RAD; // each valve leans out, giving the roof of the chamber its tent shape
  const seat = B * 0.23;
  const roof = B * 0.5 * Math.tan(splay);

  // fit to box
  let [x0, x1, y0, y1] = [-cw, cw, -cw, cw];
  for (const c of shown) for (const w of [-B * 0.95, B * 0.95]) {
    const t = c.tilt * RAD;
    const d = eng.deck + HEAD + roof - 4;
    const px = w * Math.cos(t) + d * Math.sin(t);
    const py = w * Math.sin(t) - d * Math.cos(t);
    x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
  }
  const s = Math.min(box.w / (x1 - x0), box.h / (y1 - y0));
  const cx = box.x + box.w / 2 - ((x0 + x1) / 2) * s;
  const cy = box.y + box.h / 2 - ((y0 + y1) / 2) * s;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);

  for (const c of shown) {
    const cyc = cycleOf(c, st.crankAngle);
    ctx.save();
    ctx.rotate(c.tilt * RAD);
    const crownY = -(wristDistance(cyc, eng.r, eng.rod) + eng.crown);
    const deckY = -eng.deck;
    cylinderBore(ctx, -B / 2, deckY, B, eng.stroke + eng.crown * 1.2);
    // head with a tent-shaped combustion chamber
    ctx.fillStyle = '#59636f';
    ctx.fillRect(-B * 0.72, deckY - 30 - roof, B * 1.44, 30 + roof);
    const chamber = () => {
      ctx.beginPath();
      ctx.moveTo(-B / 2, deckY); ctx.lineTo(0, deckY - roof); ctx.lineTo(B / 2, deckY);
      ctx.lineTo(B / 2, crownY + 2); ctx.lineTo(-B / 2, crownY + 2); ctx.closePath();
    };
    ctx.save();
    chamber();
    ctx.fillStyle = '#0a0d12';
    ctx.fill();
    ctx.clip();
    fillGas(ctx, -B / 2, deckY - roof, B, crownY - deckY + roof + 2, cyc, st);
    ctx.restore();

    for (const [k, side, tint] of [['in', -1, IN], ['ex', 1, EX]]) {
      const lift = valveLift(cyc, lob[k]);
      ctx.save();
      ctx.translate(side * seat, deckY - roof * 0.54);
      ctx.rotate(side * splay);
      // port
      ctx.strokeStyle = k === 'in' ? `rgba(90,160,255,${0.25 + (lift / 12) * 0.75})` : `rgba(255,138,58,${0.25 + (lift / 12) * 0.75})`;
      ctx.lineWidth = B * 0.2;
      ctx.beginPath(); ctx.moveTo(0, -3); ctx.quadraticCurveTo(0, -16, side * B * 0.42, -20); ctx.stroke();
      valve(ctx, 0, lift, B * 0.19, tint);
      // cam: base circle + nose circle, turning at exactly half crank speed
      ctx.translate(0, -TAPPET - lob[k].base);
      const L = lob[k];
      const spin = (cyc - L.peak) / 2; // 0 = nose pointing straight at the valve
      ctx.save();
      ctx.rotate(PI / 2 + spin);
      const g = ctx.createRadialGradient(-5, -5, 2, 0, 0, 30);
      g.addColorStop(0, '#f3f6fa'); g.addColorStop(1, tint);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, L.base, L.half, PI * 2 - L.half);
      ctx.arc(L.e, 0, L.nose, -L.half, L.half);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(8,10,14,0.9)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.restore();
      // sprocket (twice the teeth of the crank's)
      ctx.strokeStyle = 'rgba(217,178,58,0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 26, 0, PI * 2); ctx.stroke();
      ctx.rotate(spin);
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let q = 0; q < 3; q++) { const a = (q * PI) / 3; ctx.moveTo(-26 * Math.cos(a), -26 * Math.sin(a)); ctx.lineTo(26 * Math.cos(a), 26 * Math.sin(a)); }
      ctx.globalAlpha = 0.35; ctx.stroke(); ctx.globalAlpha = 1;
      boltHead(ctx, 0, 0, 5);
      ctx.restore();
    }
    sparkPlug(ctx, 0, deckY - roof + 3, 1.5, sparking(cyc, st));

    if (!eng.gearDrive) { // timing chain round the crank sprocket and both cam sprockets
      const pts = [];
      const camUp = TAPPET + 17;
      const camX = seat + Math.sin(splay) * camUp;
      const camY = deckY - roof * 0.54 - Math.cos(splay) * camUp;
      for (const [px, py, r] of [[0, 0, 13], [-camX, camY, 26], [camX, camY, 26]]) {
        for (let q = 0; q < 40; q++) pts.push([px + r * Math.cos((q * PI) / 20), py + r * Math.sin((q * PI) / 20)]);
      }
      ctx.beginPath();
      for (const q of hull(pts)) ctx.lineTo(q[0], q[1]);
      ctx.closePath();
      ctx.strokeStyle = 'rgba(20,24,30,0.85)'; ctx.lineWidth = 5; ctx.stroke();
      ctx.strokeStyle = '#d9b23a'; ctx.lineWidth = 2.6;
      ctx.setLineDash([5, 3]);
      ctx.lineDashOffset = -wrap(st.crankAngle * 13, 8);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  // crank webs: the other throws sit faintly behind, so you can see the crank's shape (plus sign, straight line...)
  const throwShape = (a, faint) => {
    ctx.save();
    ctx.rotate(a); // 0 = pin straight up, turning clockwise
    const g = ctx.createLinearGradient(-cw, 0, cw, 0);
    g.addColorStop(0, '#59616c'); g.addColorStop(0.4, '#aab3bf'); g.addColorStop(1, '#3a414b');
    ctx.fillStyle = g;
    ctx.globalAlpha = faint ? 0.28 : 1;
    ctx.beginPath();
    ctx.arc(0, -eng.r, pinR * 1.25, PI, 0);
    ctx.arc(0, 0, cw, PI / 2 - 1.15, PI / 2 + 1.15);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,10,14,0.85)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.restore();
  };
  const mine = eng.throws.filter((t) => t.cyls.some((c) => shown.includes(c)));
  for (const t of eng.throws) if (!mine.includes(t)) throwShape(t.pin + st.crankAngle, true);
  for (const t of eng.throws) if (!mine.includes(t)) {
    const a = t.pin + st.crankAngle;
    ctx.globalAlpha = 0.5;
    crankPin(ctx, eng.r * Math.sin(a), -eng.r * Math.cos(a), pinR * 0.7);
    ctx.globalAlpha = 1;
  }
  for (const t of mine) throwShape(t.pin + st.crankAngle, false);
  boltHead(ctx, 0, 0, 13, '#d9b23a');

  for (const c of shown) {
    const cyc = cycleOf(c, st.crankAngle);
    const wrist = -wristDistance(cyc, eng.r, eng.rod);
    ctx.save();
    ctx.rotate(c.tilt * RAD);
    piston(ctx, 0, wrist - eng.crown, B - 1.5, eng.crown / 0.68);
    conRod(ctx, 0, wrist, eng.r * Math.sin(cyc), -eng.r * Math.cos(cyc), B / 55);
    crankPin(ctx, eng.r * Math.sin(cyc), -eng.r * Math.cos(cyc), pinR * 0.7);
    crankPin(ctx, 0, wrist, B * 0.08);
    ctx.restore();
  }
  ctx.restore();

  strokeNames(ctx, eng, box, st);
}

// What the cylinders in the front view are doing right now.
function strokeNames(ctx, eng, box, st) {
  const first = eng.cylinders.find((c) => c.i === 0 && c.row === 0);
  const partner = eng.cylinders.find((c) => c.i === 0 && Math.abs(Math.abs(c.tilt - first.tilt) - eng.vAngle) < 0.1 && c !== first);
  const shown = partner ? [partner, first] : [first];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = 'bold 12px "JetBrains Mono", monospace';
  shown.forEach((c) => {
    const k = strokeOf(cycleOf(c, st.crankAngle));
    const right = c.tilt > 0 || !partner;
    const x = right ? box.x + box.w - 44 : box.x + 44;
    const y = box.y + box.h - 14;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`CYL ${c.n}`, x, y - 14);
    ctx.fillStyle = st.running ? k.color : '#7b8696';
    ctx.fillText(st.running ? k.name : 'STOPPED', x, y);
  });
  ctx.textAlign = 'left';
}

/* ------------------------------------------------ firing order strip ------------------------------------------------ */
// marks: [{ label, at (radians) }], spaced by true crank angle, so an uneven engine looks uneven.
export function drawFiringStrip(ctx, x, y, w, marks, period, angle, lit) {
  const pos = wrap(angle, period);
  ctx.fillStyle = '#10141b';
  ctx.beginPath(); ctx.roundRect(x, y, w, 22, 6); ctx.fill();
  const X = (a) => x + 12 + (a / period) * (w - 24);
  ctx.strokeStyle = '#38414e';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x + 8, y + 11); ctx.lineTo(x + w - 8, y + 11); ctx.stroke();
  ctx.font = FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const m of marks) {
    const glow = lit ? Math.max(0, 1 - wrap(pos - m.at, period) / (PI * 0.6)) : 0;
    ctx.fillStyle = glow > 0 ? `rgba(255,${Math.round(150 + glow * 90)},${Math.round(40 + glow * 120)},${0.35 + glow * 0.65})` : '#2a323e';
    ctx.beginPath(); ctx.arc(X(m.at), y + 11, 9 + glow * 1.5, 0, PI * 2); ctx.fill();
    ctx.fillStyle = glow > 0.4 ? '#16161a' : '#dfe5ee';
    ctx.fillText(m.label, X(m.at), y + 11.5);
  }
  ctx.fillStyle = '#ff4d4d';
  ctx.fillRect(X(pos) - 1, y + 1, 2, 20);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}
export const firingMarks = (eng) => eng.byFire.map((c) => ({ label: String(c.n), at: c.fire }));

/* ------------------------------------------------ rotary ------------------------------------------------ */
function gearRing(ctx, r, teeth, depth) {
  ctx.beginPath();
  for (let k = 0; k <= teeth * 4; k++) {
    const a = (k / (teeth * 4)) * PI * 2;
    const q = r + (k % 4 < 2 ? depth : -depth);
    ctx.lineTo(q * Math.cos(a), q * Math.sin(a));
  }
  ctx.closePath();
}
export function drawRotary(ctx, box, st) {
  const { e } = ROTARY;
  const s = Math.min(box.w / 2 / 226, box.h / 288);
  for (let r = 0; r < 2; r++) {
    const shaft = st.crankAngle + r * PI; // the two rotors are half a turn apart
    const cx = box.x + box.w * (r ? 0.75 : 0.25);
    const cy = box.y + box.h / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);
    ctx.rotate(-PI / 2); // long axis upright, plugs on the right, ports on the left, turning clockwise
    const path = (grow) => {
      ctx.beginPath();
      for (let k = 0; k < 90; k++) {
        const p = housingPoint((k / 90) * PI * 2);
        const l = Math.hypot(p[0], p[1]);
        ctx.lineTo(p[0] * (1 + grow / l), p[1] * (1 + grow / l));
      }
      ctx.closePath();
    };
    withShadow(ctx, () => {
      const g = ctx.createRadialGradient(30, -40, 10, 0, 0, 150);
      g.addColorStop(0, '#c3cad4'); g.addColorStop(0.6, '#6a727e'); g.addColorStop(1, '#2a3038');
      ctx.fillStyle = g; path(22); ctx.fill();
    }, 12, 2, 6, 0.55);
    for (let k = 0; k < 10; k++) {
      const p = housingPoint((k / 10) * PI * 2 + 0.31);
      const l = Math.hypot(p[0], p[1]);
      boltHead(ctx, p[0] * (1 + 13 / l), p[1] * (1 + 13 / l), 4);
    }
    path(3); ctx.fillStyle = '#e4e9f0'; ctx.fill();
    path(0); ctx.fillStyle = '#07090c'; ctx.fill();

    const pose = rotorPose(shaft);
    const place = ([x, y]) => [
      pose.x + x * Math.cos(pose.rot) - y * Math.sin(pose.rot), pose.y + x * Math.sin(pose.rot) + y * Math.cos(pose.rot)];
    const adv = sparkAdvance(st.rpm, st.boost);
    // three chambers per rotor, each on a different step
    for (let i = 0; i < 3; i++) {
      const ph = chamberPhase(shaft, i);
      const a0 = shaft / 3 + (i * PI * 2) / 3;
      ctx.beginPath();
      for (let k = 0; k <= 30; k++) { const p = housingPoint(a0 + ((k / 30) * PI * 2) / 3); ctx.lineTo(p[0], p[1]); }
      for (let k = 20; k >= 0; k--) { const p = place(flankPoint(i, k / 20)); ctx.lineTo(p[0], p[1]); }
      ctx.closePath();
      const step = Math.floor(ph / (PI * 1.5));
      ctx.fillStyle = !st.running ? 'rgba(70,80,95,0.4)'
        : ['rgba(150,95,60,0.75)', 'rgba(120,95,80,0.55)', 'rgba(70,135,235,0.5)', 'rgba(120,95,235,0.75)'][step];
      ctx.fill();
      const since = wrap(ph + adv, PI * 6);
      const glow = st.sparkOn && since < PI ? Math.min(1, since / 0.3) * (1 - since / PI) : 0;
      if (glow > 0) {
        const g = ctx.createRadialGradient(0, 88, 2, 0, 88, 40 + since * 32);
        const a = glow * (0.55 + st.throttle * 0.45);
        g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.4, `rgba(255,190,70,${a})`); g.addColorStop(1, 'rgba(255,90,20,0)');
        ctx.fillStyle = g; ctx.fill();
      }
    }
    // ports (uncovered and covered by the rotor itself: no valves)
    for (const [ang, tint] of [[236, EX], [302, IN]]) {
      const p = housingPoint(ang * RAD);
      const l = Math.hypot(p[0], p[1]);
      tube(ctx, p[0], p[1], p[0] * (1 + 24 / l), p[1] * (1 + 24 / l), 20, tint, { cap: 'butt' });
    }
    // rotor
    ctx.save();
    ctx.translate(pose.x, pose.y);
    ctx.rotate(pose.rot);
    ctx.beginPath();
    for (let i = 0; i < 3; i++) for (let k = 0; k < 20; k++) { const p = flankPoint(i, k / 20); ctx.lineTo(p[0], p[1]); }
    ctx.closePath();
    const g = ctx.createRadialGradient(-20, -20, 5, 0, 0, 105);
    g.addColorStop(0, '#eef1f5'); g.addColorStop(0.6, '#97a0ac'); g.addColorStop(1, '#4b525d');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(8,10,14,0.9)'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = 'rgba(20,24,30,0.5)';
    for (let i = 0; i < 3; i++) {
      const p = flankPoint(i, 0.5);
      ctx.save(); ctx.translate(p[0] * 0.95, p[1] * 0.95); ctx.rotate(PI / 3 + (i * PI * 2) / 3);
      ctx.beginPath(); ctx.ellipse(0, 0, 5, 22, 0, 0, PI * 2); ctx.fill(); ctx.restore();
    }
    ctx.fillStyle = '#ff7b00';
    for (let i = 0; i < 3; i++) { const p = flankPoint(i, 0); ctx.beginPath(); ctx.arc(p[0] * 0.98, p[1] * 0.98, 3.2, 0, PI * 2); ctx.fill(); }
    // internal gear: 3 teeth here for every 2 on the fixed gear, which is what makes it turn a third as fast
    gearRing(ctx, 3 * e, 51, 1.6); ctx.fillStyle = '#12161c'; ctx.fill();
    ctx.strokeStyle = '#d9b23a'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.restore();
    // fixed gear on the housing
    gearRing(ctx, 2 * e, 34, 1.6);
    ctx.fillStyle = '#8a6a1c'; ctx.fill();
    ctx.strokeStyle = '#f0d27a'; ctx.lineWidth = 1; ctx.stroke();
    // eccentric shaft: the off-centre disc is what the rotor pushes on
    ctx.fillStyle = '#5d6673';
    ctx.beginPath(); ctx.arc(0, 0, 22, 0, PI * 2); ctx.fill();
    ctx.fillStyle = '#dfe5ec';
    ctx.beginPath(); ctx.arc(pose.x * 0.6, pose.y * 0.6, 12, 0, PI * 2); ctx.fill();
    boltHead(ctx, 0, 0, 7, '#c9d1db');
    // leading plug fires first, trailing plug about 12 degrees later
    for (const [ang, delay] of [[98, 0], [80, 12 * RAD]]) {
      const p = housingPoint(ang * RAD);
      const lit = st.sparkOn && [0, 1, 2].some((i) => wrap(chamberPhase(shaft, i) + adv - delay, PI * 6) < 0.4);
      ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(PI); sparkPlug(ctx, 0, 0, 1.6, lit); ctx.restore();
    }
    ctx.restore();
    ctx.fillStyle = '#ffffff';
    ctx.font = FONT;
    ctx.textAlign = 'center';
    ctx.fillText(`ROTOR ${r + 1}`, cx, box.y + 4);
  }
  ctx.textAlign = 'left';
}
export const rotaryMarks = [{ label: 'R1', at: PI / 2 }, { label: 'R2', at: PI * 1.5 }];

/* ------------------------------------------------ view buttons ------------------------------------------------ */
// Adds "look from" and "slow motion" buttons under the canvas; writes to state.frontView and state.slow.
export function addViewButtons(afterEl, state, onClick) {
  const row = document.createElement('div');
  row.className = 'btn-row';
  row.style.marginTop = '14px';
  row.innerHTML = `
    <button type="button" class="retro-btn" data-v="view" style="min-width:180px;"></button>
    <button type="button" class="retro-btn" data-v="slow" style="min-width:180px;"></button>`;
  afterEl.after(row);
  const [view, slow] = row.querySelectorAll('button');
  const refresh = () => {
    view.textContent = state.frontView ? 'Look at: All Pistons' : 'Look at: Cams & Valves';
    slow.textContent = state.slow ? 'Normal speed' : 'Slow motion';
    slow.classList.toggle('retro-btn-primary', !!state.slow);
  };
  view.addEventListener('click', () => { state.frontView = !state.frontView; state.turn = { yaw: 0, pitch: 0 }; refresh(); onClick(); });
  slow.addEventListener('click', () => { state.slow = !state.slow; refresh(); onClick(); });
  refresh();
  return { setViewVisible: (on) => { view.style.display = on ? '' : 'none'; } };
}
