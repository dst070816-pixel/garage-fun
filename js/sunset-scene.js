// The front page picture: an LA summer sunset behind a low modern garage.
//
// Everything near the camera lives in a small 3D world measured in metres
// (x right, y up, z away from us; the garage door is at z = 0). That is what
// lets the camera glide through the open door in one unbroken move.
// The sky, hills and skyline are far away, so they are painted once and reused.

const TAU = Math.PI * 2;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (k) => { k = clamp01(k); return k * k * k * (k * (k * 6 - 15) + 10); };

// the same "random" numbers every time, so the scene never jumps on resize
function seeded(seed) {
  let s = seed;
  return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
}

const DOOR_W = 5.2;
const DOOR_H = 2.55;
const WALL_H = 3.2;
const ROOM_D = 9;
const ROOM_X = 4.3;
const CAM_START = -12;
const CAM_END = 2.4;
const CAR_START = -3.4;
const CAR_END = 6.4;

// ───────── far away: painted once, then reused ─────────

// Sky, clouds and skyline as three pictures of the same size. They start at layerX
// and are layerW wide; hy is the horizon and unit sets the size of the sun and city.
function paintFarLayers({ W, H, dpr, layerX, layerW, hy, unit, sunX, cityX }) {
  const sunR = unit * 0.05;
  const sunY = hy - unit * 0.088;
  function layer(paint) {
    const c = document.createElement('canvas');
    c.width = Math.round(layerW * dpr);
    c.height = Math.round(H * dpr);
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, -layerX * dpr, 0);
    paint(g);
    return c;
  }

  const far = layer((g) => {
    const sky = g.createLinearGradient(0, 0, 0, hy);
    sky.addColorStop(0, '#2c3a68');
    sky.addColorStop(0.24, '#5a4f84');
    sky.addColorStop(0.48, '#a5648a');
    sky.addColorStop(0.68, '#df7a70');
    sky.addColorStop(0.85, '#f9a763');
    sky.addColorStop(1, '#ffd592');
    g.fillStyle = sky;
    g.fillRect(layerX, 0, layerW, H);
    for (const [r, a] of [[unit * 0.75, 0.3], [unit * 0.36, 0.4], [unit * 0.14, 0.75]]) {
      const gl = g.createRadialGradient(sunX, sunY, 0, sunX, sunY, r);
      gl.addColorStop(0, `rgba(255,226,160,${a})`);
      gl.addColorStop(0.45, `rgba(255,190,120,${a * 0.36})`);
      gl.addColorStop(1, 'rgba(255,170,110,0)');
      g.fillStyle = gl;
      g.fillRect(layerX, 0, layerW, H);
    }
    const sun = g.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
    sun.addColorStop(0, '#fffbe6');
    sun.addColorStop(1, '#ffe09a');
    g.fillStyle = sun;
    g.beginPath(); g.arc(sunX, sunY, sunR, 0, TAU); g.fill();
  });

  // long thin evening clouds, lit from below
  const clouds = layer((g) => {
    const rnd = seeded(41);
    for (let i = 0; i < 15; i++) {
      const cy = hy * (0.1 + rnd() * 0.66);
      const cx = layerX + rnd() * layerW;
      const len = W * (0.1 + rnd() * 0.22);
      const low = cy / hy;
      for (let j = 0; j < 9; j++) {
        const w = len * (0.3 + rnd() * 0.7);
        const h = Math.max(1.2, H * (0.002 + rnd() * 0.006));
        const x = cx + (rnd() - 0.5) * len;
        const y = cy + (rnd() - 0.5) * H * 0.022;
        const cg = g.createLinearGradient(x - w, 0, x + w, 0);
        const tint = low > 0.45 ? '255,214,160' : '250,176,168';
        cg.addColorStop(0, `rgba(${tint},0)`);
        cg.addColorStop(0.5, `rgba(${tint},${0.1 + low * 0.14})`);
        cg.addColorStop(1, `rgba(${tint},0)`);
        g.fillStyle = cg;
        g.beginPath(); g.ellipse(x, y, w, h, 0, 0, TAU); g.fill();
      }
    }
  });

  const city = layer((g) => {
    const ridge = (base, amp, seed, top, bottom) => {
      const rnd = seeded(seed);
      const p = Array.from({ length: 5 }, () => rnd() * TAU);
      const gr = g.createLinearGradient(0, hy - base - amp, 0, hy);
      gr.addColorStop(0, top);
      gr.addColorStop(1, bottom);
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(layerX, hy + 4);
      for (let x = layerX; x <= layerX + layerW; x += 4) {
        const u = x / unit;
        const n = Math.sin(u * 3.1 + p[0]) * 0.5 + Math.sin(u * 7.3 + p[1]) * 0.27 + Math.sin(u * 17 + p[2]) * 0.12 + Math.sin(u * 41 + p[3]) * 0.05;
        g.lineTo(x, hy - base - n * amp);
      }
      g.lineTo(layerX + layerW, hy + 4);
      g.fill();
    };
    ridge(unit * 0.068, unit * 0.03, 11, '#d98676', '#f3ac7c');
    ridge(unit * 0.05, unit * 0.022, 29, '#b56a74', '#d98a74');

    // downtown LA, softened by haze
    const s = unit / 1000;
    const cx = cityX;
    const tower = (x, w, h, crown, tone = 0) => {
      const X = cx + x * s, Wd = w * s, Y = hy - h * s;
      const tg = g.createLinearGradient(0, Y, 0, hy);
      tg.addColorStop(0, tone ? '#7a4a6c' : '#8a5573');
      tg.addColorStop(1, '#c57e76');
      g.fillStyle = tg;
      g.beginPath();
      g.moveTo(X, hy + 2);
      g.lineTo(X, Y);
      if (crown === 'round') { g.lineTo(X + Wd * 0.12, Y); g.lineTo(X + Wd * 0.12, Y - 9 * s); g.lineTo(X + Wd * 0.88, Y - 9 * s); g.lineTo(X + Wd * 0.88, Y); }
      if (crown === 'sail') { g.quadraticCurveTo(X + Wd * 0.45, Y - 20 * s, X + Wd, Y - 24 * s); }
      if (crown === 'point') { g.lineTo(X + Wd * 0.25, Y - 8 * s); g.lineTo(X + Wd * 0.5, Y - 26 * s); g.lineTo(X + Wd * 0.75, Y - 8 * s); }
      if (crown === 'slant') { g.lineTo(X + Wd, Y - 13 * s); }
      g.lineTo(X + Wd, Y);
      g.lineTo(X + Wd, hy + 2);
      g.fill();
      if (crown === 'sail') g.fillRect(X + Wd * 0.84, Y - 62 * s, 1.6 * s, 42 * s);
      // sunlit edge on the side that faces the sun
      const right = X + Wd / 2 < sunX;
      g.fillStyle = 'rgba(255,214,150,0.5)';
      g.fillRect(right ? X + Wd - 1.6 * s : X, Y, 1.6 * s, h * s);
    };
    tower(-128, 26, 50, '', 0); tower(-98, 22, 74, 'slant', 0); tower(-72, 27, 98, '', 0);
    tower(-4, 24, 92, '', 0); tower(66, 25, 84, 'slant', 0); tower(96, 30, 60, '', 0); tower(130, 20, 44, '', 0);
    tower(-46, 30, 134, 'round', 1); tower(-20, 22, 112, '', 1); tower(24, 32, 142, 'sail', 1);
    tower(54, 20, 104, '', 1); tower(84, 22, 72, 'point', 1); tower(-116, 24, 62, '', 1);
    const rnd = seeded(5);
    g.fillStyle = 'rgba(255,226,164,0.75)';
    for (let i = 0; i < 90; i++) {
      const x = -122 + rnd() * 250;
      g.fillRect(cx + x * s, hy - (6 + rnd() * 50) * s, 1.5 * s, 2 * s);
    }

    ridge(unit * 0.015, unit * 0.012, 53, '#8a5068', '#6f4159');
    // little lights and tiny palms along the near streets
    for (let i = 0; i < 150; i++) {
      const x = layerX + rnd() * layerW, y = hy - rnd() * unit * 0.016;
      g.fillStyle = rnd() > 0.3 ? 'rgba(255,214,140,0.8)' : 'rgba(255,240,215,0.7)';
      g.fillRect(x, y, 1.6, 1.6);
    }
    for (let i = 0; i < 26; i++) {
      const x = layerX + rnd() * layerW;
      drawPalm(g, x, hy + 3, unit * (0.03 + rnd() * 0.035), '#6b3d57', (rnd() - 0.5) * 0.1, 0, 0.35);
    }
  });
  return { far, clouds, city };
}

