// Shared 3D workshop: renderer, studio light, materials, shape helpers and the camera, for every lab that draws in 3D.
// Units are mm, up = +y. Each lab hands draw3D a model builder that returns
//   { group, update(st), view: { yaw, pitch }, fitPoints, labels }   (yaw 0 looks along -x, yaw 90 looks along -z)
// and gets the picture stamped onto its 2D canvas.
import * as THREE from './vendor/three.module.min.js';

export { THREE };
const PI = Math.PI;
const RAD = PI / 180;
export const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

/* ------------------------------------------------ renderer, light, materials ------------------------------------------------ */
export let gl = null; // { renderer, scene, camera, key, mats, lamps }

function noiseTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#808080';
  x.fillRect(0, 0, 256, 256);
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 9000; i++) {
    const v = Math.round(90 + rnd() * 90);
    x.fillStyle = `rgba(${v},${v},${v},0.55)`;
    x.beginPath();
    x.arc(rnd() * 256, rnd() * 256, 0.8 + rnd() * 2, 0, PI * 2);
    x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / 70, 1 / 70); // extruded shapes have their UVs in mm
  return t;
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.65)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

// A dark photo studio with big soft lights: this is what the polished metal reflects.
function studioEnvironment(renderer) {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.BoxGeometry(20, 12, 20), new THREE.MeshBasicMaterial({ color: '#4a5059', side: THREE.BackSide })));
  const lamp = (w, h, x, y, z, power, tint = '#ffffff') => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  lamp(9, 5, 2, 5.6, 2, 6);
  lamp(3, 7, 9, 1.5, 5, 5, '#fff1dc');
  lamp(2, 7, 7, 1, -7, 3.5, '#dbe8ff');
  lamp(3, 6, -9, 2, 4, 3, '#dbe8ff');
  lamp(9, 2, 0, -3, 9.5, 0.9);
  const p = new THREE.PMREMGenerator(renderer);
  const env = p.fromScene(s, 0.02).texture;
  p.dispose();
  return env;
}

