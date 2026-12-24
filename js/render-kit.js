// Shared "realistic materials" toolkit for every garage.fun lab.
// All helpers draw in the canvas's logical (CSS) pixel space.

// ---------- Canvas setup ----------

// Sharp drawing on Retina / iPad screens: backs the canvas with extra pixels
// while the game code keeps drawing in its original 840x520-style coordinates.
export function crispContext(canvas) {
  const w = canvas.width;
  const h = canvas.height;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.logicalWidth = w;
  canvas.logicalHeight = h;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  return ctx;
}

// ---------- Colour maths ----------

const hexCache = new Map();
function toRgb(hex) {
  if (hexCache.has(hex)) return hexCache.get(hex);
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  hexCache.set(hex, rgb);
  return rgb;
}

// amt -1..1 : negative darkens toward black, positive lightens toward white
export function shade(hex, amt) {
  const [r, g, b] = toRgb(hex);
  const t = amt < 0 ? 0 : 255;
  const p = Math.abs(amt);
  const f = (c) => Math.round((t - c) * p + c);
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

export function alpha(hex, a) {
  const [r, g, b] = toRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

// ---------- Material gradients ----------

// Gradient across a cylinder of radius r lying along (x1,y1)->(x2,y2).
// Light comes from the upper-left, so one edge gets a bright specular streak.
export function cylinderGradient(ctx, x1, y1, x2, y2, r, base, opts = {}) {
  const { gloss = 0.75, dark = 0.55 } = opts;
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  let nx = -(y2 - y1) / len;
  let ny = (x2 - x1) / len;
  // make the normal point up-left so highlights always face the light
  if (nx + ny > 0) { nx = -nx; ny = -ny; }
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const g = ctx.createLinearGradient(mx + nx * r, my + ny * r, mx - nx * r, my - ny * r);
  g.addColorStop(0, shade(base, -dark * 0.6));
  g.addColorStop(0.18, shade(base, gloss * 0.55));
  g.addColorStop(0.3, shade(base, gloss));
  g.addColorStop(0.45, base);
  g.addColorStop(0.8, shade(base, -dark * 0.7));
  g.addColorStop(1, shade(base, -dark));
  return g;
}

// Chrome is high-contrast: sky reflection on top, dark horizon band, bright bounce
export function chromeGradient(ctx, x1, y1, x2, y2, r) {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  let nx = -(y2 - y1) / len;
  let ny = (x2 - x1) / len;
  if (nx + ny > 0) { nx = -nx; ny = -ny; }
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const g = ctx.createLinearGradient(mx + nx * r, my + ny * r, mx - nx * r, my - ny * r);
  g.addColorStop(0, '#5b6472');
  g.addColorStop(0.15, '#f4f7fb');
  g.addColorStop(0.32, '#ffffff');
  g.addColorStop(0.48, '#8d97a6');
  g.addColorStop(0.58, '#3a414c');
  g.addColorStop(0.75, '#b9c2ce');
  g.addColorStop(1, '#4a525e');
  return g;
}

// ---------- Primitive parts ----------

// A shaded round bar / tube (shock body, axle, rod).
export function tube(ctx, x1, y1, x2, y2, width, base, opts = {}) {
  const { chrome = false, outline = 'rgba(8,10,14,0.85)', cap = 'round' } = opts;
  const r = width / 2;
  ctx.save();
  ctx.lineCap = cap;
  ctx.strokeStyle = outline;
  ctx.lineWidth = width + 2;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.strokeStyle = chrome ? chromeGradient(ctx, x1, y1, x2, y2, r) : cylinderGradient(ctx, x1, y1, x2, y2, r, base, opts);
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

// Tapered forged / pressed-steel link with a centre rib (control arms, beams).
export function forgedArm(ctx, x1, y1, x2, y2, r1, r2, base, opts = {}) {
  const { holes = 0, outline = 'rgba(8,10,14,0.9)' } = opts;
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = -(y2 - y1) / len;
  const ny = (x2 - x1) / len;
  const rMax = Math.max(r1, r2);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x1 + nx * r1, y1 + ny * r1);
  ctx.lineTo(x2 + nx * r2, y2 + ny * r2);
  ctx.arc(x2, y2, r2, Math.atan2(ny, nx), Math.atan2(-ny, -nx));
  ctx.lineTo(x1 - nx * r1, y1 - ny * r1);
  ctx.arc(x1, y1, r1, Math.atan2(-ny, -nx), Math.atan2(ny, nx));
  ctx.closePath();
  ctx.fillStyle = cylinderGradient(ctx, x1, y1, x2, y2, rMax, base, { gloss: 0.45, dark: 0.5 });
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = outline;
  ctx.stroke();

  // pressed centre channel
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = Math.max(1.5, rMax * 0.35);
  ctx.beginPath();
  ctx.moveTo(x1 + (x2 - x1) * 0.12, y1 + (y2 - y1) * 0.12);
  ctx.lineTo(x1 + (x2 - x1) * 0.88, y1 + (y2 - y1) * 0.88);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x1 + (x2 - x1) * 0.12 + nx * rMax * 0.3, y1 + (y2 - y1) * 0.12 + ny * rMax * 0.3);
  ctx.lineTo(x1 + (x2 - x1) * 0.88 + nx * rMax * 0.3, y1 + (y2 - y1) * 0.88 + ny * rMax * 0.3);
  ctx.stroke();

  // lightening holes punched through the arm
  for (let i = 1; i <= holes; i++) {
    const t = i / (holes + 1);
    const hx = x1 + (x2 - x1) * t;
    const hy = y1 + (y2 - y1) * t;
    const hr = (r1 + (r2 - r1) * t) * 0.42;
    ctx.fillStyle = 'rgba(6,8,12,0.85)';
    ctx.beginPath();
    ctx.ellipse(hx, hy, hr * 1.6, hr, Math.atan2(y2 - y1, x2 - x1), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

// Hex bolt head with machined face.
export function boltHead(ctx, x, y, r = 4, base = '#c9d1db') {
  ctx.save();
  const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.1, x, y, r * 1.1);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.4, base);
  g.addColorStop(1, shade(base, -0.55));
  ctx.fillStyle = g;
  ctx.strokeStyle = 'rgba(8,10,14,0.85)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Rubber/poly bushing pressed into a steel eye, with the through-bolt.
export function bushing(ctx, x, y, r = 7, polyColor = '#e8b923') {
  ctx.save();
  const eye = ctx.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.2, x, y, r);
  eye.addColorStop(0, '#9ba6b5');
  eye.addColorStop(1, '#2b313b');
  ctx.fillStyle = eye;
  ctx.strokeStyle = 'rgba(8,10,14,0.9)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  const poly = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 0.72);
  poly.addColorStop(0, shade(polyColor, 0.25));
  poly.addColorStop(1, shade(polyColor, -0.45));
  ctx.fillStyle = poly;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  boltHead(ctx, x, y, r * 0.42);
}

// Ball joint: steel socket with a black rubber dust boot.
export function ballJoint(ctx, x, y, r = 6.5) {
  ctx.save();
  const boot = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r * 1.15);
  boot.addColorStop(0, '#4a505b');
  boot.addColorStop(0.6, '#1a1d23');
  boot.addColorStop(1, '#0b0c0f');
  ctx.fillStyle = boot;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.1, 0, Math.PI * 2);
  ctx.fill();
  // boot pleats
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  for (let k = 0.45; k < 1; k += 0.25) {
    ctx.beginPath();
    ctx.arc(x, y, r * k, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  boltHead(ctx, x, y, r * 0.42, '#d6b55c');
}

// Soft contact shadow on the floor.
export function groundShadow(ctx, cx, cy, rx, ry, a = 0.45) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(0,0,0,${a})`);
  g.addColorStop(0.6, `rgba(0,0,0,${a * 0.4})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Run a drawing function with a soft drop shadow (depth between layers).
export function withShadow(ctx, fn, blur = 10, dx = 3, dy = 5, a = 0.45) {
  ctx.save();
  ctx.shadowColor = `rgba(0,0,0,${a})`;
  ctx.shadowBlur = blur;
  ctx.shadowOffsetX = dx;
  ctx.shadowOffsetY = dy;
  fn();
  ctx.restore();
}

// Glossy car paint: vertical gradient + clear-coat reflection band, clipped to a path.
// buildPath(ctx) must add the body outline to the current path.
export function paintedPanel(ctx, buildPath, base, top, bottom, opts = {}) {
  const { outline = 'rgba(6,8,12,0.9)', reflection = true } = opts;
  ctx.save();
  ctx.beginPath();
  buildPath(ctx);
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, shade(base, 0.35));
  g.addColorStop(0.22, shade(base, 0.1));
  g.addColorStop(0.55, base);
  g.addColorStop(1, shade(base, -0.55));
  ctx.fillStyle = g;
  ctx.fill();
  if (reflection) {
    ctx.clip();
    const h = bottom - top;
    const rg = ctx.createLinearGradient(0, top + h * 0.1, 0, top + h * 0.34);
    rg.addColorStop(0, 'rgba(255,255,255,0)');
    rg.addColorStop(0.45, 'rgba(255,255,255,0.28)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(-5000, top + h * 0.1, 10000, h * 0.24);
  }
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  buildPath(ctx);
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

// Helical coil spring seen from the side, with real front/back coil passes.
// `between` (optional) is drawn after the back coils and before the front coils,
// e.g. the damper body that sits inside the spring.
export function helixSpring(ctx, x1, y1, x2, y2, coils, radius, wire, color, between = null) {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  const nx = -uy;
  const ny = ux;
  const steps = Math.max(48, coils * 24);
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ph = t * coils * Math.PI * 2;
    const along = t * len;
    const side = Math.sin(ph) * radius;
    pts.push({
      x: x1 + ux * along + nx * side,
      y: y1 + uy * along + ny * side,
      front: Math.cos(ph) > 0,
      depth: Math.cos(ph),
    });
  }
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // group the helix into runs of back-side and front-side coil
  const runs = [];
  let cur = null;
  for (let i = 0; i < steps; i++) {
    const f = pts[i].front;
    if (!cur || cur.front !== f) {
      cur = { front: f, pts: [pts[i]] };
      runs.push(cur);
    }
    cur.pts.push(pts[i + 1]);
  }
  const strokeRun = (run, style, lw, off = 0) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = lw;
    ctx.beginPath();
    run.pts.forEach((q, i) => {
      const x = q.x + nx * off;
      const y = q.y + ny * off;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  };
  for (let pass = 0; pass < 2; pass++) {
    const wantFront = pass === 1;
    for (const run of runs) {
      if (run.front !== wantFront) continue;
      strokeRun(run, 'rgba(6,8,12,0.92)', wire + 2);
      if (wantFront) {
        strokeRun(run, shade(color, -0.2), wire);
        strokeRun(run, shade(color, 0.25), wire * 0.5, -wire * 0.12);
        strokeRun(run, 'rgba(255,255,255,0.6)', Math.max(1, wire * 0.18), -wire * 0.22);
      } else {
        strokeRun(run, shade(color, -0.62), wire);
      }
    }
    if (pass === 0 && between) between();
  }
  ctx.restore();
}

// ---------- Scenery ----------

const backdropCache = new Map();

// Dark engineering-lab backdrop: lit wall with panel seams, vignette and a
// reflective epoxy floor. Cached per size so it costs one drawImage per frame.
export function labBackdrop(ctx, W, H, floorY, opts = {}) {
  const { wall = '#1a2029', floor = '#232a35', label = '' } = opts;
  const key = `${W}x${H}x${floorY}x${wall}x${floor}x${label}`;
  let cached = backdropCache.get(key);
  if (!cached) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const c = document.createElement('canvas');
    c.width = W * dpr;
    c.height = H * dpr;
    const g = c.getContext('2d');
    g.scale(dpr, dpr);

    // wall
    const wg = g.createLinearGradient(0, 0, 0, floorY);
    wg.addColorStop(0, shade(wall, -0.35));
    wg.addColorStop(0.7, wall);
    wg.addColorStop(1, shade(wall, 0.08));
    g.fillStyle = wg;
    g.fillRect(0, 0, W, floorY);

    // wall panels
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = 2;
    for (let x = 0; x < W; x += 140) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, floorY); g.stroke();
    }
    g.strokeStyle = 'rgba(255,255,255,0.04)';
    g.lineWidth = 1;
    for (let x = 2; x < W; x += 140) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, floorY); g.stroke();
    }
    // faint measurement grid
    g.strokeStyle = 'rgba(255,255,255,0.025)';
    for (let x = 0; x < W; x += 28) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, floorY); g.stroke(); }
    for (let y = 0; y < floorY; y += 28) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }

    // overhead light pool
    const lg = g.createRadialGradient(W * 0.55, -40, 10, W * 0.55, -40, W * 0.75);
    lg.addColorStop(0, 'rgba(210,225,255,0.16)');
    lg.addColorStop(1, 'rgba(210,225,255,0)');
    g.fillStyle = lg;
    g.fillRect(0, 0, W, floorY);

    // skirting rail
    g.fillStyle = '#0e1116';
    g.fillRect(0, floorY - 6, W, 6);
    g.fillStyle = 'rgba(255,210,63,0.6)';
    for (let x = 0; x < W; x += 36) g.fillRect(x, floorY - 6, 18, 3);

    // floor
    const fg = g.createLinearGradient(0, floorY, 0, H);
    fg.addColorStop(0, shade(floor, 0.12));
    fg.addColorStop(1, shade(floor, -0.5));
    g.fillStyle = fg;
    g.fillRect(0, floorY, W, H - floorY);
    // floor tile joints in perspective
    g.strokeStyle = 'rgba(0,0,0,0.3)';
    g.lineWidth = 1;
    const vx = W / 2;
    for (let x = -W; x < W * 2; x += 90) {
      g.beginPath(); g.moveTo(vx + (x - vx) * 0.35, floorY); g.lineTo(x, H); g.stroke();
    }
    for (let k = 1; k < 5; k++) {
      const y = floorY + (H - floorY) * (k * k) / 25;
      g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
    }
    // sheen on floor
    const sg = g.createLinearGradient(0, floorY, 0, floorY + 40);
    sg.addColorStop(0, 'rgba(255,255,255,0.08)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sg;
    g.fillRect(0, floorY, W, 40);

    // vignette
    const vg = g.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.35, W / 2, H * 0.45, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    g.fillStyle = vg;
    g.fillRect(0, 0, W, H);

    if (label) {
      g.fillStyle = 'rgba(255,255,255,0.06)';
      g.font = '800 46px "Space Grotesk", sans-serif';
      g.textAlign = 'right';
      g.fillText(label, W - 24, floorY - 22);
    }
    cached = c;
    backdropCache.set(key, cached);
  }
  ctx.drawImage(cached, 0, 0, W, H);
}