// A palm in screen space: base point, height in px.
function drawPalm(g, x, y, h, color, lean, sway, crown = 0.26, rim = null) {
  const tx = x + lean * h + sway * h * 0.35;
  const ty = y - h;
  const w = Math.max(0.7, h * 0.015);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x - w * 1.5, y);
  g.quadraticCurveTo(x + lean * h * 0.25 - w, y - h * 0.55, tx - w * 0.7, ty);
  g.lineTo(tx + w * 0.7, ty);
  g.quadraticCurveTo(x + lean * h * 0.25 + w, y - h * 0.55, x + w * 1.5, y);
  g.fill();
  // skirt of old fronds just under the crown
  g.beginPath();
  g.ellipse(tx, ty + h * crown * 0.17, h * crown * 0.09, h * crown * 0.24, 0, 0, TAU);
  g.fill();
  const L = h * crown;
  const n = L > 26 ? 21 : 11;
  const leaves = L > 26 ? 17 : 0;
  g.lineCap = 'round';
  for (const pass of rim ? [0, 1] : [0]) {
    g.strokeStyle = pass ? rim : color;
    const stems = new Path2D();
    const blades = new Path2D();
    for (let i = 0; i < n; i++) {
      if (pass && i % 3) continue;
      const a = -Math.PI * (-0.14 + (1.28 * i) / (n - 1)) + sway * 1.6;
      const len = L * (0.82 + 0.18 * Math.sin(i * 2.4));
      const dx = Math.cos(a) * len, dy = Math.sin(a) * len;
      const droop = len * (0.5 + 0.12 * Math.sin(i * 1.7) + sway * Math.sign(dx) * 0.8);
      const at = (u) => [tx + dx * u, ty + dy * u + droop * u * u];
      stems.moveTo(tx, ty);
      stems.quadraticCurveTo(tx + dx * 0.5, ty + dy * 0.5, ...at(1));
      if (pass) continue;
      for (let j = 2; j <= leaves; j++) {
        const u = j / leaves;
        const [px, py] = at(u);
        const ta = Math.atan2(dy + 2 * droop * u, dx);
        const ll = len * 0.2 * Math.sin(Math.PI * Math.pow(u, 0.75) * 0.94 + 0.12);
        for (const side of [-1, 1]) {
          const la = ta + side * 0.62;
          blades.moveTo(px, py);
          blades.lineTo(px + Math.cos(la) * ll, py + Math.sin(la) * ll + ll * 0.3);
        }
      }
    }
    g.lineWidth = pass ? Math.max(0.6, L * 0.008) : Math.max(0.8, L * (leaves ? 0.02 : 0.07));
    g.stroke(stems);
    if (!pass && leaves) { g.lineWidth = Math.max(0.7, L * 0.014); g.stroke(blades); }
  }
}

