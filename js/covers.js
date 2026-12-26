// Realistic rendered cover art for the lab cards on the main menu.
// Every cover is a small "studio shot" drawn with the shared render kit.
import {
  tube, boltHead, groundShadow, coolingFan, withShadow, shade,
} from './render-kit.js?v=2';

export const COVER_W = 420;
export const COVER_H = 190;

const photo = (name) => {
  const img = new Image();
  img.src = new URL(`../img/${name}?v=1`, import.meta.url).href;
  return img;
};
export const PHOTOS = {
  'engine-sim': photo('engine-i4.webp'), 'iconic-engines': photo('engine-v8.webp'),
  'suspension-lab': photo('suspension.webp'), 'wind-tunnel': photo('car-lmp.webp'), 'dyno-tuner': photo('car-coupe.webp'),
  'brake-lab': photo('car-coupe.webp'), 'battery-trip': photo('car-coupe.webp'),
};

// Studio set: the front page's sunset as the wall, a polished dusk floor and a warm key light.
export function studio(ctx, W, H, floorY, keyX = W * 0.62) {
  const wall = ctx.createLinearGradient(0, 0, 0, floorY);
  wall.addColorStop(0, '#41315f');
  wall.addColorStop(0.42, '#8a4f78');
  wall.addColorStop(0.76, '#d5716c');
  wall.addColorStop(1, '#f6a566');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, W, floorY);
  const fl = ctx.createLinearGradient(0, floorY, 0, H);
  fl.addColorStop(0, '#5a3a55');
  fl.addColorStop(1, '#2a1c31');
  ctx.fillStyle = fl;
  ctx.fillRect(0, floorY, W, H - floorY);
  ctx.fillStyle = 'rgba(255,214,160,0.45)';
  ctx.fillRect(0, floorY, W, 1);
  // low sun behind the subject
  const kl = ctx.createRadialGradient(keyX, floorY * 0.7, 4, keyX, floorY * 0.7, W * 0.42);
  kl.addColorStop(0, 'rgba(255,226,165,0.6)');
  kl.addColorStop(1, 'rgba(255,200,130,0)');
  ctx.fillStyle = kl;
  ctx.fillRect(0, 0, W, floorY);
}

function finish(ctx, W, H) {
  const vg = ctx.createRadialGradient(W / 2, H * 0.5, H * 0.35, W / 2, H * 0.5, W * 0.7);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(30,14,40,0.4)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
  // glossy top sheen like a printed card
  const sh = ctx.createLinearGradient(0, 0, 0, H * 0.45);
  sh.addColorStop(0, 'rgba(255,255,255,0.07)');
  sh.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sh;
  ctx.fillRect(0, 0, W, H * 0.45);
}