// Instrument-style overlay panel (oscilloscopes, readouts) with glass and glow.
export function instrumentPanel(ctx, x, y, w, h, title) {
  ctx.save();
  withShadow(ctx, () => {
    ctx.fillStyle = '#07090d';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
  }, 12, 0, 4, 0.6);
  ctx.strokeStyle = '#3a4352';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.stroke();
  // phosphor grid
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 20, w - 8, h - 24, 4);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#0b1a14';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(80,255,170,0.09)';
  ctx.lineWidth = 1;
  for (let gx = x + 4; gx < x + w; gx += 16) { ctx.beginPath(); ctx.moveTo(gx, y + 20); ctx.lineTo(gx, y + h); ctx.stroke(); }
  for (let gy = y + 20; gy < y + h; gy += 12) { ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + w, gy); ctx.stroke(); }
  ctx.restore();
  ctx.fillStyle = '#aab4c3';
  ctx.font = 'bold 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(title, x + 8, y + 14);
  ctx.restore();
}

// Glowing trace line for scopes.
export function glowStroke(ctx, color, width, drawPath) {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  drawPath();
  ctx.stroke();
  ctx.restore();
}

// ---------- Side-view car ----------

// Body outline for a side-view car facing LEFT, centred on (0,0).
// Wheel centres sit at (-wb, 8) and (wb, 8) with arch radius ar.
function carBodyPath(c, o) {
  const { profile, L, wb, ar, roofH } = o;
  const archR = ar + 2;
  if (profile === 'formula') {
    // open-wheel: low tub between the wheels, raised airbox behind the driver
    c.moveTo(-L - 14, 6);
    c.quadraticCurveTo(-L - 16, -2, -L + 10, -8);
    c.lineTo(-wb + 30, -16);
    c.quadraticCurveTo(-40, -22, -26, -30);
    c.lineTo(-4, -30);
    c.quadraticCurveTo(2, -roofH, 22, -roofH);
    c.quadraticCurveTo(44, -roofH, 60, -34);
    c.lineTo(wb - 20, -22);
    c.quadraticCurveTo(L - 10, -18, L, -8);
    c.lineTo(L, 8);
    c.lineTo(-L - 14, 8);
    c.closePath();
    return;
  }
  c.moveTo(-L + 2, 8);
  c.quadraticCurveTo(-L - 4, 0, -L - 2, -12);
  c.quadraticCurveTo(-L, -22, -L + 22, -25);
  if (profile === 'hatch') {
    c.lineTo(-wb + 14, -34);
    c.quadraticCurveTo(-70, -38, -52, -roofH + 6);
    c.quadraticCurveTo(-44, -roofH, -30, -roofH);
    c.lineTo(80, -roofH + 2);
    c.quadraticCurveTo(100, -roofH + 4, 108, -roofH + 22);
    c.lineTo(L - 6, -34);
    c.quadraticCurveTo(L + 2, -30, L + 1, -18);
  } else if (profile === 'lmp') {
    c.quadraticCurveTo(-wb - 10, -30, -wb + 22, -36);
    c.quadraticCurveTo(-30, -36, -14, -roofH + 6);
    c.quadraticCurveTo(0, -roofH - 2, 22, -roofH);
    c.quadraticCurveTo(50, -roofH + 2, 70, -42);
    c.lineTo(L - 10, -36);
    c.quadraticCurveTo(L + 2, -34, L + 2, -20);
  } else {
    // coupe / GT
    c.lineTo(-wb + 16, -34);
    c.quadraticCurveTo(-56, -36, -34, -roofH + 10);
    c.quadraticCurveTo(-18, -roofH, 4, -roofH);
    c.quadraticCurveTo(52, -roofH + 2, 84, -roofH + 24);
    c.quadraticCurveTo(L - 30, -36, L - 6, -34);
    c.quadraticCurveTo(L + 3, -30, L + 2, -16);
  }
  c.lineTo(L, 8);
  c.lineTo(wb + archR + 4, 8);
  c.arc(wb, 8, archR, 0, Math.PI, true);
  c.lineTo(-wb + archR, 8);
  c.arc(-wb, 8, archR, 0, Math.PI, true);
  c.closePath();
}