export function createSunsetScene(canvas, { carColor = '#d42b2b', exitColor = '#2a1c31', still = false } = {}) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  let F = 700, vx0 = 0, vy0 = 0;       // focal length and vanishing point at rest
  let sky = null, layerX = 0, layerW = 0;
  const cam = { x: 0, y: 1.5, z: CAM_START, vx: 0, vy: 0 };

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    // keep very large screens smooth
    if (window.innerWidth * window.innerHeight * dpr * dpr > 6e6) dpr = Math.max(1, Math.sqrt(6e6 / (window.innerWidth * window.innerHeight)));
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const wide = W > H * 1.1;
    const garagePx = wide ? Math.min(W * 0.45, H * 0.8) : Math.min(W * 0.84, H * 0.56);
    F = (garagePx * -CAM_START) / 9.2;
    vx0 = wide ? W * 0.7 : W * 0.5;
    vy0 = H * (wide ? 0.7 : 0.74);
    layerX = -W * 0.08;
    layerW = W * 1.4;
    sky = paintFarLayers({
      W, H, dpr, layerX, layerW, hy: vy0, unit: Math.min(W, H * 1.4),
      sunX: wide ? W * 0.475 : W * 0.3, cityX: wide ? W * 0.29 : W * 0.7,
    });
  }

  // ───────── near: the 3D world ─────────

  const scaleAt = (z) => F / Math.max(0.12, z - cam.z);
  const visible = (z) => z - cam.z > 0.12;

  // fill a polygon given in world points, cut off neatly at the lens
  function poly(points, fill) {
    const near = cam.z + 0.12;
    const out = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length];
      if (a[2] >= near) out.push(a);
      if ((a[2] >= near) !== (b[2] >= near)) {
        const k = (near - a[2]) / (b[2] - a[2]);
        out.push([mix(a[0], b[0], k), mix(a[1], b[1], k), near]);
      }
    }
    if (out.length < 3) return;
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (const [x, y, z] of out) {
      const s = F / (z - cam.z);
      ctx.lineTo(cam.vx + (x - cam.x) * s, cam.vy - (y - cam.y) * s);
    }
    ctx.closePath();
    ctx.fill();
  }
  const screenY = (y, z) => cam.vy - (y - cam.y) * scaleAt(z);
  const screenX = (x, z) => cam.vx + (x - cam.x) * scaleAt(z);

  // draw flat things facing us at depth z, in metres with y pointing up
  function plane(z, paint) {
    if (!visible(z)) return;
    const s = scaleAt(z);
    ctx.save();
    ctx.translate(cam.vx - cam.x * s, cam.vy + cam.y * s);
    ctx.scale(s, -s);
    paint(s);
    ctx.restore();
  }
  const rect = (x, y, w, h, fill) => { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); };
  const rrect = (x, y, w, h, r, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); };
  function vgrad(y0, y1, ...stops) {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
    return g;
  }
  function pool(x, y, rx, ry, rgb, a) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgba(${rgb},${a})`);
    g.addColorStop(0.5, `rgba(${rgb},${a * 0.38})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  function drawGround(open) {
    const yFar = screenY(0, 2);
    // garden
    poly([[-60, 0, 2], [60, 0, 2], [60, 0, -7], [-60, 0, -7]], vgrad(yFar, screenY(0, -7), '#5d4a4c', '#3a3340'));
    // driveway
    const drive = vgrad(screenY(0, 0), screenY(0, Math.max(-6.6, cam.z + 1)), '#b98d86', '#75606f');
    poly([[-3.3, 0.001, 0], [3.3, 0.001, 0], [3.3, 0.001, -6.4], [-3.3, 0.001, -6.4]], drive);
    for (const z of [-2.1, -4.2]) poly([[-3.3, 0, z], [3.3, 0, z], [3.3, 0, z - 0.035], [-3.3, 0, z - 0.035]], 'rgba(50,30,45,0.35)');
    poly([[-0.018, 0, 0], [0.018, 0, 0], [0.018, 0, -6.4], [-0.018, 0, -6.4]], 'rgba(50,30,45,0.3)');
    // pavement, kerb, road
    poly([[-60, 0, -6.4], [60, 0, -6.4], [60, 0, -7.6], [-60, 0, -7.6]], '#84707c');
    poly([[-60, 0, -6.4], [60, 0, -6.4], [60, 0, -6.44], [-60, 0, -6.44]], 'rgba(40,25,40,0.35)');
    poly([[-60, 0, -7.6], [60, 0, -7.6], [60, 0, -7.75], [-60, 0, -7.75]], '#a58c8c');
    poly([[-60, -0.02, -7.75], [60, -0.02, -7.75], [60, -0.02, -30], [-60, -0.02, -30]], '#332d3b');
    // light from the garage spilling down the drive
    const spill = 0.22 + open * 0.5;
    const y0 = screenY(0, 0), y1 = screenY(0, Math.max(-6.4, cam.z + 0.6));
    const lg = ctx.createLinearGradient(0, y0, 0, y1);
    lg.addColorStop(0, `rgba(255,206,138,${spill})`);
    lg.addColorStop(1, 'rgba(255,196,130,0)');
    poly([[-2.6, 0.002, 0], [2.6, 0.002, 0], [3.3 + open, 0.002, -6.4], [-3.3 - open, 0.002, -6.4]], lg);
  }

  function drawGardenWall() {
    plane(1.2, () => {
      rect(-60, 0, 56, 1.72, vgrad(1.72, 0, '#5b3f56', '#42324a'));
      rect(-60, 1.68, 56, 0.09, '#d79a83');
      ctx.fillStyle = 'rgba(30,18,36,0.28)';
      for (let x = -24; x < -4.6; x += 0.62) for (let y = 0.34; y < 1.4; y += 0.46) {
        ctx.beginPath(); ctx.roundRect(x, y, 0.42, 0.28, 0.07); ctx.fill();
      }
    });
  }

  // spiky desert plant
  function agave(x, z, r, color) {
    plane(z, () => {
      pool(x, 0.02, r * 1.3, r * 0.2, '20,10,25', 0.5);
      for (let i = 0; i < 13; i++) {
        const a = Math.PI * (0.06 + (0.88 * i) / 12);
        const len = r * (0.75 + 0.35 * Math.sin(a));
        const px = x + Math.cos(a) * len, py = Math.sin(a) * len;
        const nx = -Math.sin(a) * r * 0.1, ny = Math.cos(a) * r * 0.1;
        ctx.fillStyle = i % 2 ? color : 'rgba(70,92,92,1)';
        ctx.beginPath();
        ctx.moveTo(x + nx * 0.7, Math.max(0, ny * 0.7));
        ctx.quadraticCurveTo(x + (px - x) * 0.5 + nx * 1.4, py * 0.5 + ny * 1.4, px, py);
        ctx.quadraticCurveTo(x + (px - x) * 0.5 - nx * 1.4, py * 0.5 - ny * 1.4, x - nx * 0.7, Math.max(0, -ny * 0.7));
        ctx.fill();
      }
    });
  }

  function drawHouse(open) {
    if (!visible(0)) return;
    // soffit: the lit underside of the roof
    poly([[-5.5, WALL_H, -1.3], [22, WALL_H, -1.3], [22, WALL_H, 0], [-5.5, WALL_H, 0]], vgrad(screenY(WALL_H, -1.3), screenY(WALL_H, 0), '#8c6257', '#d79c72'));

    plane(0, () => {
      // walls with a hole for the door
      ctx.fillStyle = vgrad(WALL_H, 0, '#d8b0a2', '#b48a8c', '#93707e');
      ctx.beginPath();
      ctx.rect(-4.6, 0, 9.2, WALL_H);
      ctx.rect(-DOOR_W / 2, 0, DOOR_W, DOOR_H);
      ctx.fill('evenodd');
      // cedar boards on the left of the door
      for (let i = 0; i < 12; i++) {
        const x = -4.6 + i * 0.146;
        rect(x, 0, 0.13, WALL_H, vgrad(WALL_H, 0, i % 3 ? '#a8674a' : '#9a5b42', '#6f4038'));
        rect(x + 0.13, 0, 0.016, WALL_H, '#3f2228');
      }
      // right wing: a long window with the evening light on inside
      rect(4.6, 0, 18, WALL_H, vgrad(WALL_H, 0, '#a5807f', '#75596a'));
      rect(5.1, 0.55, 17, 2.25, '#33242e');
      for (let i = 0; i < 9; i++) {
        const x = 5.18 + i * 1.9;
        rect(x, 0.63, 1.8, 2.09, vgrad(2.7, 0.63, '#ffdca0', '#f0aa62', '#b9744c'));
        rect(x, 0.63, 0.42, 2.09, 'rgba(255,240,214,0.35)');
      }
      rect(6.2, 0.63, 0.9, 0.62, 'rgba(90,48,44,0.7)');
      rect(6.62, 1.25, 0.05, 0.5, 'rgba(90,48,44,0.7)');
      ctx.fillStyle = 'rgba(255,248,224,0.95)';
      ctx.beginPath(); ctx.moveTo(6.42, 1.7); ctx.lineTo(6.87, 1.7); ctx.lineTo(6.77, 2.02); ctx.lineTo(6.52, 2.02); ctx.fill();
      // downlights washing the walls
      ctx.save();
      ctx.beginPath(); ctx.rect(-4.6, 0, 9.2, WALL_H); ctx.clip();
      for (const x of [-3.72, 3.6]) {
        pool(x, WALL_H - 0.1, 0.95, 2.6, '255,214,150', 0.62);
        pool(x, WALL_H, 0.3, 0.3, '255,246,220', 1);
      }
      ctx.restore();
      // shadow under the roof edge and at the foot of the wall
      rect(-4.6, 0, 9.2, 0.1, 'rgba(50,28,44,0.5)');
      // door frame
      ctx.strokeStyle = '#2f2430';
      ctx.lineWidth = 0.1;
      ctx.beginPath();
      ctx.moveTo(-DOOR_W / 2 - 0.03, 0); ctx.lineTo(-DOOR_W / 2 - 0.03, DOOR_H + 0.03);
      ctx.lineTo(DOOR_W / 2 + 0.03, DOOR_H + 0.03); ctx.lineTo(DOOR_W / 2 + 0.03, 0);
      ctx.stroke();

      // frosted glass door, glowing from the lights inside
      if (open < 1) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(-DOOR_W / 2, 0, DOOR_W, DOOR_H);
        ctx.clip();
        ctx.translate(0, open * DOOR_H);
        rect(-DOOR_W / 2, 0, DOOR_W, DOOR_H, '#3a2d38');
        const cols = 5, rows = 4;
        const cw = DOOR_W / cols, rh = DOOR_H / rows;
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          rect(-DOOR_W / 2 + c * cw + 0.045, r * rh + 0.04, cw - 0.09, rh - 0.08, vgrad((r + 1) * rh, r * rh, '#ffe3ae', '#f6bd7c'));
        }
        // soft shapes of the workshop behind the glass, and a dimmer bottom
        pool(-1.5, 0.5, 0.9, 1.1, '150,80,60', 0.35);
        pool(1.75, 0.6, 0.7, 1.2, '150,80,60', 0.35);
        rect(-DOOR_W / 2, 0, DOOR_W, DOOR_H, vgrad(DOOR_H, 0, 'rgba(255,240,200,0.12)', 'rgba(120,56,60,0.34)'));
        for (let r = 1; r < rows; r++) rect(-DOOR_W / 2, r * rh - 0.012, DOOR_W, 0.024, '#241a24');
        ctx.restore();
      }
    });

    // roof edge, with the last sun catching the top
    if (visible(-1.3)) plane(-1.3, () => {
      rect(-5.5, WALL_H, 28, 0.34, vgrad(WALL_H + 0.34, WALL_H, '#5c4250', '#402e3e'));
      rect(-5.5, WALL_H + 0.31, 28, 0.045, '#ffc793');
    });
  }

  function drawInterior(light) {
    const Z = ROOM_D, X = ROOM_X, h = WALL_H;
    const zN = Math.max(0, cam.z + 0.12);
    // floor: polished, so it picks up the ceiling lights
    poly([[-X, 0, 0], [X, 0, 0], [X, 0, Z], [-X, 0, Z]], vgrad(screenY(0, Z), screenY(0, zN + 0.4), '#d9c6ae', '#a08c80', '#6d5f60'));
    for (const x of [-1.9, 1.9]) poly([[x - 0.5, 0, 0.6], [x + 0.5, 0, 0.6], [x + 0.4, 0, Z], [x - 0.4, 0, Z]], 'rgba(255,248,228,0.12)');
    for (const x of [-1.5, 1.5]) poly([[x - 0.05, 0, 1.2], [x + 0.05, 0, 1.2], [x + 0.05, 0, 7.8], [x - 0.05, 0, 7.8]], 'rgba(240,178,60,0.9)');
    // ceiling, side walls
    poly([[-X, h, 0], [X, h, 0], [X, h, Z], [-X, h, Z]], '#8b7568');
    const side = (sx) => {
      const g = ctx.createLinearGradient(screenX(sx * X, Z), 0, screenX(sx * X, zN + 0.5), 0);
      g.addColorStop(0, '#d8c2a6');
      g.addColorStop(1, '#8d776c');
      poly([[sx * X, 0, 0], [sx * X, h, 0], [sx * X, h, Z], [sx * X, 0, Z]], g);
      poly([[sx * X, 0, 0], [sx * X, 0.95, 0], [sx * X, 0.95, Z], [sx * X, 0, Z]], 'rgba(46,58,82,0.62)');
      poly([[sx * X, 0.95, 0], [sx * X, 1.03, 0], [sx * X, 1.03, Z], [sx * X, 0.95, Z]], '#e8a13a');
    };
    side(-1); side(1);

    // back wall: pegboard, tools, workbench
    plane(Z, () => {
      rect(-X, 0, X * 2, h, vgrad(h, 0, '#e8d5b8', '#cbb296'));
      rect(-X, 0, X * 2, 0.95, '#4a536b');
      rect(-X, 0.95, X * 2, 0.08, '#e8a13a');
      rrect(-2.9, 1.3, 5.8, 1.5, 0.06, '#a77c56');
      ctx.fillStyle = 'rgba(70,40,24,0.35)';
      for (let x = -2.78; x < 2.85; x += 0.16) for (let y = 1.42; y < 2.75; y += 0.16) ctx.fillRect(x, y, 0.025, 0.025);
      const steel = '#e6e8ec', dark = '#3b3f4b';
      for (let i = 0; i < 7; i++) { // spanners, biggest to smallest
        const x = -2.6 + i * 0.27, len = 0.95 - i * 0.08;
        rrect(x - 0.03, 2.6 - len, 0.06, len, 0.03, steel);
        ctx.fillStyle = steel;
        ctx.beginPath(); ctx.arc(x, 2.6, 0.085, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(x, 2.6 - len, 0.075, 0, TAU); ctx.fill();
        ctx.fillStyle = '#a77c56';
        ctx.beginPath(); ctx.arc(x, 2.6, 0.04, 0, TAU); ctx.fill();
      }
      ['#c8402f', '#e8a13a', '#2f6fb0', '#c8402f', '#3b8a5c'].forEach((c, i) => { // screwdrivers
        const x = -0.45 + i * 0.22;
        rrect(x - 0.045, 2.3, 0.09, 0.32, 0.04, c);
        rect(x - 0.014, 1.85, 0.028, 0.46, steel);
      });
      rrect(0.98, 1.6, 0.08, 1.0, 0.03, '#7a4a2c'); // hammer
      rrect(0.82, 2.48, 0.42, 0.17, 0.04, dark);
      for (const [x, r] of [[1.75, 0.34], [2.42, 0.24]]) { // brake discs
        ctx.fillStyle = '#9ea4b0'; ctx.beginPath(); ctx.arc(x, 2.1, r, 0, TAU); ctx.fill();
        ctx.fillStyle = '#d6dae1'; ctx.beginPath(); ctx.arc(x, 2.1, r * 0.92, 0, TAU); ctx.fill();
        ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(x, 2.1, r * 0.42, 0, TAU); ctx.fill();
      }
      rect(-3.1, 0, 6.2, 0.92, '#39415a'); // bench
      rect(-3.2, 0.9, 6.4, 0.12, '#c48b55');
    });

    // shelves of tyres on the left, tool chest on the right
    for (const z of [6.4, 4.6, 2.9]) if (visible(z)) plane(z, () => {
      pool(-3.6, 0.02, 0.9, 0.12, '20,10,16', 0.55);
      for (let i = 0; i < 4; i++) {
        rrect(-4.05, i * 0.27, 0.92, 0.255, 0.09, vgrad(i * 0.27 + 0.25, i * 0.27, '#4a4650', '#1f1c24'));
        rect(-3.95, i * 0.27 + 0.12, 0.72, 0.02, 'rgba(255,240,220,0.14)');
      }
    });
    const zc = 5.2;
    if (visible(zc)) {
      poly([[3.05, 0.12, zc], [3.05, 1.35, zc], [3.05, 1.35, zc + 1.3], [3.05, 0.12, zc + 1.3]], '#7e1f1c');
      plane(zc, () => {
        pool(3.65, 0.03, 0.9, 0.12, '20,10,16', 0.6);
        rrect(3.05, 0.12, 1.15, 1.23, 0.03, vgrad(1.35, 0.12, '#d8402f', '#a82a22'));
        for (let i = 0; i < 6; i++) {
          rect(3.1, 0.18 + i * 0.19, 1.05, 0.165, 'rgba(255,255,255,0.1)');
          rect(3.25, 0.29 + i * 0.19, 0.75, 0.03, '#e6e8ec');
        }
        for (const x of [3.2, 4.05]) { ctx.fillStyle = '#26232b'; ctx.beginPath(); ctx.arc(x, 0.07, 0.07, 0, TAU); ctx.fill(); }
      });
    }

    // ceiling lights
    for (const z of [1.2, 3.6, 6]) for (const x of [-1.9, 1.9]) {
      poly([[x - 0.16, h - 0.04, z], [x + 0.16, h - 0.04, z], [x + 0.16, h - 0.04, z + 1.5], [x - 0.16, h - 0.04, z + 1.5]], '#fffaf0');
      if (visible(z + 0.75)) plane(z + 0.75, () => pool(x, h - 0.05, 1.3, 0.55, '255,240,206', 0.5));
    }
    // before the lights are fully up the room is a little dimmer
    if (light < 1) {
      ctx.fillStyle = `rgba(90,40,40,${0.35 * (1 - light)})`;
      const s = scaleAt(0);
      if (visible(0)) ctx.fillRect(cam.vx - (DOOR_W / 2) * s, screenY(DOOR_H, 0), DOOR_W * s, DOOR_H * s);
    }
  }

  const shadeHex = (hex, k) => {
    const n = parseInt(hex.slice(1), 16);
    const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k));
    return `rgb(${c.join(',')})`;
  };

  // the car from behind, about 1.9 m wide
  function drawCar(z, brake, inside) {
    plane(z, () => {
      pool(0, 0.09, 1.3, 0.17, '16,8,20', 0.95);
      rect(-0.75, 0.05, 1.5, 0.2, 'rgba(16,8,20,0.75)');
      for (const sx of [-1, 1]) {
        rrect(sx * 0.79 - 0.15, 0, 0.3, 0.62, 0.07, '#15131a');
        rect(sx * 0.79 - 0.1, 0.02, 0.012, 0.5, 'rgba(255,255,255,0.07)');
        rect(sx * 0.79 + 0.08, 0.02, 0.012, 0.5, 'rgba(255,255,255,0.07)');
      }
      // cabin and rear window
      ctx.fillStyle = vgrad(1.27, 0.82, shadeHex(carColor, 0.25), shadeHex(carColor, -0.25));
      ctx.beginPath();
      ctx.moveTo(-0.8, 0.82);
      ctx.bezierCurveTo(-0.7, 0.98, -0.62, 1.2, -0.46, 1.235);
      ctx.quadraticCurveTo(0, 1.3, 0.46, 1.235);
      ctx.bezierCurveTo(0.62, 1.2, 0.7, 0.98, 0.8, 0.82);
      ctx.fill();
      ctx.fillStyle = inside ? vgrad(1.2, 0.86, '#6d6666', '#26242d') : vgrad(1.2, 0.86, '#c98c86', '#5a4360', '#2a2433');
      ctx.beginPath();
      ctx.moveTo(-0.645, 0.87);
      ctx.bezierCurveTo(-0.58, 1.0, -0.52, 1.15, -0.41, 1.175);
      ctx.quadraticCurveTo(0, 1.225, 0.41, 1.175);
      ctx.bezierCurveTo(0.52, 1.15, 0.58, 1.0, 0.645, 0.87);
      ctx.fill();
      // mirrors
      for (const sx of [-1, 1]) rrect(sx * 0.93 - 0.09, 0.88, 0.18, 0.1, 0.04, shadeHex(carColor, -0.35));
      // body
      ctx.fillStyle = vgrad(0.92, 0.24, shadeHex(carColor, 0.3), carColor, shadeHex(carColor, -0.22), shadeHex(carColor, -0.55));
      ctx.beginPath();
      ctx.moveTo(-0.9, 0.24);
      ctx.bezierCurveTo(-0.97, 0.4, -0.985, 0.66, -0.93, 0.78);
      ctx.bezierCurveTo(-0.88, 0.88, -0.72, 0.9, -0.55, 0.905);
      ctx.lineTo(0.55, 0.905);
      ctx.bezierCurveTo(0.72, 0.9, 0.88, 0.88, 0.93, 0.78);
      ctx.bezierCurveTo(0.985, 0.66, 0.97, 0.4, 0.9, 0.24);
      ctx.closePath();
      ctx.fill();
      // ducktail lip
      ctx.fillStyle = shadeHex(carColor, 0.42);
      ctx.beginPath();
      ctx.moveTo(-0.84, 0.86);
      ctx.quadraticCurveTo(0, 1.0, 0.84, 0.86);
      ctx.quadraticCurveTo(0, 0.95, -0.84, 0.86);
      ctx.fill();
      // full-width tail light
      rrect(-0.87, 0.655, 1.74, 0.125, 0.06, '#2a0d14');
      rrect(-0.84, 0.69, 1.68, 0.05, 0.025, brake > 0.5 ? '#ff5a48' : '#e0342e');
      for (const sx of [-1, 1]) {
        rrect(sx * 0.67 - 0.17, 0.675, 0.34, 0.085, 0.04, brake > 0.5 ? '#ff8d78' : '#f4483c');
        pool(sx * 0.67, 0.72, 0.5 + brake * 0.5, 0.26 + brake * 0.26, '255,70,50', 0.3 + brake * 0.5);
      }
      // number plate, bumper, exhausts
      rrect(-0.2, 0.47, 0.4, 0.13, 0.02, '#f4ead6');
      rect(-0.13, 0.515, 0.26, 0.035, '#39415a');
      ctx.fillStyle = '#1d1a22';
      ctx.beginPath();
      ctx.moveTo(-0.84, 0.2); ctx.lineTo(-0.7, 0.4); ctx.lineTo(0.7, 0.4); ctx.lineTo(0.84, 0.2);
      ctx.closePath();
      ctx.fill();
      for (let i = -2; i <= 2; i++) rect(i * 0.13 - 0.01, 0.2, 0.02, 0.17, '#37323d');
      for (const sx of [-1, 1]) for (const o of [0.44, 0.58]) {
        ctx.fillStyle = '#b9bcc6'; ctx.beginPath(); ctx.arc(sx * o, 0.295, 0.055, 0, TAU); ctx.fill();
        ctx.fillStyle = '#0e0c12'; ctx.beginPath(); ctx.arc(sx * o, 0.295, 0.04, 0, TAU); ctx.fill();
      }
    });
  }

  // world palms: x, z, height, lean
  const PALMS = [
    { x: 5.6, z: 5, h: 9.6, lean: 0.05, c: '#3d2541' },
    { x: 8.3, z: 3.4, h: 7.4, lean: -0.05, c: '#37213c' },
    { x: -5.9, z: 6, h: 6.6, lean: -0.04, c: '#452a47' },
    { x: 3.1, z: 16, h: 10.4, lean: -0.04, c: '#5d3955' },
  ];

  // time in seconds; k = how far through the entrance we are, in seconds (0 = resting)
  function draw(t, k = 0) {
    const open = smooth((k - 0.35) / 1.75);
    const glide = smooth((k - 0.5) / 4.0);
    const drive = smooth((k - 1.15) / 2.75);
    const centre = smooth((k - 0.2) / 2.6);
    cam.z = mix(CAM_START, CAM_END, glide);
    cam.vx = mix(vx0, W / 2, centre);
    cam.vy = mix(vy0, H * 0.56, centre);
    const carZ = mix(CAR_START, CAR_END, drive);
    const wind = still ? 0 : t;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (cam.z < -0.1) {
      // the far layers slide with the view and grow a touch as we move in
      const grow = 1 + glide * 0.1;
      const put = (img, drift) => ctx.drawImage(img, cam.vx + (layerX - vx0 + drift) * grow, cam.vy - vy0 * grow, layerW * grow, H * grow);
      ctx.fillStyle = '#2c3a68';
      ctx.fillRect(0, 0, W, H);
      put(sky.far, 0);
      put(sky.clouds, Math.sin(wind * 0.012) * W * 0.05);
      put(sky.city, 0);
      // a plane coming in to land
      if (!still && k === 0) {
        const u = (t * 0.011 + 0.2) % 1;
        const px = W * (1.05 - u * 1.15), py = vy0 * (0.36 + u * 0.3);
        ctx.fillStyle = `rgba(255,250,235,${Math.sin(t * 5) > 0.75 ? 1 : 0.5})`;
        ctx.beginPath(); ctx.arc(px, py, 1.4, 0, TAU); ctx.fill();
      }
      drawGround(open);
      drawGardenWall();
      for (const p of PALMS) if (visible(p.z)) {
        const s = scaleAt(p.z);
        const sway = Math.sin(wind * 0.7 + p.x) * 0.02 + Math.sin(wind * 1.63 + p.x * 2) * 0.007;
        drawPalm(ctx, screenX(p.x, p.z), screenY(0, p.z), p.h * s, p.c, p.lean, sway, 0.27, 'rgba(255,190,130,0.35)');
      }
    }
    if (open > 0) drawInterior(open);
    if (carZ > 0) drawCar(carZ, smooth((k - 2.9) / 0.4), true);
    drawHouse(open);
    if (cam.z < -0.4) {
      agave(-4.05, -0.7, 0.62, '#5d7a74');
      agave(3.75, -0.7, 0.52, '#5d7a74');
      agave(4.75, -1.1, 0.74, '#56706e');
      agave(6.9, -1, 0.56, '#5d7a74');
    }
    if (carZ <= 0) drawCar(carZ, k > 0 && k < 1.1 ? 1 : 0, false);

    // the lights go down and the view hands over to the menu
    const glow = smooth((k - 3.3) / 1.2);
    if (glow > 0) {
      ctx.globalAlpha = glow;
      ctx.fillStyle = exitColor;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }

  resize();
  return { resize, draw, duration: 4.2 };
}