// Mirror a drawing onto the floor for a polished-floor reflection.
function reflect(ctx, floorY, a, draw) {
  ctx.save();
  ctx.globalAlpha = a;
  ctx.translate(0, floorY * 2);
  ctx.scale(1, -1);
  draw();
  ctx.restore();
  const fade = ctx.createLinearGradient(0, floorY, 0, floorY + 60);
  fade.addColorStop(0, 'rgba(42,28,49,0)');
  fade.addColorStop(1, 'rgba(42,28,49,0.9)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, floorY, COVER_W, 80);
}

const COVERS = {
  'battery-trip'(ctx, W, H) {
    const floorY = 160;
    studio(ctx, W, H, floorY, 200);
    const car = PHOTOS['battery-trip'];
    const drawCar = () => { // all but the exhaust pipe: this one is electric
      ctx.save();
      ctx.beginPath();
      for (const [x, y] of [[0, 0], [1, 0], [1, 0.67], [0.982, 0.685], [0.955, 0.76], [0.955, 1], [0, 1]]) ctx.lineTo(60 + x * 240, 85 + y * 75);
      ctx.clip();
      ctx.drawImage(car, 60, 85, 240, 75);
      ctx.restore();
    };
    drawCar();
    reflect(ctx, floorY + 2, 0.16, drawCar);
    // the charger, its cable and a glowing screen
    groundShadow(ctx, 358, floorY + 4, 40, 6, 0.6);
    const post = ctx.createLinearGradient(336, 0, 380, 0);
    post.addColorStop(0, '#fffaf0'); post.addColorStop(1, '#b9aea4');
    ctx.fillStyle = post;
    ctx.beginPath(); ctx.roundRect(336, 44, 44, floorY - 40, 7); ctx.fill();
    ctx.fillStyle = '#2ec4b6';
    ctx.beginPath(); ctx.roundRect(336, 44, 44, 13, [7, 7, 0, 0]); ctx.fill();
    ctx.fillStyle = '#17231f';
    ctx.beginPath(); ctx.roundRect(343, 66, 30, 36, 3); ctx.fill();
    ctx.fillStyle = '#7dffae';
    ctx.shadowColor = '#7dffae'; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.moveTo(361, 69); ctx.lineTo(350, 87); ctx.lineTo(357, 87); ctx.lineTo(354, 99); ctx.lineTo(366, 81); ctx.lineTo(359, 81); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#17131c';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(338, 118); ctx.bezierCurveTo(318, 176, 300, 160, 281, 113); ctx.stroke();
    ctx.fillStyle = '#2ec4b6';
    ctx.beginPath(); ctx.arc(281, 112, 6, 0, Math.PI * 2); ctx.fill();
    finish(ctx, W, H);
  },

  'brake-lab'(ctx, W, H) {
    const floorY = 160;
    studio(ctx, W, H, floorY, 250);
    // it has slid in from the right: rubber on the floor and smoke at the wheels
    ctx.fillStyle = 'rgba(10,6,14,0.55)';
    ctx.fillRect(150, floorY, W - 150, 2.5);
    ctx.fillRect(310, floorY + 4, W - 310, 2.5);
    const drawCar = () => ctx.drawImage(PHOTOS['brake-lab'], 118, 85, 240, 75);
    drawCar();
    reflect(ctx, floorY + 2, 0.16, drawCar);
    for (const [x, y, r, a] of [[176, 152, 15, 0.34], [194, 144, 19, 0.24], [216, 138, 21, 0.14], [334, 152, 17, 0.36], [356, 142, 23, 0.26], [384, 134, 27, 0.16]]) {
      const g = ctx.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, `rgba(255,244,232,${a})`);
      g.addColorStop(1, 'rgba(255,244,232,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // the cone it just missed
    ctx.fillStyle = '#2b2422';
    ctx.fillRect(56, floorY - 2, 40, 6);
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath(); ctx.moveTo(61, floorY - 2); ctx.lineTo(72, floorY - 52); ctx.lineTo(80, floorY - 52); ctx.lineTo(91, floorY - 2); ctx.fill();
    ctx.fillStyle = '#fff6e4';
    ctx.beginPath(); ctx.moveTo(65, floorY - 20); ctx.lineTo(68.4, floorY - 35); ctx.lineTo(83.6, floorY - 35); ctx.lineTo(87, floorY - 20); ctx.fill();
    finish(ctx, W, H);
  },

  'suspension-lab'(ctx, W, H) {
    const floorY = 172;
    studio(ctx, W, H, floorY, 250);
    const draw = () => ctx.drawImage(PHOTOS['suspension-lab'], 118, 12, 212, 164);
    reflect(ctx, floorY + 8, 0.16, draw);
    groundShadow(ctx, 290, floorY + 5, 48, 6, 0.6);
    draw();
    // travel arrows
    ctx.strokeStyle = 'rgba(255,246,228,0.95)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(352, 60); ctx.lineTo(352, 160); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#fff6e4';
    for (const [y, d] of [[56, -1], [164, 1]]) { ctx.beginPath(); ctx.moveTo(344, y - d * -6); ctx.lineTo(360, y - d * -6); ctx.lineTo(352, y + d * 4); ctx.fill(); }
    finish(ctx, W, H);
  },

  // Every lab card except the drivetrain one shows a render of the real 3D lab model (see docs/architecture.md).
  'engine-sim'(ctx, W, H) {
    const floorY = 162;
    studio(ctx, W, H, floorY, 210);
    const draw = () => ctx.drawImage(PHOTOS['engine-sim'], 82, 6, 256, 176);
    reflect(ctx, floorY + 13, 0.16, draw);
    groundShadow(ctx, 205, floorY + 11, 112, 8, 0.6);
    draw();
    finish(ctx, W, H);
  },

  'iconic-engines'(ctx, W, H) {
    const floorY = 162;
    studio(ctx, W, H, floorY, 210);
    groundShadow(ctx, 212, floorY + 12, 128, 8, 0.6);
    ctx.drawImage(PHOTOS['iconic-engines'], 74, 4, 272, 180);
    finish(ctx, W, H);
  },

  'wind-tunnel'(ctx, W, H) {
    const floorY = 160;
    studio(ctx, W, H, floorY, 230);
    // honeycomb inlet on the left
    ctx.save();
    ctx.fillStyle = '#11161d';
    ctx.fillRect(0, 0, 34, floorY);
    ctx.strokeStyle = 'rgba(150,190,230,0.35)';
    ctx.lineWidth = 1;
    for (let y = 0; y < floorY; y += 9) for (let x = (y / 9) % 2 ? 4 : 0; x < 34; x += 9) {
      ctx.beginPath();
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; ctx.lineTo(x + Math.cos(a) * 4.5, y + Math.sin(a) * 4.5); }
      ctx.closePath(); ctx.stroke();
    }
    ctx.restore();
    // moving belt
    ctx.fillStyle = '#20262f';
    ctx.fillRect(60, floorY - 2, 320, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let x = 64; x < 380; x += 16) ctx.fillRect(x, floorY, 8, 1);
    const carX = 230;
    const drawCar = () => ctx.drawImage(PHOTOS['wind-tunnel'], 80, 97, 300, 65);
    // smoke streamlines bending over the body
    const lines = [26, 44, 60, 74, 88, 100];
    for (const [i, y0] of lines.entries()) {
      const lift = Math.max(0, 1 - Math.abs(y0 - 96) / 80);
      ctx.save();
      ctx.shadowColor = 'rgba(120,200,255,0.9)';
      ctx.shadowBlur = 6;
      ctx.strokeStyle = `rgba(200,235,255,${0.35 + i * 0.07})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(34, y0);
      ctx.bezierCurveTo(110, y0, 150, y0 - 34 * lift, carX, y0 - 40 * lift);
      ctx.bezierCurveTo(300, y0 - 40 * lift, 330, y0 - 10 * lift, W, y0 + 8 * lift);
      ctx.stroke();
      ctx.restore();
    }
    drawCar();
    reflect(ctx, floorY + 2, 0.18, drawCar);
    // downforce arrows
    ctx.fillStyle = '#4ce38a';
    for (const x of [150, 300]) {
      ctx.fillRect(x - 2, 20, 4, 20);
      ctx.beginPath(); ctx.moveTo(x - 8, 40); ctx.lineTo(x + 8, 40); ctx.lineTo(x, 50); ctx.fill();
    }
    finish(ctx, W, H);
  },

  'dyno-tuner'(ctx, W, H) {
    const floorY = 158;
    studio(ctx, W, H, floorY, 220);
    // two steel rollers under the driven wheels
    ctx.fillStyle = '#07090c';
    ctx.fillRect(276, floorY - 6, 74, 18);
    ctx.fillStyle = '#39424d'; // the steel deck it is strapped to
    ctx.fillRect(88, floorY - 5, 188, 9);
    ctx.fillStyle = '#e0a82e';
    ctx.fillRect(88, floorY - 5, 188, 1.5);
    for (const x of [298, 328]) {
      const g = ctx.createLinearGradient(0, floorY - 10, 0, floorY + 10);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#9aa4b0'); g.addColorStop(1, '#3a414b');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, floorY + 1, 11, 0, Math.PI * 2); ctx.fill();
    }
    coolingFan(ctx, 46, 104, 34, 0.7); // in front of the car
    const draw = () => ctx.drawImage(PHOTOS['dyno-tuner'], 92, 69, 270, 85);
    groundShadow(ctx, 230, floorY + 2, 130, 6, 0.6);
    draw();
    // exhaust flame from the rear (right)
    const ex = 360, ey = floorY - 23;
    ctx.save();
    ctx.shadowColor = '#ff8a00'; ctx.shadowBlur = 18;
    const fg = ctx.createLinearGradient(ex, 0, ex + 44, 0);
    fg.addColorStop(0, 'rgba(160,200,255,0.95)'); fg.addColorStop(0.3, 'rgba(255,230,160,0.95)'); fg.addColorStop(1, 'rgba(255,90,0,0)');
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.moveTo(ex, ey - 4); ctx.quadraticCurveTo(ex + 22, ey - 10, ex + 44, ey); ctx.quadraticCurveTo(ex + 22, ey + 9, ex, ey + 4); ctx.fill();
    ctx.restore();
    // live power curve on a screen
    ctx.save();
    ctx.fillStyle = 'rgba(8,12,18,0.85)';
    ctx.strokeStyle = 'rgba(160,180,210,0.4)';
    ctx.beginPath(); ctx.roundRect(300, 8, 106, 56, 6); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#ff4d4d'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= 90; x += 3) { const v = Math.sin((x / 90) * Math.PI * 0.85); ctx.lineTo(308 + x, 56 - v * 40); }
    ctx.stroke();
    ctx.strokeStyle = '#ffd23f';
    ctx.beginPath();
    for (let x = 0; x <= 90; x += 3) { const v = 0.75 + 0.2 * Math.sin((x / 90) * Math.PI) - x / 400; ctx.lineTo(308 + x, 56 - v * 38); }
    ctx.stroke();
    ctx.restore();
    finish(ctx, W, H);
  },

  'drivetrain-joints'(ctx, W, H) {
    const floorY = 176;
    studio(ctx, W, H, floorY, 210);
    const jx = 205, jy = 92;
    // left shaft (input) level, right shaft bent down 18 degrees
    tube(ctx, 10, jy, jx - 30, jy, 20, '#c9d1db', { chrome: true });
    const bend = 0.32;
    const ex = jx + Math.cos(bend) * 210, ey = jy + Math.sin(bend) * 210;
    tube(ctx, jx + Math.cos(bend) * 30, jy + Math.sin(bend) * 30, ex, ey, 20, '#c9d1db', { chrome: true });
    // yokes
    const yoke = (ang, col) => {
      ctx.save();
      ctx.translate(jx, jy);
      ctx.rotate(ang);
      withShadow(ctx, () => {
        const g = ctx.createLinearGradient(0, -30, 0, 30);
        g.addColorStop(0, shade(col, -0.4)); g.addColorStop(0.35, '#ffffff'); g.addColorStop(0.6, col); g.addColorStop(1, shade(col, -0.6));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-40, -12); ctx.lineTo(-22, -12); ctx.lineTo(-8, -30); ctx.lineTo(10, -30); ctx.lineTo(10, -18);
        ctx.lineTo(-6, -18); ctx.lineTo(-14, -8); ctx.lineTo(-14, 8); ctx.lineTo(-6, 18); ctx.lineTo(10, 18); ctx.lineTo(10, 30);
        ctx.lineTo(-8, 30); ctx.lineTo(-22, 12); ctx.lineTo(-40, 12); ctx.closePath();
        ctx.fill();
      }, 8, 2, 4, 0.5);
      ctx.restore();
    };
    yoke(0, '#8d96a2');
    yoke(bend + Math.PI, '#7d8794');
    // cross / spider with bearing caps
    ctx.save();
    ctx.translate(jx, jy);
    ctx.rotate(bend / 2);
    tube(ctx, 0, -26, 0, 26, 10, '#d6a632');
    tube(ctx, -26, 0, 26, 0, 10, '#d6a632');
    for (const [x, y] of [[0, -26], [0, 26], [-26, 0], [26, 0]]) {
      const g = ctx.createRadialGradient(x - 2, y - 2, 1, x, y, 8);
      g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#59626e');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, 7.5, 0, Math.PI * 2); ctx.fill();
    }
    boltHead(ctx, 0, 0, 6, '#e8c15a');
    ctx.restore();
    // rubber CV boot further down the output shaft
    ctx.save();
    const bx = jx + Math.cos(bend) * 130, by = jy + Math.sin(bend) * 130;
    ctx.translate(bx, by);
    ctx.rotate(bend);
    for (let i = 0; i < 6; i++) {
      const r = 12 + Math.sin((i / 5) * Math.PI) * 12;
      const g = ctx.createLinearGradient(0, -r, 0, r);
      g.addColorStop(0, '#3a3f47'); g.addColorStop(0.3, '#7a808a'); g.addColorStop(1, '#0c0e11');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(-30 + i * 11, 0, 7, r, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    // angle callout
    ctx.strokeStyle = 'rgba(255,246,228,0.95)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(jx, jy, 64, 0, bend); ctx.stroke();
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(jx + 30, jy); ctx.lineTo(jx + 110, jy); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#fff6e4';
    ctx.font = 'bold 12px "JetBrains Mono", monospace';
    ctx.fillText('18°', jx + 72, jy + 14);
    groundShadow(ctx, 210, floorY + 2, 190, 6, 0.5);
    finish(ctx, W, H);
  },
};

// scale = canvas pixels per cover pixel; the transition into a lab asks for a bigger picture
export function drawCover(id, canvas, scale = Math.min(2, window.devicePixelRatio || 1)) {
  const draw = COVERS[id];
  if (!draw) return false;
  canvas.width = Math.round(COVER_W * scale);
  canvas.height = Math.round(COVER_H * scale);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  const img = PHOTOS[id];
  if (img && !img.naturalWidth) { // not here yet: show the empty studio, then paint again when it lands
    studio(ctx, COVER_W, COVER_H, 162);
    if (!img.complete) img.addEventListener('load', () => drawCover(id, canvas, scale), { once: true });
    return true;
  }
  draw(ctx, COVER_W, COVER_H);
  return true;
}