export function setup() {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.environment = studioEnvironment(renderer);
  scene.environmentIntensity = 0.75;
  const key = new THREE.DirectionalLight('#fff4e4', 2.6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 1.2;
  scene.add(key, key.target);
  const lamps = [0, 1].map(() => {
    const l = new THREE.PointLight('#ffa040', 0, 420, 1.2);
    scene.add(l);
    return l;
  });
  const bumpMap = noiseTexture();
  const std = (color, metalness, roughness, extra) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
  const mats = {
    cast: std('#8b9097', 0.55, 0.6, { bumpMap, bumpScale: 1.4 }),
    machined: std('#c2c7cd', 0.9, 0.34),
    liner: std('#8e959d', 0.85, 0.38, { side: THREE.DoubleSide }),
    cut: std('#b3231c', 0.05, 0.42), // cut faces are painted, like a museum cutaway
    forged: std('#a9afb7', 0.8, 0.42, { bumpMap, bumpScale: 0.5 }),
    polished: std('#d6dade', 1, 0.2),
    rod: std('#b9bec5', 0.86, 0.36),
    piston: std('#d3d7dc', 0.88, 0.3),
    ring: std('#23262b', 0.7, 0.4),
    spring: std('#c9ced4', 0.95, 0.26),
    lobe: std('#cfd4da', 0.92, 0.24),
    intake: std('#3f86e8', 0.6, 0.3),
    exhaust: std('#e0732c', 0.6, 0.34),
    bronze: std('#b98638', 0.95, 0.3),
    chain: std('#a89e8a', 0.9, 0.36),
    dark: std('#24282e', 0.7, 0.5),
    ceramic: std('#f3f2ec', 0, 0.22),
  };
  const glow = glowTexture();
  gl = { canvas, renderer, scene, key, lamps, mats, bumpMap, glow, camera: new THREE.PerspectiveCamera(20, 1, 50, 9000) };
}

/* ------------------------------------------------ geometry helpers ------------------------------------------------ */
// Joins parts that never move against each other into one mesh, so a V12 is still only a few dozen draws.
export function merge(list) {
  const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const total = parts.reduce((n, g) => n + g.attributes.position.count, 0);
  const out = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
    const a = new Float32Array(total * size);
    let at = 0;
    for (const g of parts) { a.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(a, size));
  }
  return out;
}
export const extrude = (shape, depth, z = 0, bevel = 0, curveSegments = 24) => new THREE.ExtrudeGeometry(shape, {
  depth: depth - bevel * 2, curveSegments, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2,
}).translate(0, 0, z + bevel);
export const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
export const rodZ = (r, len, x = 0, y = 0, z = 0, seg = 32) => new THREE.CylinderGeometry(r, r, len, seg).rotateX(PI / 2).translate(x, y, z);
export const lathe = (pts, seg = 40, from = 0, sweep = PI * 2) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg, from, sweep);
export function poly(points) {
  const s = new THREE.Shape();
  points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  return s;
}
export const circleHole = (x, y, r) => { const p = new THREE.Path(); p.absarc(x, y, r, 0, PI * 2, true); return p; };
// Ring sector between two angles, clockwise from straight up.
export function sector(r0, r1, a0, a1) {
  const n = 40;
  const pts = [];
  for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; pts.push([r1 * Math.sin(a), r1 * Math.cos(a)]); }
  for (let i = n; i >= 0; i--) { const a = a0 + ((a1 - a0) * i) / n; pts.push([r0 * Math.sin(a), r0 * Math.cos(a)]); }
  return poly(pts);
}
export function toothed(r, teeth, depth, holes = 0, bore = 0) {
  const pts = [];
  for (let k = 0; k < teeth; k++) for (const [o, d] of [[-0.3, -depth], [-0.13, depth], [0.13, depth], [0.3, -depth]]) {
    const a = ((k + o) / teeth) * PI * 2;
    pts.push([(r + d) * Math.cos(a), (r + d) * Math.sin(a)]);
  }
  const s = poly(pts);
  if (bore) s.holes.push(circleHole(0, 0, bore));
  for (let k = 0; k < holes; k++) {
    const a = (k / holes) * PI * 2;
    s.holes.push(circleHole(Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56, r * 0.19));
  }
  return s;
}
export function springGeometry(r, wire, turns, tall = 26) { // one unit tall, so squashing it is just a scale
  class Helix extends THREE.Curve {
    getPoint(t) { const a = t * turns * PI * 2; return V3(Math.cos(a) * r, t * tall, Math.sin(a) * r); }
  }
  return new THREE.TubeGeometry(new Helix(), turns * (tall > 26 ? 26 : 14), wire, tall > 26 ? 10 : 6).scale(1, 1 / tall, 1);
}
export function hull(points) {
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

// Straight round bar (or tapered, or a flat blade when wide is given) between two points.
export function member(a, b, r, r2 = r, wide = 1, seg = 16) {
  const d = b.clone().sub(a);
  return new THREE.CylinderGeometry(r2, r, d.length(), seg).scale(wide, 1, 1)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.clone().normalize()))
    .translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}