// The same evening seen from inside the garage: the strip of sunset at the top of the menu.
// It fills its canvas, and only moves while it can be seen.
export function mountSunsetWindow(canvas) {
  const ctx = canvas.getContext('2d');
  const still = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  // x across the strip, foot of the trunk below the horizon, height, lean
  const PALMS = [
    { x: 0.515, h: 0.6, lean: 0.04, c: '#5d3955' },
    { x: 0.9, h: 0.86, lean: -0.05, c: '#402843' },
    { x: 0.965, h: 0.66, lean: 0.05, c: '#37213c' },
  ];
  let W = 0, H = 0, dpr = 1, sky = null, hy = 0, raf = 0, last = 0;

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || (w === W && h === H)) return;
    W = w; H = h;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    hy = H - 74; // the bench covers the bottom edge
    const wide = W > 760;
    sky = paintFarLayers({
      W, H, dpr, layerX: -W * 0.06, layerW: W * 1.12, hy, unit: Math.min(W * 1.5, H * 1.75),
      sunX: W * (wide ? 0.6 : 0.3), cityX: W * (wide ? 0.745 : 0.68),
    });
    draw(last);
  }
  function draw(t) {
    if (!sky) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(sky.far, -W * 0.06, 0, W * 1.12, H);
    ctx.drawImage(sky.clouds, -W * 0.06 + Math.sin(t * 0.012) * W * 0.05, 0, W * 1.12, H);
    ctx.drawImage(sky.city, -W * 0.06, 0, W * 1.12, H);
    ctx.fillStyle = '#4b2f4a';
    ctx.fillRect(0, hy + 1, W, H - hy);
    for (const p of PALMS) {
      if (W <= 760 && p.x < 0.6) continue;
      const sway = Math.sin(t * 0.7 + p.x * 9) * 0.02 + Math.sin(t * 1.63 + p.x * 17) * 0.007;
      drawPalm(ctx, p.x * W, H, p.h * H, p.c, p.lean, sway, 0.27, 'rgba(255,190,130,0.35)');
    }
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    // slow movement, so about 30 pictures a second is plenty; rest while the front page is on top
    if (now / 1000 - last < 0.03 || document.body.classList.contains('splash-open')) return;
    last = now / 1000;
    draw(last);
  }
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([e]) => {
    cancelAnimationFrame(raf);
    if (e.isIntersecting && !still) raf = requestAnimationFrame(frame);
  }).observe(canvas);
  resize();
}