function glassPath(c, o) {
  const { profile, roofH } = o;
  if (profile === 'hatch') {
    c.moveTo(-64, -36);
    c.quadraticCurveTo(-50, -roofH + 10, -36, -roofH + 8);
    c.lineTo(78, -roofH + 9);
    c.quadraticCurveTo(94, -roofH + 12, 100, -roofH + 24);
    c.lineTo(102, -36);
    c.closePath();
  } else if (profile === 'lmp') {
    c.moveTo(-26, -40);
    c.quadraticCurveTo(-10, -roofH + 8, 14, -roofH + 6);
    c.quadraticCurveTo(36, -roofH + 6, 48, -42);
    c.closePath();
  } else {
    c.moveTo(-48, -36);
    c.quadraticCurveTo(-28, -roofH + 12, -6, -roofH + 8);
    c.quadraticCurveTo(40, -roofH + 8, 70, -38);
    c.closePath();
  }
}

// Draws the car body (no wheels) in the current transform.
// opts: { profile, color, L, wb, ar, roofH, splitter (0..1), wingDeg, wing, lightsOn }
export function sideCarBody(ctx, opts) {
  const o = { profile: 'coupe', color: '#2a62d8', L: 160, wb: 100, ar: 33, roofH: 70, splitter: 0, wingDeg: 8, wing: true, ...opts };
  const { profile, L, wb, ar, roofH } = o;

  // wheel-well liners
  if (profile !== 'formula') {
    ctx.fillStyle = '#07090c';
    for (const x of [-wb, wb]) {
      ctx.beginPath();
      ctx.arc(x, 8, ar + 2, Math.PI, 0);
      ctx.fill();
    }
  }

  // body shell
  withShadow(ctx, () => {
    ctx.fillStyle = o.color;
    ctx.beginPath();
    carBodyPath(ctx, o);
    ctx.fill();
  }, 14, 0, 8, 0.45);
  paintedPanel(ctx, (c) => carBodyPath(c, o), o.color, -roofH - 4, 10);

  ctx.save();
  ctx.beginPath();
  carBodyPath(ctx, o);
  ctx.clip();

  // lower body in shadow + dark side skirt
  const lg = ctx.createLinearGradient(0, -10, 0, 10);
  lg.addColorStop(0, 'rgba(0,0,0,0)');
  lg.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = lg;
  ctx.fillRect(-L - 20, -10, L * 2 + 40, 20);
  ctx.fillStyle = '#121418';
  ctx.fillRect(-wb + ar, 3, (wb - ar) * 2, 6);

  // character line along the flank
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-L + 10, -20);
  ctx.quadraticCurveTo(0, -24, L - 6, -26);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.moveTo(-L + 10, -18.5);
  ctx.quadraticCurveTo(0, -22.5, L - 6, -24.5);
  ctx.stroke();

  if (profile !== 'formula') {
    // door shut lines + handle
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1;
    const dx1 = profile === 'hatch' ? -44 : -30;
    const dx2 = profile === 'hatch' ? 40 : 46;
    ctx.beginPath();
    ctx.moveTo(dx1, -36); ctx.lineTo(dx1 + 2, 6);
    ctx.moveTo(dx2, -38); ctx.lineTo(dx2 - 2, 6);
    ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(dx2 - 18, -24, 10, 2.5);
    // side intake ahead of rear wheel
    if (profile !== 'hatch') {
      ctx.fillStyle = '#0a0c10';
      ctx.beginPath();
      ctx.moveTo(wb - ar - 18, -6);
      ctx.quadraticCurveTo(wb - ar - 8, -20, wb - ar + 2, -18);
      ctx.lineTo(wb - ar - 2, -4);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    // sidepod intake + number roundel
    ctx.fillStyle = '#0a0c10';
    ctx.beginPath();
    ctx.ellipse(-22, -14, 8, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(18, -14, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.font = 'bold 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('7', 18, -10.5);
    ctx.textAlign = 'left';
  }
  ctx.restore();

  // glass
  if (profile !== 'formula') {
    ctx.save();
    ctx.beginPath();
    glassPath(ctx, o);
    const gg = ctx.createLinearGradient(0, -roofH, 0, -34);
    gg.addColorStop(0, '#30405a');
    gg.addColorStop(1, '#0b1018');
    ctx.fillStyle = gg;
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(-30, -36); ctx.lineTo(-6, -roofH); ctx.lineTo(10, -roofH); ctx.lineTo(-14, -36);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.moveTo(4, -36); ctx.lineTo(24, -roofH); ctx.lineTo(32, -roofH); ctx.lineTo(12, -36);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#05070a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    glassPath(ctx, o);
    ctx.stroke();
    // B-pillar
    if (profile !== 'lmp') {
      ctx.fillStyle = '#05070a';
      ctx.beginPath();
      const bx = profile === 'hatch' ? 30 : 22;
      ctx.moveTo(bx, -roofH + 8);
      ctx.lineTo(bx + 6, -roofH + 8);
      ctx.lineTo(bx + 8, -36);
      ctx.lineTo(bx + 1, -36);
      ctx.closePath();
      ctx.fill();
    }
    // wing mirror
    ctx.fillStyle = shade(o.color, -0.2);
    ctx.strokeStyle = '#05070a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(profile === 'hatch' ? -66 : -50, -42, 12, 7, 3);
    ctx.fill();
    ctx.stroke();
  } else {
    // driver helmet + halo
    const hg = ctx.createRadialGradient(-12, -40, 1, -10, -36, 10);
    hg.addColorStop(0, '#ffffff');
    hg.addColorStop(0.5, '#ffd23f');
    hg.addColorStop(1, '#a07800');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(-10, -36, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#10151d';
    ctx.fillRect(-18, -38, 8, 4);
    tube(ctx, -30, -32, -6, -48, 3.5, '#2a2e35');
    tube(ctx, -6, -48, 6, -32, 3.5, '#2a2e35');
  }

  // headlight with lens + glow
  ctx.save();
  const hx = profile === 'formula' ? null : -L + 4;
  if (hx !== null) {
    const hlg = ctx.createLinearGradient(hx, -20, hx + 18, -12);
    hlg.addColorStop(0, '#ffffff');
    hlg.addColorStop(1, '#b8c6d8');
    ctx.fillStyle = hlg;
    ctx.beginPath();
    ctx.moveTo(hx, -18);
    ctx.lineTo(hx + 20, -22);
    ctx.lineTo(hx + 18, -16);
    ctx.lineTo(hx + 2, -12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#05070a';
    ctx.lineWidth = 1;
    ctx.stroke();
    if (o.lightsOn !== false) {
      const glow = ctx.createRadialGradient(hx - 4, -16, 1, hx - 4, -16, 26);
      glow.addColorStop(0, 'rgba(255,250,220,0.55)');
      glow.addColorStop(1, 'rgba(255,250,220,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(hx - 4, -16, 26, 0, Math.PI * 2);
      ctx.fill();
    }
    // tail light
    const tx = L - 4;
    ctx.fillStyle = '#d0101a';
    ctx.beginPath();
    ctx.roundRect(tx - 10, -28, 12, 8, 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,140,140,0.8)';
    ctx.fillRect(tx - 8, -27, 8, 2);
    const tg = ctx.createRadialGradient(tx, -24, 1, tx, -24, 16);
    tg.addColorStop(0, 'rgba(255,30,30,0.45)');
    tg.addColorStop(1, 'rgba(255,30,30,0)');
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.arc(tx, -24, 16, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // carbon front splitter (extends with the aero slider)
  const ext = o.splitter * 26;
  const sx = profile === 'formula' ? -L - 14 : -L;
  const spg = ctx.createLinearGradient(0, 5, 0, 11);
  spg.addColorStop(0, '#3a3f48');
  spg.addColorStop(1, '#0b0c0f');
  ctx.fillStyle = spg;
  ctx.beginPath();
  ctx.roundRect(sx - ext, 6, 30 + ext, 4.5, 2);
  ctx.fill();
  if (profile === 'formula') {
    // front wing endplate
    ctx.fillStyle = '#16181d';
    ctx.fillRect(sx - ext - 2, -6, 4, 16);
  }

  // rear wing on pylons, angle of attack from slider
  if (o.wing) {
    const wx = profile === 'hatch' ? 96 : L - 20;
    const wy = profile === 'hatch' ? -roofH - 6 : -48;
    const py = profile === 'hatch' ? -roofH + 4 : -30;
    tube(ctx, wx - 6, py, wx - 2, wy + 4, 3, '#2a2e35', { cap: 'butt' });
    ctx.save();
    ctx.translate(wx, wy);
    // an upside-down aeroplane wing: more angle lifts the back edge, which throws the air up
    ctx.rotate((-o.wingDeg * Math.PI) / 180);
    const wg = ctx.createLinearGradient(0, -5, 0, 5);
    wg.addColorStop(0, '#4b525e');
    wg.addColorStop(0.4, '#1c1f25');
    wg.addColorStop(1, '#07080a');
    ctx.fillStyle = wg;
    ctx.beginPath();
    // aerofoil section: rounded leading edge (left), sharp trailing edge (right), curved side underneath
    ctx.moveTo(-24, 0);
    ctx.quadraticCurveTo(-24, -4, -18, -4);
    ctx.quadraticCurveTo(0, -3, 24, -1);
    ctx.lineTo(24, 1);
    ctx.quadraticCurveTo(8, 5, -14, 5);
    ctx.quadraticCurveTo(-24, 5, -24, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-20, -3.5);
    ctx.quadraticCurveTo(0, -2.6, 22, -0.8);
    ctx.stroke();
    // endplate
    ctx.fillStyle = 'rgba(20,22,26,0.85)';
    ctx.beginPath();
    ctx.roundRect(-26, -10, 52, 18, 3);
    ctx.globalAlpha = 0.35;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // rear diffuser strakes
  ctx.strokeStyle = '#0b0c0f';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(L - 22 + i * 7, 8);
    ctx.lineTo(L - 16 + i * 7, 13);
    ctx.stroke();
  }
}

// Side-view wheel: tyre with sidewall shading, multi-spoke alloy, drilled disc,
// caliper (fixed) and centre lock. angle spins the rim.
export function sideWheel(ctx, x, y, r, angle = 0, opts = {}) {
  const { rim = '#c9d1dc', caliper = '#d92b25', spokes = 5 } = opts;
  const rimR = r * 0.66;
  ctx.save();
  ctx.translate(x, y);

  // tyre
  const tg = ctx.createRadialGradient(-r * 0.25, -r * 0.3, rimR * 0.9, 0, 0, r);
  tg.addColorStop(0, '#3a3f47');
  tg.addColorStop(0.55, '#1b1e23');
  tg.addColorStop(1, '#060708');
  ctx.fillStyle = tg;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#020203';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // sidewall bead ring + lettering dashes that spin with the wheel
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2);
  ctx.stroke();
  ctx.save();
  ctx.rotate(angle);
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.83, -0.5, 0.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.83, Math.PI - 0.5, Math.PI + 0.5);
  ctx.stroke();
  ctx.restore();

  // brake disc behind spokes
  const dg = ctx.createRadialGradient(-rimR * 0.3, -rimR * 0.3, 1, 0, 0, rimR * 0.92);
  dg.addColorStop(0, '#d9dee5');
  dg.addColorStop(1, '#5b636e');
  ctx.fillStyle = '#0d0f13';
  ctx.beginPath();
  ctx.arc(0, 0, rimR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = dg;
  ctx.beginPath();
  ctx.arc(0, 0, rimR * 0.86, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(20,22,26,0.7)';
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * rimR * 0.68, Math.sin(a) * rimR * 0.68, Math.max(0.8, r * 0.025), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // caliper (does not spin), sits at the front-top of the disc
  ctx.save();
  ctx.rotate(-2.3);
  const cg = ctx.createLinearGradient(rimR * 0.45, -rimR * 0.3, rimR * 0.95, rimR * 0.3);
  cg.addColorStop(0, shade(caliper, 0.35));
  cg.addColorStop(1, shade(caliper, -0.45));
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(0, 0, rimR * 0.92, -0.55, 0.55);
  ctx.arc(0, 0, rimR * 0.52, 0.55, -0.55, true);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#05070a';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  // alloy spokes (twin-spoke design)
  ctx.save();
  ctx.rotate(angle);
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    for (const off of [-0.13, 0.13]) {
      const ax = Math.cos(a + off) * rimR * 0.95;
      const ay = Math.sin(a + off) * rimR * 0.95;
      ctx.strokeStyle = 'rgba(5,6,8,0.9)';
      ctx.lineWidth = Math.max(2.5, r * 0.11);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * rimR * 0.25, Math.sin(a) * rimR * 0.25);
      ctx.lineTo(ax, ay);
      ctx.stroke();
      ctx.strokeStyle = cylinderGradient(ctx, 0, 0, ax, ay, r * 0.06, rim, { gloss: 0.7 });
      ctx.lineWidth = Math.max(1.6, r * 0.075);
      ctx.stroke();
    }
  }
  ctx.restore();

  // rim lip
  const lip = ctx.createLinearGradient(-rimR, -rimR, rimR, rimR);
  lip.addColorStop(0, '#ffffff');
  lip.addColorStop(0.5, rim);
  lip.addColorStop(1, '#4d5561');
  ctx.strokeStyle = lip;
  ctx.lineWidth = Math.max(2, r * 0.08);
  ctx.beginPath();
  ctx.arc(0, 0, rimR, 0, Math.PI * 2);
  ctx.stroke();

  // centre cap
  const hub = ctx.createRadialGradient(-2, -2, 0.5, 0, 0, rimR * 0.28);
  hub.addColorStop(0, '#ffffff');
  hub.addColorStop(0.5, rim);
  hub.addColorStop(1, '#3d444f');
  ctx.fillStyle = hub;
  ctx.beginPath();
  ctx.arc(0, 0, rimR * 0.26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8b923';
  ctx.beginPath();
  ctx.arc(0, 0, rimR * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Glass cover over a round gauge: curved reflection + inner rim shadow.
export function gaugeGlass(ctx, x, y, r) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  const ig = ctx.createRadialGradient(x, y, r * 0.75, x, y, r);
  ig.addColorStop(0, 'rgba(0,0,0,0)');
  ig.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = ig;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  const rg = ctx.createLinearGradient(x - r, y - r, x + r * 0.2, y + r * 0.2);
  rg.addColorStop(0, 'rgba(255,255,255,0.22)');
  rg.addColorStop(0.5, 'rgba(255,255,255,0.04)');
  rg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.ellipse(x - r * 0.25, y - r * 0.45, r * 0.85, r * 0.45, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // chrome bezel ring
  ctx.save();
  const bg = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  bg.addColorStop(0, '#f3f6fa');
  bg.addColorStop(0.35, '#7f8a98');
  bg.addColorStop(0.65, '#2d333c');
  bg.addColorStop(1, '#aab4c0');
  ctx.strokeStyle = bg;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(x, y, r + 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// Industrial cooling blower with spinning blades seen face-on.
export function coolingFan(ctx, x, y, r, phase) {
  ctx.save();
  withShadow(ctx, () => {
    const hg = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
    hg.addColorStop(0, '#59636f');
    hg.addColorStop(1, '#1c2128');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.roundRect(x - r - 8, y - r - 8, (r + 8) * 2, (r + 8) * 2 + 20, 8);
    ctx.fill();
  }, 12, 3, 6, 0.5);
  ctx.fillStyle = '#07090c';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(x, y);
  ctx.rotate(phase);
  for (let i = 0; i < 7; i++) {
    ctx.rotate((Math.PI * 2) / 7);
    const bg = ctx.createLinearGradient(0, 0, r, 0);
    bg.addColorStop(0, '#8b95a2');
    bg.addColorStop(1, '#3a414b');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(r * 0.15, -2);
    ctx.quadraticCurveTo(r * 0.6, -r * 0.35, r * 0.92, -r * 0.12);
    ctx.lineTo(r * 0.9, r * 0.12);
    ctx.quadraticCurveTo(r * 0.5, r * 0.02, r * 0.15, 3);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // guard grille
  ctx.save();
  ctx.strokeStyle = 'rgba(200,210,222,0.35)';
  ctx.lineWidth = 1;
  for (let k = 0.3; k <= 1.0; k += 0.175) {
    ctx.beginPath();
    ctx.arc(x, y, r * k, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(x - r, y); ctx.lineTo(x + r, y);
  ctx.moveTo(x, y - r); ctx.lineTo(x, y + r);
  ctx.stroke();
  ctx.restore();
  boltHead(ctx, x, y, r * 0.14);
}

// ---------- Engine internals (all drawn in local, unrotated cylinder space) ----------

// Honed cylinder liner: dark bore with cross-hatch and steel liner walls.
export function cylinderBore(ctx, x, y, w, h) {
  ctx.save();
  const bg = ctx.createLinearGradient(x, 0, x + w, 0);
  bg.addColorStop(0, '#05070a');
  bg.addColorStop(0.15, '#1a1f27');
  bg.addColorStop(0.5, '#262c35');
  bg.addColorStop(0.85, '#1a1f27');
  bg.addColorStop(1, '#05070a');
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.045)';
  ctx.lineWidth = 0.8;
  for (let k = -h; k < w + h; k += 5) {
    ctx.beginPath(); ctx.moveTo(x + k, y); ctx.lineTo(x + k - h * 0.6, y + h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + k, y); ctx.lineTo(x + k + h * 0.6, y + h); ctx.stroke();
  }
  ctx.restore();
  // liner walls
  for (const wx of [x - 3, x + w]) {
    const lg = ctx.createLinearGradient(wx, 0, wx + 3, 0);
    lg.addColorStop(0, '#aab4c0');
    lg.addColorStop(1, '#4b535e');
    ctx.fillStyle = lg;
    ctx.fillRect(wx, y, 3, h);
  }
}

// Combustion: a fireball that grows from the spark plug and fills the chamber.
export function combustion(ctx, x, y, w, h, a, rich = false) {
  if (h <= 0 || a <= 0) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const cx = x + w / 2;
  const g = ctx.createRadialGradient(cx, y, 1, cx, y, Math.max(w, h) * 1.1);
  if (rich) {
    g.addColorStop(0, `rgba(255,255,220,${a})`);
    g.addColorStop(0.25, `rgba(255,170,40,${a})`);
    g.addColorStop(0.7, `rgba(230,70,10,${a * 0.75})`);
    g.addColorStop(1, `rgba(120,20,0,${a * 0.3})`);
  } else {
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(0.25, `rgba(140,215,255,${a})`);
    g.addColorStop(0.7, `rgba(40,110,255,${a * 0.75})`);
    g.addColorStop(1, `rgba(20,30,140,${a * 0.3})`);
  }
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

// Spark plug seen side-on: white ceramic, hex body, electrode. Tip at (x, tipY).
export function sparkPlug(ctx, x, tipY, s = 1, firing = false) {
  ctx.save();
  const cg = ctx.createLinearGradient(x - 3 * s, 0, x + 3 * s, 0);
  cg.addColorStop(0, '#b9bec6');
  cg.addColorStop(0.4, '#ffffff');
  cg.addColorStop(1, '#9aa1ab');
  ctx.fillStyle = cg;
  ctx.fillRect(x - 3 * s, tipY - 22 * s, 6 * s, 12 * s);
  ctx.fillStyle = '#6b7480';
  ctx.fillRect(x - 4.5 * s, tipY - 11 * s, 9 * s, 6 * s);
  ctx.fillStyle = '#c9a227';
  ctx.fillRect(x - 1 * s, tipY - 5 * s, 2 * s, 5 * s);
  if (firing) {
    const g = ctx.createRadialGradient(x, tipY, 0, x, tipY, 9 * s);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(170,220,255,0.8)');
    g.addColorStop(1, 'rgba(120,180,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, tipY, 9 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Poppet valve: stem from yTop down, mushroom head at the bottom, pushed down by lift.
export function poppetValve(ctx, x, yTop, len, lift, tint, s = 1) {
  const y2 = yTop + len + lift;
  tube(ctx, x, yTop + lift, x, y2, 2.6 * s, '#aeb7c3', { cap: 'butt' });
  ctx.save();
  const hg = ctx.createLinearGradient(x - 6 * s, 0, x + 6 * s, 0);
  hg.addColorStop(0, shade(tint, -0.4));
  hg.addColorStop(0.4, shade(tint, 0.35));
  hg.addColorStop(1, shade(tint, -0.5));
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.moveTo(x - 1.5 * s, y2 - 2 * s);
  ctx.lineTo(x + 1.5 * s, y2 - 2 * s);
  ctx.lineTo(x + 6 * s, y2 + 1 * s);
  ctx.lineTo(x + 6 * s, y2 + 2.5 * s);
  ctx.lineTo(x - 6 * s, y2 + 2.5 * s);
  ctx.lineTo(x - 6 * s, y2 + 1 * s);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// Forged aluminium piston. (cx, topY) is the crown centre, w wide, h tall.
export function piston(ctx, cx, topY, w, h) {
  ctx.save();
  const x = cx - w / 2;
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, '#6f7884');
  g.addColorStop(0.2, '#e9edf2');
  g.addColorStop(0.35, '#ffffff');
  g.addColorStop(0.6, '#c3cad3');
  g.addColorStop(1, '#5d6570');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x, topY + 2);
  ctx.quadraticCurveTo(cx, topY - 3, x + w, topY + 2); // slightly domed crown
  ctx.lineTo(x + w, topY + h * 0.55);
  ctx.lineTo(x + w - 2, topY + h);
  ctx.lineTo(x + 2, topY + h);
  ctx.lineTo(x, topY + h * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,10,14,0.85)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // crown carbon/heat tint
  ctx.fillStyle = 'rgba(60,40,20,0.22)';
  ctx.fillRect(x + 1, topY, w - 2, 3);
  // ring grooves (2 compression + oil control)
  ctx.fillStyle = 'rgba(25,28,34,0.85)';
  for (const f of [0.18, 0.3, 0.42]) ctx.fillRect(x, topY + h * f, w, Math.max(1.2, h * 0.055));
  // wrist pin boss
  const pinY = topY + h * 0.68;
  const pg = ctx.createRadialGradient(cx - 1, pinY - 1, 0.5, cx, pinY, w * 0.16);
  pg.addColorStop(0, '#f5f7fa');
  pg.addColorStop(1, '#59616c');
  ctx.fillStyle = pg;
  ctx.beginPath();
  ctx.arc(cx, pinY, w * 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  return pinY;
}

// Forged I-beam connecting rod from wrist pin (x1,y1) to crank pin (x2,y2).
export function conRod(ctx, x1, y1, x2, y2, s = 1) {
  forgedArm(ctx, x1, y1, x2, y2, 4.5 * s, 7 * s, '#8a94a1');
  // big-end cap with two bolts
  const a = Math.atan2(y2 - y1, x2 - x1);
  ctx.save();
  ctx.translate(x2, y2);
  ctx.rotate(a);
  const cg = ctx.createLinearGradient(0, -10 * s, 0, 10 * s);
  cg.addColorStop(0, '#c4ccd6');
  cg.addColorStop(1, '#4a525d');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.roundRect(-3 * s, -11 * s, 10 * s, 22 * s, 3 * s);
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,10,14,0.85)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
  boltHead(ctx, x2 + Math.cos(a) * 2 * s - Math.sin(a) * 8 * s, y2 + Math.sin(a) * 2 * s + Math.cos(a) * 8 * s, 2 * s);
  boltHead(ctx, x2 + Math.cos(a) * 2 * s + Math.sin(a) * 8 * s, y2 + Math.sin(a) * 2 * s - Math.cos(a) * 8 * s, 2 * s);
}

// Crankshaft throw: cast counterweight opposite the pin + main journal.
// theta matches the pin position (pinX = cx + sin(theta)*r, pinY = cy + cos(theta)*r).
export function crankThrow(ctx, cx, cy, theta, r, s = 1) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-theta);
  // counterweight points away from the pin (pin is at +y in this frame)
  const g = ctx.createRadialGradient(-r * 0.4, -r * 0.8, 2, 0, -r * 0.4, r * 1.3);
  g.addColorStop(0, '#9aa3ae');
  g.addColorStop(0.6, '#4b525c');
  g.addColorStop(1, '#22262c');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.95, -Math.PI + 0.25, -0.25);
  ctx.lineTo(r * 0.45, r * 0.9);
  ctx.lineTo(-r * 0.45, r * 0.9);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,10,14,0.85)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
  // main journal
  const jg = ctx.createRadialGradient(cx - 2, cy - 2, 0.5, cx, cy, 7 * s);
  jg.addColorStop(0, '#ffffff');
  jg.addColorStop(1, '#6a737f');
  ctx.fillStyle = jg;
  ctx.beginPath();
  ctx.arc(cx, cy, 6 * s, 0, Math.PI * 2);
  ctx.fill();
}

// Crank pin journal (polished) drawn on top of the rod big end.
export function crankPin(ctx, x, y, r = 5) {
  const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.4, 0.5, x, y, r);
  g.addColorStop(0, '#fff6cf');
  g.addColorStop(0.5, '#d9b23a');
  g.addColorStop(1, '#6e5410');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

// Cast-iron / aluminium engine block casting with water-jacket texture.
function blockCastingRaw(ctx, x, y, w, h, base = '#3a4250', r = 10) {
  withShadow(ctx, () => {
    ctx.fillStyle = base;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }, 16, 0, 8, 0.55);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.clip();
  const g = ctx.createLinearGradient(x, y, x + w * 0.3, y + h);
  g.addColorStop(0, shade(base, 0.25));
  g.addColorStop(0.5, base);
  g.addColorStop(1, shade(base, -0.45));
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  // sand-cast speckle (deterministic so it doesn't flicker)
  for (let i = 0; i < (w * h) / 60; i++) {
    const px = x + ((i * 73.13) % w);
    const py = y + ((i * 41.71 + (i % 7) * 13) % h);
    ctx.fillStyle = i % 3 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(px, py, 1.4, 1.4);
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(8,10,14,0.9)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.stroke();
}

// Crinkle-painted cam cover with cast fins.
function camCoverRaw(ctx, x, y, w, h, base = '#c42a2a') {
  withShadow(ctx, () => {
    ctx.fillStyle = base;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
  }, 10, 0, 5, 0.5);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.clip();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, shade(base, 0.35));
  g.addColorStop(0.4, base);
  g.addColorStop(1, shade(base, -0.5));
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  for (let i = 0; i < (w * h) / 14; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.07)';
    ctx.fillRect(x + ((i * 37.7) % w), y + ((i * 19.3) % h), 1, 1);
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(8,10,14,0.9)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.stroke();
  for (let bx = x + 14; bx < x + w - 8; bx += Math.max(30, w / 6)) boltHead(ctx, bx, y + h - 6, 2.6);
}

// ---------- Static-part cache ----------
// Heavy textured parts that never move are painted once into an offscreen
// canvas (with room for their drop shadow) and then stamped each frame.
const partCache = new Map();
function cachedPart(ctx, key, x, y, w, h, paint) {
  const pad = 30;
  let c = partCache.get(key);
  if (!c) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c = document.createElement('canvas');
    c.width = Math.ceil((w + pad * 2) * dpr);
    c.height = Math.ceil((h + pad * 2) * dpr);
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    g.translate(pad - x, pad - y);
    paint(g);
    partCache.set(key, c);
  }
  ctx.drawImage(c, x - pad, y - pad, w + pad * 2, h + pad * 2);
}

export function blockCasting(ctx, x, y, w, h, base = '#3a4250', r = 10) {
  cachedPart(ctx, `blk|${x}|${y}|${w}|${h}|${base}|${r}`, x, y, w, h, (g) => blockCastingRaw(g, x, y, w, h, base, r));
}

export function camCover(ctx, x, y, w, h, base = '#c42a2a') {
  cachedPart(ctx, `cam|${x}|${y}|${w}|${h}|${base}`, x, y, w, h, (g) => camCoverRaw(g, x, y, w, h, base));
}