export const tube = (points, r, seg = 40, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, closed), seg, r, 10, closed);
// One mesh from a list of still parts, casting and catching shadows.
export function part(geometries, material, parent) {
  const m = new THREE.Mesh(Array.isArray(geometries) ? merge(geometries) : geometries, material);
  m.castShadow = m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
// A picture painted on a 2D canvas, used as a surface.
export function painted(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/* ------------------------------------------------ drawing ------------------------------------------------ */
const models = new Map(); // subject (an engine, a car...) -> its models by name; only the subject on screen is kept
let current = null;
function modelFor(eng, key, build) {
  if (!models.has(eng)) {
    for (const set of models.values()) for (const m of Object.values(set)) {
      gl.scene.remove(m.group);
      m.dispose?.();
      m.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
    }
    models.clear();
    models.set(eng, {});
  }
  const set = models.get(eng);
  if (!set[key]) {
    set[key] = build();
    gl.scene.add(set[key].group);
  }
  if (current !== set[key]) {
    if (current) current.group.visible = false;
    current = set[key];
    for (const l of gl.lamps) l.intensity = 0;
    current.group.visible = true;
  }
  return current;
}

// Points the camera, and moves it just close enough for the whole engine to fill the box.
const F = V3(0, 0, 0);
const RIGHT = V3(0, 0, 0);
const UP = V3(0, 0, 0);
function frame(model, w, h, turn, full) {
  const { camera, key } = gl;
  const yaw = (model.view.yaw + turn.yaw) * RAD;
  const pitch = Math.max(-20, Math.min(86, model.view.pitch + turn.pitch)) * RAD;
  F.set(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), Math.cos(pitch) * Math.sin(yaw));
  RIGHT.set(Math.sin(yaw), 0, -Math.cos(yaw));
  UP.crossVectors(F, RIGHT);
  const tv = Math.tan((camera.fov * RAD) / 2);
  const th = (tv * w) / h;
  let cx = 0;
  let cy = 0;
  let dist = 0;
  for (let pass = 0; pass < 4; pass++) {
    dist = 0;
    for (const p of model.fitPoints) dist = Math.max(dist, p.dot(F) + Math.max(Math.abs(p.dot(RIGHT) - cx) / th, Math.abs(p.dot(UP) - cy) / tv));
    let [l, r, b, t] = [9, -9, 9, -9];
    for (const p of model.fitPoints) {
      const d = dist - p.dot(F);
      const x = (p.dot(RIGHT) - cx) / d;
      const y = (p.dot(UP) - cy) / d;
      l = Math.min(l, x); r = Math.max(r, x); b = Math.min(b, y); t = Math.max(t, y);
    }
    cx += ((l + r) / 2) * dist;
    cy += ((b + t) / 2) * dist;
  }
  dist *= 1.02;
  camera.aspect = w / h;
  camera.near = dist * 0.15;
  camera.far = dist * 6;
  if (full) camera.setViewOffset(w, h, full.x, full.y, full.w, full.h);
  else camera.clearViewOffset();
  camera.position.copy(F).multiplyScalar(dist).addScaledVector(RIGHT, cx).addScaledVector(UP, cy);
  camera.up.copy(UP);
  camera.lookAt(camera.position.x - F.x, camera.position.y - F.y, camera.position.z - F.z);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  // key light over the viewer's left shoulder, or wherever the model wants it
  const size = Math.max(...model.fitPoints.map((p) => p.length())) * 1.05;
  const far = 900 + size;
  if (model.sun) key.position.copy(model.sun).setLength(far * 1.55);
  else key.position.set(0, 0, 0).addScaledVector(F, far).addScaledVector(UP, far).addScaledVector(RIGHT, -far * 0.72);
  key.shadow.normalBias = size < 1500 ? 1.2 : size / 220;
  const cam = key.shadow.camera;
  if (cam.right !== size) {
    cam.left = cam.bottom = -size; cam.right = cam.top = size; cam.near = far * 0.2; cam.far = far * 1.6 + size * 1.5;
    cam.updateProjectionMatrix();
  }
}

// Slower devices get fewer pixels, then no shadows.
let quality = 2;
let slowFrames = 0;
let lastFrame = 0;
function watchSpeed(now) {
  const gap = now - lastFrame;
  lastFrame = now;
  if (gap > 400) return; // tab was hidden or the lab has just opened
  slowFrames = gap > 26 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
  if (slowFrames > 45 && quality > 0) {
    quality--;
    slowFrames = 0;
    if (quality === 0) { gl.key.castShadow = false; }
  }
}

const N = V3(0, 0, 0);
export const project = (at, box) => { // where a point of the model lands on the 2D canvas
  N.copy(at).project(gl.camera);
  return { x: box.x + (N.x * 0.5 + 0.5) * box.w, y: box.y + (0.5 - N.y * 0.5) * box.h };
};
// Draws a model into box on ctx. subject + name pick the model, build makes it the first time it is needed.
// fit: the part of box the model should fill (default all of it). Returns the model, or null if 3D is not available.
export function draw3D(ctx, { subject, name = 'main', build, box, fit = box, st, turn = { yaw: 0, pitch: 0 }, fixedQuality = false }) {
  if (!gl) setup();
  if (gl.renderer.getContext().isContextLost()) return null;
  if (!fixedQuality) watchSpeed(performance.now());
  const dpr = Math.min(quality === 2 ? 2 : 1, ctx.getTransform().a);
  const [w, h] = [Math.round(box.w * dpr), Math.round(box.h * dpr)];
  if (gl.canvas.width !== w || gl.canvas.height !== h) gl.renderer.setSize(w, h, false);
  const model = modelFor(subject, name, build);
  frame(model, fit.w * dpr, fit.h * dpr, turn, fit === box ? null : { x: (box.x - fit.x) * dpr, y: (box.y - fit.y) * dpr, w, h });
  model.update(st);
  gl.renderer.render(gl.scene, gl.camera);
  ctx.drawImage(gl.canvas, 0, 0, w, h, box.x, box.y, box.w, box.h);
  return model;
}
