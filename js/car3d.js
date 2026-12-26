// Cars and wheels as real 3D models, for the wind tunnel, the dyno and the menu cards.
// A body is one smooth skin stretched over cross-sections: a few curves along the car give the height, width,
// shoulder and roof at each point, in mm. Windows, doors, lights and stripes are painted on that skin.
// Axes: nose at -x, up = +y, wheels on z. x = 0 is halfway between the axles, y = 0 the road.
import {
  THREE, V3, gl, merge, extrude, box, rodZ, lathe, poly, circleHole, member, tube, part, painted,
} from './kit3d.js?v=1';

const PI = Math.PI;
const RAD = PI / 180;
const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const ease = (t) => { const c = clamp01(t); return c * c * (3 - 2 * c); };

// Smooth curve through [x, value] points that never overshoots them.
function curve(pts) {
  const n = pts.length;
  const d = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / (p[0] - pts[i][0]));
  const m = pts.map((_, i) => {
    if (i === 0) return d[0];
    if (i === n - 1) return d[n - 2];
    return d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  });
  return (x) => {
    if (x <= pts[0][0]) return pts[0][1];
    if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 1;
    while (pts[i][0] < x) i++;
    const h = pts[i][0] - pts[i - 1][0];
    const t = (x - pts[i - 1][0]) / h;
    const [t2, t3] = [t * t, t * t * t];
    return (2 * t3 - 3 * t2 + 1) * pts[i - 1][1] + (t3 - 2 * t2 + t) * h * m[i - 1] + (3 * t2 - 2 * t3) * pts[i][1] + (t3 - t2) * h * m[i];
  };
}

/* ------------------------------------------------ the skin ------------------------------------------------ */
// Seven points round half of the section: floor middle, sill, widest, shoulder, bottom of the glass, roof edge, roof middle.
const KNOTS = 6;
function skin(spec) {
  const c = {};
  for (const k of ['top', 'belt', 'wide', 'floor', 'sill', 'bow']) c[k] = curve(spec[k]);
  const [x0, x1] = [spec.top[0][0], spec.top[spec.top.length - 1][0]];
  const [glassZ, roofZ] = spec.cabin || [0, 0];
  const high = spec.cabinH || 1e9; // from shoulder to roof
  const section = (x) => {
    const [top, belt, w, floor, sill] = [c.top(x), c.belt(x), c.wide(x), c.floor(x), c.sill(x)];
    const up = Math.max(0, top - belt);
    const cab = ease((up / high) * 3.2 - 0.15);
    const lean = clamp01(up / high);
    const crown = spec.crown ?? 0.05;
    const dip = top < belt; // between tall front wings the bonnet sits in a valley
    if (dip) return [[floor, 0], [mix(floor, sill, 0.55), w * 0.93], [mix(sill, belt, 0.5), w], [belt, w * (spec.shoulder ?? 0.94)], [belt - 6, w * 0.7], [mix(belt, top, 0.9), w * 0.46], [top, 0]];
    return [
      [floor, 0], [mix(floor, sill, 0.55), w * 0.93], [mix(sill, belt, 0.5), w], [belt, w * (spec.shoulder ?? 0.94)],
      [mix(mix(belt, top, 0.42), belt + 14, cab), mix(w * 0.8, Math.min(glassZ, w * 0.9), cab)],
      [mix(mix(belt, top, 0.86), top - high * crown * 2, cab), mix(w * 0.48, mix(glassZ, roofZ, lean), cab)],
      [top, 0],
    ];
  };
  const at = (pts, v) => { // Catmull-Rom round the section, tightened so shoulders stay crisp
    const i = Math.min(KNOTS - 1, Math.floor(v));
    const t = v - i;
    const p = (k) => (k < 0 ? [pts[1][0], -pts[1][1]] : k > KNOTS ? [pts[KNOTS - 1][0], -pts[KNOTS - 1][1]] : pts[k]);
    const [a, b, d, e] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    const k = spec.tight ?? 0.36;
    const out = [0, 0];
    for (let q = 0; q < 2; q++) {
      const [m0, m1] = [(d[q] - a[q]) * k, (e[q] - b[q]) * k];
      const [t2, t3] = [t * t, t * t * t];
      out[q] = (2 * t3 - 3 * t2 + 1) * b[q] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * d[q] + (t3 - t2) * m1;
    }
    return out;
  };
  const wMax = Math.max(...spec.wide.map((p) => p[1]));
  const point = (x, v) => { // on the +z side
    const [y, z] = at(section(x), v);
    return V3(x + c.bow(x) * (z / wMax) ** 2, y, z + (spec.shift ? spec.shift(x) : 0));
  };
  const NX = spec.nx || 150;
  const NV = spec.nv || 60;
  const xs = [...Array(NX + 1)].map((_, i) => { // closer together at both ends, where the shape turns fast
    const t = i / NX;
    return mix(x0, x1, mix(t, 0.5 - 0.5 * Math.cos(t * PI), 0.75));
  });
  const pos = [];
  const uv = [];
  const index = [];
  const ring = NV * 2 + 1;
  for (const x of xs) {
    const s = section(x);
    for (let j = 0; j < ring; j++) {
      const v = (Math.min(j, 2 * NV - j) / NV) * KNOTS;
      const [y, z] = at(s, v);
      const side = j <= NV ? 1 : -1;
      pos.push(x + c.bow(x) * (z / wMax) ** 2, y, side * z + (spec.shift ? spec.shift(x) : 0));
      uv.push((x - x0) / (x1 - x0), v / KNOTS);
    }
  }
  for (let i = 0; i < NX; i++) for (let j = 0; j < ring - 1; j++) {
    const a = i * ring + j;
    index.push(a, a + ring, a + 1, a + 1, a + ring, a + ring + 1);
  }
  for (const [i, flip] of [[0, false], [NX, true]]) { // close both ends
    const base = pos.length / 3;
    let [y, n] = [0, 0];
    for (let j = 0; j < ring; j++) { y += pos[(i * ring + j) * 3 + 1]; n++; }
    pos.push(xs[i], y / n, spec.shift ? spec.shift(xs[i]) : 0);
    uv.push(i ? 1 : 0, 0.42);
    for (let j = 0; j < ring - 1; j++) {
      const a = i * ring + j;
      if (flip) index.push(base, a + 1, a); else index.push(base, a, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return { geometry: g, point, x0, x1 };
}
// Where the skin's side is at height y above the road, for things that must sit exactly on it.
function sideAt(s, x, y) {
  let best = null;
  for (let v = 0.9; v <= 4.4; v += 0.02) {
    const p = s.point(x, v);
    const q = s.point(x - (p.x - x), v);
    if (!best || Math.abs(q.y - y) < Math.abs(best.y - y)) best = q;
  }
  return best;
}

/* ------------------------------------------------ wheels ------------------------------------------------ */
// Axle along z, outside face at +z. spin holds what turns, still what does not (the brake caliper).
export function buildWheel({ r, w, rim = r * 0.7, spokes = 10, style = 'road', colour = '#b9bec5', stripe, disc = rim * 0.78, caliper = '#c3271f', owned }) {
  const own = (m) => { owned.push(m); return m; };
  const rubber = own(new THREE.MeshStandardMaterial({ color: '#191a1c', roughness: 0.82, metalness: 0 }));
  const metal = own(new THREE.MeshStandardMaterial({ color: colour, roughness: 0.3, metalness: 0.85 }));
  const spin = new THREE.Group();
  const still = new THREE.Group();
  const h = w / 2;
  const slick = style !== 'road';
  // tyre, rim edge to rim edge; road tyres get four grooves
  const half = [[rim * 0.985, h * 0.86], [rim + (r - rim) * 0.12, h * 0.95], [mix(rim, r, 0.45), h], [mix(rim, r, 0.8), h * 0.97], [r - w * 0.03, h * 0.88], [r - w * 0.006, h * 0.72]];
  const tread = [];
  if (!slick) for (const [z, cut] of [[0.56, 0], [0.55, 1], [0.44, 1], [0.43, 0], [0.16, 0], [0.15, 1], [0.03, 1], [0.02, 0]]) tread.push([r - (cut ? 8 : 0), h * z]);
  const prof = [...half, ...tread];
  const full = [...prof, ...prof.slice().reverse().map(([a, z]) => [a, -z])];
  part([lathe(full.reverse(), 72).rotateX(PI / 2)], rubber, spin);
  if (!slick) { // sipes across the tread blocks
    const cuts = [];
    for (let k = 0; k < 64; k++) for (const z of [-0.78, -0.3, 0.3, 0.78]) {
      cuts.push(box(5, 2, h * 0.24).rotateY(z > 0 ? 0.35 : -0.35).translate(0, r - 0.6, z * h * (Math.abs(z) > 0.5 ? 0.86 : 1)).rotateZ((k / 64) * PI * 2 + (z > 0 ? 0.03 : 0)));
    }
    part(cuts, gl.mats.ring, spin).castShadow = false;
  }
  if (stripe) {
    const m = own(new THREE.MeshStandardMaterial({ color: stripe, roughness: 0.6, side: THREE.DoubleSide }));
    for (const s of [1, -1]) part([new THREE.RingGeometry(mix(rim, r, 0.5), mix(rim, r, 0.62), 72).translate(0, 0, s * (h * 1.0 + 1))], m, spin).castShadow = false;
  }
  // rim: barrel, lip, spokes, hub
  const metalParts = [lathe([[rim * 0.93, -h * 0.84], [rim * 1.0, -h * 0.88], [rim * 1.02, -h * 0.84], [rim * 0.95, -h * 0.7], [rim * 0.9, 0], [rim * 0.95, h * 0.7], [rim * 1.02, h * 0.84], [rim * 1.0, h * 0.9], [rim * 0.94, h * 0.86], [rim * 0.89, h * 0.6], [rim * 0.86, 0], [rim * 0.9, -h * 0.7], [rim * 0.93, -h * 0.84]].reverse(), 60).rotateX(PI / 2)];
  const spokeOut = V3(0, rim * 0.93, h * 0.66);
  const spokeIn = V3(0, rim * 0.16, h * 0.5);
  for (let k = 0; k < spokes; k++) {
    const a = (k / spokes) * PI * 2;
    const twin = style === 'road' || style === 'race' ? [-0.13, 0.13] : [0];
    for (const t of twin) {
      const g = member(spokeIn, spokeOut, rim * (twin.length > 1 ? 0.066 : 0.08), rim * 0.052, 1, 8);
      metalParts.push(g.rotateZ(a + (t * 5) / spokes));
    }
  }
  metalParts.push(rodZ(rim * 0.2, h * 0.36, 0, 0, h * 0.42, 36));
  part(metalParts, metal, spin);
  const nut = [];
  if (style === 'road') for (let k = 0; k < 5; k++) nut.push(new THREE.CylinderGeometry(rim * 0.032, rim * 0.032, 14, 6).rotateX(PI / 2).translate(Math.cos(k * 1.2566) * rim * 0.13, Math.sin(k * 1.2566) * rim * 0.13, h * 0.62));
  else nut.push(new THREE.CylinderGeometry(rim * 0.075, rim * 0.1, h * 0.24, 6).rotateX(PI / 2).translate(0, 0, h * 0.68));
  part(nut, style === 'road' ? gl.mats.dark : gl.mats.exhaust, spin);
  // brake disc with drilled holes, and the caliper that grips it
  const ds = new THREE.Shape();
  ds.absarc(0, 0, disc, 0, PI * 2);
  ds.holes.push(circleHole(0, 0, disc * 0.55));
  for (let k = 0; k < 24; k++) ds.holes.push(circleHole(Math.cos((k * PI) / 12) * disc * (k % 2 ? 0.72 : 0.86), Math.sin((k * PI) / 12) * disc * (k % 2 ? 0.72 : 0.86), disc * 0.022));
  part([extrude(ds, 24, h * 0.02, 0, 40)], gl.mats.machined, spin);
  part([lathe([[disc * 0.57, h * 0.02 + 26], [disc * 0.55, h * 0.4], [0, h * 0.42]], 40).rotateX(PI / 2), lathe([[0, h * 0.42], [disc * 0.55, h * 0.4], [disc * 0.57, h * 0.02 + 26]], 40).rotateX(PI / 2)], gl.mats.dark, spin);
  const cal = new THREE.Shape();
  cal.absarc(0, 0, disc * 1.1, -0.5, 0.5);
  cal.absarc(0, 0, disc * 0.62, 0.42, -0.42, true);
  const red = own(new THREE.MeshStandardMaterial({ color: caliper, roughness: 0.35, metalness: 0.3 }));
  part([extrude(cal, 78, h * 0.02 - 27, 6)], red, still);
  const group = new THREE.Group();
  group.add(spin, still);
  return { group, spin, still };
}

/* ------------------------------------------------ wings ------------------------------------------------ */
// Upside-down aeroplane wing: hollow side up. Turns about a point a third of the way back; nose at -x.
function aerofoil(chord, thick = 0.12, camber = 0.09) {
  const pts = [];
  const n = 22;
  const line = (t) => -camber * 4 * t * (1 - t) * (1.25 - 0.5 * t);
  const half = (t) => 5 * thick * (0.2969 * Math.sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t ** 3 - 0.1015 * t ** 4);
  for (let i = 0; i <= n; i++) { const t = (1 - Math.cos((i / n) * PI)) / 2; pts.push([(t - 0.33) * chord, (line(t) + half(t)) * chord]); }
  for (let i = n - 1; i > 0; i--) { const t = (1 - Math.cos((i / n) * PI)) / 2; pts.push([(t - 0.33) * chord, (line(t) - half(t)) * chord]); }
  return poly(pts.reverse());
}
const wingGeometry = (chord, span, thick, camber) => extrude(aerofoil(chord, thick, camber), span, -span / 2);

/* ------------------------------------------------ the cars ------------------------------------------------ */
const both = (list) => list.flatMap((g) => { // the same part on both sides
  const other = (g.index ? g.toNonIndexed() : g.clone()).scale(1, 1, -1);
  for (const a of ['position', 'normal', 'uv']) { // a mirrored triangle faces the wrong way, so swap two corners
    const { array, itemSize } = other.attributes[a];
    for (let i = 0; i < array.length; i += itemSize * 3) for (let k = 0; k < itemSize; k++) {
      const q = array[i + k]; array[i + k] = array[i + itemSize + k]; array[i + itemSize + k] = q;
    }
  }
  return [g, other];
});

const SHAPES = {
  hatch: {
    top: [[-2215, 400], [-2200, 560], [-2150, 665], [-2030, 745], [-1800, 820], [-1400, 900], [-1050, 965], [-900, 1030], [-300, 1350], [-60, 1425], [300, 1452], [900, 1435], [1500, 1385], [1760, 1345], [1830, 1270], [1980, 985], [2035, 860], [2055, 650], [2060, 480]],
    belt: [[-2215, 380], [-2190, 530], [-2100, 660], [-1800, 745], [-1340, 830], [-900, 880], [200, 925], [1300, 965], [1900, 950], [2030, 800], [2060, 460]],
    wide: [[-2215, 690], [-2170, 780], [-2000, 850], [-1600, 893], [-1340, 900], [-900, 882], [500, 886], [1340, 902], [1700, 880], [1950, 830], [2060, 730]],
    floor: [[-2215, 300], [-2160, 215], [-1900, 175], [1700, 185], [2000, 260], [2060, 330]],
    sill: [[-2215, 320], [-2100, 240], [-1000, 225], [1200, 235], [2060, 380]],
    bow: [[-2215, 330], [-1800, 210], [-1200, 60], [-900, 150], [-200, 60], [600, 0], [1500, -60], [1850, -110], [2060, -170]],
    cabin: [790, 590], cabinH: 520,
  },
  gt3: {
    top: [[-2230, 300], [-2215, 430], [-2150, 540], [-2000, 625], [-1700, 715], [-1300, 785], [-900, 840], [-760, 885], [-200, 1150], [30, 1215], [350, 1238], [700, 1210], [1200, 1070], [1650, 925], [1950, 875], [2150, 850], [2200, 760], [2215, 520]],
    belt: [[-2230, 285], [-2200, 400], [-2050, 560], [-1700, 715], [-1300, 775], [-900, 745], [-300, 790], [500, 835], [1000, 870], [1300, 885], [1700, 870], [2100, 820], [2190, 720], [2215, 480]],
    wide: [[-2230, 760], [-2180, 850], [-2000, 925], [-1650, 972], [-1300, 982], [-950, 955], [-700, 912], [500, 915], [850, 955], [1300, 992], [1700, 985], [2050, 930], [2215, 850]],
    floor: [[-2230, 120], [-2100, 88], [-1500, 80], [1500, 84], [1900, 190], [2215, 330]],
    sill: [[-2230, 170], [-1900, 130], [900, 135], [1700, 200], [2215, 380]],
    bow: [[-2230, 380], [-1800, 240], [-1200, 60], [-760, 190], [-100, 80], [500, 0], [1500, -40], [2215, -150]],
    cabin: [760, 540], cabinH: 420, shoulder: 0.9,
  },
  lmp: {
    top: [[-2480, 200], [-2460, 290], [-2350, 370], [-2050, 455], [-1550, 540], [-1100, 610], [-820, 690], [-350, 960], [-120, 1030], [150, 1050], [500, 1010], [1000, 880], [1500, 780], [2000, 660], [2200, 600], [2230, 480]],
    belt: [[-2480, 190], [-2440, 300], [-2250, 500], [-1950, 730], [-1550, 800], [-1150, 725], [-850, 560], [-300, 500], [500, 540], [950, 700], [1350, 805], [1600, 815], [1950, 755], [2200, 610], [2230, 440]],
    wide: [[-2480, 800], [-2420, 900], [-2250, 965], [-1900, 995], [-1550, 1000], [-1150, 990], [-800, 960], [600, 965], [1000, 995], [1900, 1000], [2230, 960]],
    floor: [[-2480, 110], [-2300, 70], [-1500, 58], [1400, 62], [1800, 150], [2230, 300]],
    sill: [[-2480, 130], [-1500, 105], [1000, 105], [1700, 170], [2230, 340]],
    bow: [[-2480, 420], [-2000, 230], [-1400, 60], [-820, 160], [-200, 90], [400, 0], [2230, -60]],
    cabin: [470, 330], cabinH: 520, shoulder: 0.88,
  },
  coupe: { // the dyno's road car
    top: [[-2230, 380], [-2215, 520], [-2150, 610], [-2000, 690], [-1700, 765], [-1250, 840], [-880, 905], [-740, 950], [-120, 1255], [130, 1318], [450, 1328], [800, 1290], [1350, 1110], [1650, 1010], [1950, 965], [2130, 935], [2190, 830], [2205, 560]],
    belt: [[-2230, 360], [-2190, 500], [-2050, 630], [-1700, 735], [-1300, 790], [-900, 815], [-300, 850], [500, 880], [1300, 925], [1800, 910], [2110, 870], [2185, 760], [2205, 520]],
    wide: [[-2230, 700], [-2180, 800], [-2000, 875], [-1650, 915], [-1300, 922], [-900, 895], [400, 895], [900, 915], [1300, 932], [1700, 915], [2050, 850], [2205, 760]],
    floor: [[-2230, 250], [-2100, 170], [-1500, 140], [1500, 145], [1950, 220], [2205, 330]],
    sill: [[-2230, 280], [-1900, 200], [900, 200], [1700, 240], [2205, 380]],
    bow: [[-2230, 360], [-1800, 220], [-1200, 60], [-740, 180], [-100, 70], [500, 0], [1500, -50], [2205, -170]],
    cabin: [760, 545], cabinH: 455,
  },
};
const WHEELS = {
  hatch: { r: [318, 318], w: [225, 225], rim: 232, spokes: 5, style: 'road', arch: 366 },
  gt3: { r: [340, 355], w: [300, 310], rim: 236, spokes: 10, style: 'race', colour: '#8d939b', arch: 392 },
  lmp: { r: [340, 355], w: [310, 340], rim: 236, spokes: 12, style: 'slick', colour: '#3b4048', arch: 382 },
  formula: { r: [360, 360], w: [305, 405], rim: 236, spokes: 9, style: 'slick', colour: '#30343b', stripe: '#ffd23f' },
  coupe: { r: [335, 340], w: [255, 285], rim: 244, spokes: 5, style: 'road', arch: 378, colour: '#a7adb5' },
};

// Paints the skin. X turns mm along the car into pixels, V turns the seven section points (0-6) into pixels.
function paintSkin(kind, color, s) {
  return painted(2048, 1024, (g, W, H) => {
    const X = (x) => ((x - s.x0) / (s.x1 - s.x0)) * W;
    const V = (v) => H - (v / KNOTS) * H;
    const shape = (pts, fill, stroke, lw = 3) => {
      g.beginPath();
      pts.forEach(([x, v], i) => (i ? g.lineTo(X(x), V(v)) : g.moveTo(X(x), V(v))));
      if (fill) { g.closePath(); g.fillStyle = fill; g.fill(); }
      if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.lineJoin = 'round'; g.stroke(); }
    };
    const GLASS = '#0a0e13';
    const GAP = 'rgba(6,8,11,0.85)';
    g.fillStyle = color;
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#131519'; // floor and sills
    g.fillRect(0, V(kind === 'hatch' ? 1.02 : 1.12), W, H);
    if (kind === 'hatch') {
      shape([[-2215, 1.0], [-2215, 2.2], [-2150, 2.2], [-2120, 1.0]], '#101317'); // lower grille
      shape([[-2215, 3.6], [-2170, 3.6], [-2170, 6], [-2215, 6]], '#101317');
      shape([[-905, 5.08], [-905, 6], [-330, 6], [-330, 5.08]], GLASS);
      shape([[1835, 5.1], [1835, 6], [1965, 6], [1965, 5.1]], GLASS);
      shape([[-760, 4.12], [-330, 4.9], [215, 4.93], [215, 4.12]], GLASS);
      shape([[285, 4.12], [285, 4.93], [1080, 4.92], [1080, 4.12]], GLASS);
      shape([[1130, 4.14], [1130, 4.9], [1500, 4.86], [1640, 4.3], [1600, 4.14]], GLASS);
      g.fillStyle = '#0c0f13'; g.fillRect(X(215), V(4.93), X(285) - X(215), V(4.12) - V(4.93));
      shape([[-790, 4.05], [-760, 1.3], [230, 1.2], [260, 3], [250, 4.95]], null, GAP);
      shape([[260, 1.25], [900, 1.25], [1010, 2.4], [1110, 3.3], [1105, 4.95]], null, GAP);
      shape([[-2160, 3.05], [-2165, 3.75], [-1760, 4.05], [-1700, 3.55], [-1900, 3.05]], '#e9eef3', '#20252b', 5); // headlight
      shape([[-2100, 3.2], [-2110, 3.55], [-1900, 3.75], [-1880, 3.3]], '#9fb0bf');
      shape([[2052, 3.0], [2040, 4.2], [1890, 4.2], [1870, 3.2], [1960, 2.95]], '#b3151a', '#3a0a0c', 5);
      shape([[-2060, 6], [-2060, 4.25], [-1000, 4.2]], null, GAP);
      for (const x of [140, 1010]) { g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(X(x - 8), V(3.18), X(200) - X(0), 17); g.fillStyle = '#ffdf6b'; g.fillRect(X(x), V(3.15), X(185) - X(0), 9); }
    } else if (kind === 'gt3' || kind === 'coupe') {
      const c = kind === 'coupe';
      const e = c ? 40 : 0;
      shape([[-2230, 1.1], [-2230, 2.9], [-2190, 2.9], [-2150, 1.1]], '#0d1013');
      shape([[-790 + e, 5.08], [-790 + e, 6], [-190 + e, 6], [-190 + e, 5.08]], GLASS);
      shape([[830, 5.12], [830, 6], [1500 + e, 6], [1500 + e, 5.2]], GLASS);
      shape([[-620 + e, 4.13], [-190 + e, 4.88], [420, 4.92], [420, 4.13]], GLASS);
      shape([[470, 4.13], [470, 4.9], [800, 4.86], [1090, 4.4], [1060, 4.13]], GLASS);
      shape([[-700, 4.0], [-690, 1.35], [430, 1.3], [500, 2.4], [470, 4.95]], null, GAP);
      g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(X(250), V(3.35), X(170) - X(0), 14);
      if (!c) { // racing stripes, vents and a number
        g.fillStyle = '#f2f5f8';
        g.fillRect(0, V(6), X(-800), V(5.62) - V(6));
        g.fillRect(X(-180), V(6), X(820) - X(-180), V(5.62) - V(6));
        g.fillRect(X(1520), V(6), W, V(5.62) - V(6));
        shape([[-2230, 1.35], [2215, 1.35], [2215, 1.62], [-2230, 1.62]], '#f2f5f8');
        for (let k = 0; k < 4; k++) shape([[-1500 + k * 70, 4.55], [-1470 + k * 70, 4.55], [-1450 + k * 70, 5.25], [-1480 + k * 70, 5.25]], '#0d1013');
        shape([[-900, 1.9], [-880, 3.4], [-790, 3.3], [-800, 1.9]], '#0d1013');
        shape([[560, 2.5], [590, 3.6], [760, 3.5], [720, 2.4]], '#0d1013');
        g.save();
        g.translate(X(-130), V(2.62)); g.scale(1, 1.05);
        g.fillStyle = '#f6f8fa'; g.beginPath(); g.ellipse(0, 0, 112, 112, 0, 0, PI * 2); g.fill();
        g.restore();
      }
      shape([[-2120, 3.05], [-2130, 3.7], [-1880, 4.1], [-1740, 3.85], [-1800, 3.15]], '#dfe7ee', '#12161b', 7);
      shape([[-2070, 3.25], [-2075, 3.6], [-1890, 3.8], [-1880, 3.35]], '#8fa3b5');
      shape([[2195, 2.9], [2180, 3.75], [1990, 3.7], [2010, 3.1]], '#c0161c', '#3a0a0c', 5);
      shape([[-2050, 6], [-2050, 4.3], [-880, 4.15]], null, GAP);
      if (c) shape([[1560, 6], [1590, 4.3], [2140, 4.2]], null, GAP);
    } else if (kind === 'lmp') {
      shape([[-2480, 1.1], [-2480, 2.4], [-2430, 2.4], [-2390, 1.1]], '#0d1013');
      shape([[-830, 5.0], [-830, 6], [-250, 6], [-250, 5.0]], GLASS);
      shape([[-560, 4.2], [-250, 5.0], [260, 5.0], [260, 4.25]], GLASS);
      shape([[-820, 1.35], [-800, 3.9], [380, 3.9], [420, 1.35]], null, GAP);
      g.fillStyle = '#f3f5f7';
      g.fillRect(0, V(6), X(-860), V(5.6) - V(6));
      shape([[300, 6], [2230, 6], [2230, 5.55], [300, 5.75]], '#f3f5f7');
      shape([[-2480, 1.3], [2230, 1.3], [2230, 1.6], [-2480, 1.6]], '#f3f5f7');
      for (const x of [-1660, 1240]) for (let k = 0; k < 6; k++) shape([[x + k * 46, 3.5], [x + 24 + k * 46, 3.5], [x + 24 + k * 46, 4.2], [x + k * 46, 4.2]], '#0d1013'); // louvres above the wheels
      shape([[560, 2.0], [600, 4.1], [860, 4.1], [780, 2.0]], '#0d1013'); // side intake
      shape([[-2330, 2.9], [-2330, 3.5], [-1950, 3.75], [-1930, 3.2]], '#dfe7ee', '#12161b', 7);
      shape([[-2230, 3.05], [-2230, 3.35], [-2010, 3.5], [-2000, 3.2]], '#ffe27a');
      shape([[2225, 2.6], [2215, 3.8], [2160, 3.8], [2170, 2.6]], '#c0161c');
      g.fillStyle = '#f6f8fa'; g.beginPath(); g.ellipse(X(-180), V(2.6), 105, 120, 0, 0, PI * 2); g.fill();
    }
    if (kind === 'gt3' || kind === 'lmp') { // number, mirrored on the far side like a print seen through glass, so use 8
      g.fillStyle = '#14181d';
      g.font = '900 175px "Arial Black", sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('8', X(kind === 'lmp' ? -180 : -130), V(2.6) + 8);
    }
  });
}

// Returns { group, body, wheels: [front, rear pairs], set({ lip, wingDeg, ride, spin }), dispose, size }
export function buildCar(kind, { color, wb, ride = [0, 0], wing: wingAt, electric = false }) {
  const owned = [];
  const own = (m) => { owned.push(m); return m; };
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const carbon = own(new THREE.MeshPhysicalMaterial({ color: '#16181b', roughness: 0.62, metalness: 0.1, clearcoat: 0.25, clearcoatRoughness: 0.4, envMapIntensity: 0.6, side: THREE.DoubleSide }));
  const paint = own(new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.06 }));
  const black = own(new THREE.MeshStandardMaterial({ color: '#08090b', roughness: 0.95, side: THREE.DoubleSide }));
  const W = WHEELS[kind];
  const axle = [-wb / 2, wb / 2];
  const lips = []; // what the front slider moves
  let wing = null;
  let wingSet = () => {};
  let track = [];

  if (kind !== 'formula') {
    const spec = SHAPES[kind];
    const s = skin(spec);
    const map = own(paintSkin(kind, color, s));
    const lacquer = own(new THREE.MeshPhysicalMaterial({ map, roughness: 0.38, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide }));
    const inner = kind === 'lmp' ? 640 : 560; // how far in the wheel arches go
    lacquer.onBeforeCompile = (sh) => { // cut the wheel arches out of the skin
      sh.uniforms.arch = { value: [0, 1].map((i) => new THREE.Vector4(axle[i], W.r[i], W.arch, inner)) };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCar;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCar = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCar;\nuniform vec4 arch[2];')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfor (int i = 0; i < 2; i++) if (abs(vCar.z) > arch[i].w && distance(vCar.xy, arch[i].xy) < arch[i].z) discard;');
    };
    part(s.geometry, lacquer, body);
    // arches: dark liner inside, and a rolled lip that follows the skin
    const liners = [];
    const rims = [];
    track = [0, 1].map((i) => sideAt(s, axle[i], W.r[i] + W.arch * 0.75).z - W.w[i] / 2 - 14);
    for (const i of [0, 1]) {
      const y = W.r[i];
      const lip = [];
      const low = Math.asin(Math.max(-0.9, (spec.sill[0][1] * 0 + s.point(axle[i], 1).y + 25 - y) / W.arch));
      const inside = [];
      for (let k = 0; k <= 40; k++) {
        const a = mix(low, PI - low, k / 40);
        const [px, py] = [axle[i] + Math.cos(a) * W.arch, y + Math.sin(a) * W.arch];
        const q = sideAt(s, px, py);
        lip.push(V3(px, py, q.z - 2));
        inside.push([px, py]);
      }
      rims.push(tube(lip, kind === 'hatch' ? 13 : 9, 60));
      const wall = [];
      for (let k = 0; k < 40; k++) {
        const [a, b] = [lip[k], lip[k + 1]];
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute([a.x, a.y, a.z, b.x, b.y, b.z, a.x, a.y, inner, b.x, b.y, b.z, b.x, b.y, inner, a.x, a.y, inner], 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2));
        g.computeVertexNormals();
        wall.push(g);
      }
      liners.push(...wall, extrude(poly(inside), 4, inner - 4));
    }
    part(both(liners), black, body);
    part(both(rims), kind === 'hatch' ? carbon : paint, body);
    // mirrors
    const mx = { hatch: -640, gt3: -560, lmp: -900, coupe: -540 }[kind];
    const base = kind === 'lmp' ? s.point(-1150, 3.2) : s.point(mx, 4.0);
    const m0 = V3(base.x, base.y + (kind === 'lmp' ? 95 : 75), base.z + (kind === 'lmp' ? -40 : 95));
    part(both([new THREE.SphereGeometry(1, 20, 14).scale(68, 52, 92).translate(m0.x, m0.y, m0.z)]), paint, body);
    part(both([member(V3(base.x + 20, base.y - 8, base.z - 10), V3(m0.x + 14, m0.y - 20, m0.z - 30), 11, 9)]), carbon, body);
    // splitter: a flat blade under the nose that slides forward and gets bigger lips with the slider
    const nose = [];
    for (let k = 0; k <= 24; k++) { const z = mix(-1, 1, k / 24); const w = spec.wide[2][1] + 20; nose.push([s.x0 + 380 * Math.abs(z) ** 2.4, z * w]); }
    const plate = poly([...nose, [s.x0 + 700, nose[24][1]], [s.x0 + 700, nose[0][1]]].map(([x, z]) => [x, -z]));
    const y0 = (kind === 'hatch' || kind === 'coupe' ? 190 : kind === 'gt3' ? 60 : 46);
    const lip = part([extrude(plate, 14, 0, 3).rotateX(-PI / 2).translate(0, y0, 0)], carbon, body);
    const planes = kind === 'coupe' ? [] : both([0, 1].map((k) => extrude(poly([[s.x0 + 190 + k * 60, 0], [s.x0 + 560, 40], [s.x0 + 560, 58], [s.x0 + 190 + k * 60, 16]]), 90, spec.wide[2][1] - 70).translate(0, y0 + 130 + k * 110, 0)));
    if (planes.length && kind !== 'hatch') part(planes, carbon, body);
    lips.push((t) => { lip.position.x = 10 - 110 * t; });
    // sill blade, diffuser, exhausts
    if (kind !== 'hatch' && kind !== 'coupe') {
      const w = Math.min(...spec.wide.slice(4, -3).map((p) => p[1]));
      part(both([box(wb - 860, 16, 90, 0, y0 + 6, w - 20)]), carbon, body);
      const fins = [];
      for (const z of [-600, -300, 0, 300, 600]) fins.push(extrude(poly([[s.x1 - 480, 95], [s.x1 + 60, 105], [s.x1 + 60, 330], [s.x1 - 60, 330]]), 10, z - 5));
      part(fins, carbon, body);
    }
    const pipes = { hatch: [[560, 250]], coupe: [[520, 285], [410, 285]], gt3: [[110, 420]], lmp: [] }[kind];
    if (pipes.length && !electric) part(both(pipes.map(([z, y]) => lathe([[44, 0], [44, 150], [38, 150], [38, 0]], 28).rotateZ(-PI / 2).translate(s.x1 - 110, y, z))), gl.mats.polished, body);
    // rear wing, at the place the maths uses
    if (wingAt && kind !== 'coupe') {
      const wx = -wb / 2 + wingAt.x * wb;
      const wy = wingAt.h * 1000 + (kind === 'hatch' ? 50 : 0);
      const span = { hatch: 1180, gt3: 1780, lmp: 1840 }[kind];
      const chord = (wingAt.area * 1e6) / span;
      wing = new THREE.Group();
      wing.position.set(kind === 'hatch' ? 1840 : wx, kind === 'hatch' ? 1362 : wy, 0);
      part([wingGeometry(chord, span, 0.12, 0.08)], kind === 'hatch' ? paint : carbon, wing);
      const plateH = 180;
      const ends = both([extrude(poly([[-chord * 0.45, -plateH * 0.75], [chord * 0.8, -plateH * 0.75], [chord * 0.8, plateH * 0.45], [-chord * 0.3, plateH * 0.45]]), 9, span / 2)]);
      body.add(wing);
      if (kind !== 'hatch') part(ends, paint, body).position.copy(wing.position);
      if (kind !== 'hatch') { // swan-neck stays that hold the wing from above, so the underside stays clean
        const foot = { gt3: [1900, 850], lmp: [1880, 660] }[kind];
        const neck = poly([[foot[0], foot[1] - 20], [foot[0] + 170, foot[1] - 20], [wx - chord * 0.22, wy + 62], [wx + chord * 0.2, wy + 34], [wx + chord * 0.2, wy + 4], [wx + chord * 0.3, wy + 8], [wx + chord * 0.26, wy + 72], [wx - chord * 0.3, wy + 104], [wx - chord * 0.42, wy + 60]]);
        part(both([extrude(neck, 12, 330)]), carbon, body);
      }
      wingSet = (deg) => { wing.rotation.z = deg * RAD; };
    }
    if (kind === 'lmp') part([extrude(poly([[350, 1000], [2120, 640], [2180, 1000], [1500, 1035], [900, 1045]]), 12, -6, 2)], paint, body);
  } else {
    /* ---- open-wheel car: separate parts, like the real thing ---- */
    track = [2000 / 2 - W.w[0] / 2, 2000 / 2 - W.w[1] / 2];
    const tubSpec = {
      top: [[-2680, 250], [-2660, 300], [-2500, 350], [-1800, 520], [-1000, 640], [-560, 690], [-300, 660], [60, 700], [180, 930], [260, 985], [420, 975], [900, 830], [1500, 610], [2000, 470], [2150, 400]],
      belt: [[-2680, 235], [-2500, 300], [-1800, 450], [-1000, 560], [-300, 600], [200, 590], [900, 520], [1500, 420], [2150, 340]],
      wide: [[-2680, 60], [-2640, 95], [-2400, 125], [-1800, 180], [-1000, 285], [-400, 345], [200, 345], [800, 260], [1500, 170], [2150, 90]],
      floor: [[-2680, 200], [-2400, 215], [-1500, 200], [-900, 90], [1500, 90], [2150, 230]],
      sill: [[-2680, 210], [-1500, 240], [-900, 150], [1500, 150], [2150, 270]],
      bow: [[-2680, 60], [-2300, 0], [2150, 0]], tight: 0.44,
    };
    const t = skin(tubSpec);
    const map = own(painted(2048, 512, (g, w, h) => {
      const X = (x) => ((x - t.x0) / (t.x1 - t.x0)) * w;
      const V = (v) => h - (v / KNOTS) * h;
      g.fillStyle = color; g.fillRect(0, 0, w, h);
      g.fillStyle = '#101317';
      g.fillRect(0, V(1.6), w, h);
      g.beginPath(); g.moveTo(X(400), V(1.6)); g.lineTo(X(2150), V(4.2)); g.lineTo(X(2150), V(0)); g.lineTo(X(400), V(0)); g.fill();
      g.beginPath(); g.ellipse(X(-215), V(6), X(-215) - X(-560), V(4.75) - V(6), 0, 0, PI * 2); g.fill(); // cockpit opening
      g.fillRect(X(150), V(6), X(228) - X(150), V(5.1) - V(6)); // air box mouth
      g.fillStyle = '#f4f7f9';
      g.fillRect(0, V(6), X(-2250), V(5.0) - V(6));
      g.beginPath(); g.moveTo(X(-2250), V(3.1)); g.lineTo(X(-600), V(3.2)); g.lineTo(X(-600), V(3.6)); g.lineTo(X(-2250), V(3.35)); g.fill();
      g.fillStyle = '#14181d'; g.font = '900 105px "Arial Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('8', X(900), V(4.2));
    }));
    part(t.geometry, own(new THREE.MeshPhysicalMaterial({ map, roughness: 0.36, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 })), body);
    for (const side of [1, -1]) { // side pods with radiator mouths, pinched in at the back
      const p = skin({
        top: [[-520, 560], [-500, 590], [-300, 610], [400, 570], [1100, 400], [1500, 260]],
        belt: [[-520, 520], [-300, 550], [400, 500], [1100, 330], [1500, 220]],
        wide: [[-520, 215], [-480, 235], [100, 250], [700, 190], [1500, 60]],
        floor: [[-520, 330], [-300, 200], [100, 110], [1500, 100]],
        sill: [[-520, 350], [-300, 260], [100, 170], [1500, 130]],
        bow: [[-520, 60], [0, 0], [1500, 0]], nx: 60, nv: 30, shift: (x) => side * mix(520, 200, ease((x - 200) / 1300)),
      });
      part(p.geometry, paint, body);
      part([new THREE.SphereGeometry(1, 24, 16).scale(20, 78, 165).translate(-522, 475, side * 520)], black, body);
    }
    const floorPlan = poly([[-900, 300], [-650, 760], [900, 780], [1330, 560], [2050, 480], [2050, -480], [1330, -560], [900, -780], [-650, -760], [-900, -300]]);
    part([extrude(floorPlan, 22, 0, 4).rotateX(-PI / 2).translate(0, 38, 0)], carbon, body);
    const fins = [];
    for (const z of [-420, -210, 0, 210, 420]) fins.push(extrude(poly([[1500, 80], [2180, 90], [2180, 300], [2060, 300]]), 8, z - 4));
    part(fins, carbon, body);
    // driver: helmet, visor, headrest, halo
    part([new THREE.SphereGeometry(128, 28, 20).scale(1.08, 1, 0.92).translate(-90, 730, 0)], own(new THREE.MeshPhysicalMaterial({ color: '#f4f6f8', roughness: 0.3, clearcoat: 1 })), body);
    part([new THREE.SphereGeometry(131, 28, 12, 0, PI * 2, 1.2, 0.62).scale(1.08, 1, 0.92).translate(-90, 730, 0)], gl.mats.dark, body);
    part([tube([V3(180, 760, 250), V3(-60, 838, 265), V3(-330, 850, 205), V3(-470, 838, 0), V3(-330, 850, -205), V3(-60, 838, -265), V3(180, 760, -250)], 25, 60), member(V3(-470, 836, 0), V3(-585, 670, 0), 20, 26)], carbon, body);
    part(both([new THREE.SphereGeometry(1, 16, 12).scale(48, 36, 78).translate(-430, 700, 460)]), paint, body);
    part(both([member(V3(-420, 690, 440), V3(-400, 610, 320), 8)]), carbon, body);
    // front wing: a fixed main plane and flaps that tip up with the slider
    const fx = -2560;
    part([wingGeometry(230, 1780, 0.09, 0.07).translate(fx, 118, 0)], carbon, body);
    const flaps = [0, 1].map((k) => {
      const f = new THREE.Group();
      f.position.set(fx + 170 + k * 130, 150 + k * 52, 0);
      part(both([extrude(aerofoil(175, 0.09, 0.08), 700 - k * 70, 185)]), k ? paint : carbon, f);
      body.add(f);
      return f;
    });
    lips.push((q) => flaps.forEach((f, k) => { f.rotation.z = (6 + k * 8 + q * 22) * RAD; }));
    part(both([extrude(poly([[fx - 110, 70], [fx + 420, 70], [fx + 420, 310], [fx + 200, 320], [fx - 60, 190]]), 10, 888)]), paint, body);
    part(both([member(V3(fx + 20, 260, 70), V3(fx + 10, 130, 90), 10, 10, 4)]), carbon, body);
    // rear wing, beam wing and the pillar
    const wx = -wb / 2 + wingAt.x * wb;
    const wy = wingAt.h * 1000;
    const chord = 330;
    wing = new THREE.Group();
    wing.position.set(wx - 60, wy, 0);
    part([wingGeometry(chord, 980, 0.11, 0.1)], carbon, wing);
    part([extrude(aerofoil(150, 0.1, 0.08), 980, -490).rotateZ(24 * RAD).translate(chord * 0.67 + 45, 62, 0)], paint, wing);
    body.add(wing);
    part(both([extrude(poly([[wx - 260, wy + 110], [wx + 260, wy + 150], [wx + 260, wy - 230], [wx + 130, 330], [wx - 60, 330], [wx - 120, wy - 240], [wx - 260, wy - 170]]), 10, 490)]), paint, body);
    part([wingGeometry(200, 980, 0.1, 0.08).rotateZ(12 * RAD).translate(wx + 20, 400, 0), extrude(poly([[1980, 330], [2120, 330], [wx - 40, wy + 6], [wx - 130, wy + 6]]), 16, -8)], carbon, body);
    wingSet = (deg) => { wing.rotation.z = (deg - 4) * RAD; };
    // suspension arms, push rods and steering, as thin blades
    const arms = [];
    for (const i of [0, 1]) {
      const x = axle[i];
      const hub = track[i] - W.w[i] * 0.42;
      const inn = i ? 150 : 165;
      const up = i ? 470 : 455;
      for (const d of i ? [-380, 60] : [-160, 330]) {
        arms.push(member(V3(x + d, up, inn), V3(x, 480, hub), 9, 8, 2.6), member(V3(x + d, i ? 235 : 290, inn), V3(x, 215, hub), 9, 8, 2.6));
      }
      arms.push(member(V3(x + 40, i ? 420 : 500, inn), V3(x + 10, 230, hub), 9));
      arms.push(member(V3(x - 90, 330, inn), V3(x - 90, 330, hub), 8));
      if (i) arms.push(member(V3(x, 350, 100), V3(x, 360, hub), 26));
    }
    part(both(arms), carbon, body);
  }

  const wheels = [];
  for (const i of [0, 1]) for (const side of [1, -1]) {
    const w = buildWheel({ r: W.r[i], w: W.w[i], rim: W.rim, spokes: W.spokes, style: W.style, colour: W.colour, stripe: W.stripe, caliper: kind === 'coupe' ? '#d8a21c' : undefined, owned });
    w.group.position.set(axle[i], W.r[i] - 3, side * track[i]);
    if (side < 0) w.group.rotation.y = PI;
    w.still.rotation.z = side > 0 ? (i ? PI : 0) : (i ? 0 : PI);
    w.side = side; w.axle = i;
    group.add(w.group);
    wheels.push(w);
  }
  return {
    group, body, wheels, axle, track, radius: W.r, wing,
    // lip 0-1, wingDeg, drop [front, rear] = how far the body has sunk (mm), spin = distance rolled (mm)
    set({ lip = 0.5, wingDeg = 10, drop = [0, 0], spin = 0 }) {
      for (const f of lips) f(lip);
      wingSet(wingDeg);
      const tilt = Math.atan2(drop[1] - drop[0], wb);
      body.rotation.z = -tilt;
      body.position.y = -(drop[0] + drop[1]) / 2;
      for (const w of wheels) w.spin.rotation.z = (w.side * spin) / W.r[w.axle];
    },
    dispose() { for (const m of owned) m.dispose(); },
  };
}
