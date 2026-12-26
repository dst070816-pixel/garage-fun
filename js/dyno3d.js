// The dyno cell in 3D: a road car strapped down with its driven wheels on two heavy steel rollers.
// Nose at -x, sizes in mm.
import { THREE, V3, gl, extrude, box, rodZ, lathe, poly, member, tube, part, painted, draw3D } from './kit3d.js?v=1';
import { buildCar } from './car3d.js?v=3';

const PI = Math.PI;
const WB = 2600;
const DRUM = 207; // roller radius
const EDGE = 1230; // the deck stops here, so you can see the rollers from the side
const DEEP = 560; // workshop floor below the deck
const APART = 225; // each roller this far in front of or behind the axle
const std = (o) => new THREE.MeshStandardMaterial(o);

function build(color) {
  const owned = [];
  const own = (m) => { owned.push(m); return m; };
  const group = new THREE.Group();
  const add = (g, m) => part(g, m, group);
  const car = buildCar('coupe', { color, wb: WB });
  group.add(car.group);
  const rx = WB / 2;

  const hubY = car.radius[1] - 3;
  const drumY = hubY - Math.sqrt((car.radius[1] + DRUM - 4) ** 2 - APART ** 2);

  // deck with a slot for the rollers
  const deckTex = own(painted(512, 512, (q, w, h) => { // chequer plate
    q.fillStyle = '#5a626c'; q.fillRect(0, 0, w, h);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      q.save(); q.translate((x + 0.5) * 32, (y + 0.5) * 32); q.rotate((x + y) % 2 ? PI / 4 : -PI / 4);
      q.fillStyle = '#7d8692'; q.fillRect(-11, -3, 22, 6); q.fillStyle = 'rgba(0,0,0,0.35)'; q.fillRect(-11, 3, 22, 2); q.restore();
    }
  }));
  deckTex.wrapS = deckTex.wrapT = THREE.RepeatWrapping;
  deckTex.repeat.set(1 / 900, 1 / 900);
  const deck = poly([[-20000, -EDGE], [20000, -EDGE], [20000, 9000], [-20000, 9000]]);
  const slot = new THREE.Path([[rx - 500, -1120], [rx - 500, 1120], [rx + 500, 1120], [rx + 500, -1120]].map(([x, y]) => new THREE.Vector2(x, y)));
  deck.holes.push(slot);
  add([extrude(deck, 30).rotateX(-PI / 2).translate(0, -30, 0)], own(std({ map: deckTex, roughness: 0.5, metalness: 0.55 }))).castShadow = false;
  const hazard = own(painted(256, 32, (q, w, h) => {
    q.fillStyle = '#ffc52e'; q.fillRect(0, 0, w, h); q.fillStyle = '#15181c';
    for (let x = -32; x < w; x += 64) { q.beginPath(); q.moveTo(x, h); q.lineTo(x + 32, h); q.lineTo(x + 64, 0); q.lineTo(x + 32, 0); q.fill(); }
  }));
  hazard.wrapS = THREE.RepeatWrapping;
  hazard.repeat.set(4, 1);
  const strip = own(std({ map: hazard, roughness: 0.6 }));
  add([box(1140, 6, 70, rx, 2, 1160), box(1140, 6, 70, rx, 2, -1160)], strip);
  const front = poly([[-20000, -DEEP], [rx - 470, -DEEP], [rx - 470, -46], [rx + 470, -46], [rx + 470, -DEEP], [20000, -DEEP], [20000, 0], [-20000, 0]]);
  add([extrude(front, 24, EDGE - 24)], own(std({ color: '#39424d', roughness: 0.5, metalness: 0.4 })));
  add([box(18000, 40, 8, 0, -26, EDGE + 2)], strip).castShadow = false;
  const frame = [];
  for (const s of [-1, 1]) frame.push(box(60, DEEP - 40, 40, rx + s * 480, -DEEP / 2 - 20, EDGE + 6));
  for (let x = -6000; x < 6000; x += 1000) if (Math.abs(x + 500 - rx) > 700) frame.push(box(46, DEEP - 50, 16, x + 500, -DEEP / 2 - 25, EDGE + 4));
  add(frame, gl.mats.forged);
  add(new THREE.PlaneGeometry(40000, 9000).rotateX(-PI / 2).translate(0, -DEEP, EDGE + 4500), own(std({ color: '#3c434c', roughness: 0.6, metalness: 0.1 }))).castShadow = false;
  // bearing blocks that carry the roller shafts
  const beam = [box(960, 90, 70, rx, drumY - 130, 1120)];
  for (const s of [-1, 1]) beam.push(extrude(poly([[-120, -90], [120, -90], [95, 40], [50, 95], [-50, 95], [-95, 40]]), 60, 1090, 6).translate(rx + s * APART, drumY, 0));
  add(beam, own(std({ color: '#2f5f9e', roughness: 0.4, metalness: 0.4 })));
  add([box(70, 6, 2250, rx - 535, 2, 0), box(70, 6, 2250, rx + 535, 2, 0)], gl.mats.machined);
  add([box(1000, 10, 2400, rx, -545, 0), box(10, 500, 2240, rx - 500, -270, 0), box(10, 500, 2240, rx + 500, -270, 0), box(1000, 500, 10, rx, -270, -1120)], gl.mats.dark);

  // the rollers: knurled steel, so the tyres grip
  const knurl = own(painted(1024, 64, (q, w, h) => {
    q.fillStyle = '#c3c8ce'; q.fillRect(0, 0, w, h);
    q.fillStyle = '#7b828b'; for (let x = 0; x < w; x += 32) q.fillRect(x, 0, 9, h);
    q.fillStyle = '#c4362c'; q.fillRect(0, 0, 26, h);
  }));
  const steel = own(std({ map: knurl, roughness: 0.34, metalness: 0.85 }));
  const drums = [-1, 1].map((s) => {
    const g = new THREE.Group();
    g.position.set(rx + s * APART, drumY, 0);
    group.add(g);
    part([rodZ(DRUM, 820, 0, 0, 640, 56), rodZ(DRUM, 820, 0, 0, -640, 56)], steel, g);
    part([rodZ(48, 2360, 0, 0, 0)], gl.mats.polished, g);
    return g;
  });

  // chocks at the front wheels, straps to hooks in the deck
  const yellow = own(std({ color: '#f0b323', roughness: 0.5 }));
  const chocks = [];
  const hooks = [];
  const straps = [];
  for (const s of [1, -1]) {
    const z = s * car.track[0];
    for (const d of [1, -1]) chocks.push(extrude(poly([[-rx + d * 215, 0], [-rx + d * 440, 0], [-rx + d * 400, 60], [-rx + d * 285, 150]].slice()[d > 0 ? 'slice' : 'reverse']()), 230, z - 115, 6));
    for (const [from, to] of [[V3(-2020, 235, s * 480), V3(-2950, 12, s * 900)], [V3(2060, 270, s * 380), V3(2950, 12, s * 900)]]) {
      const d = to.clone().sub(from);
      const len = d.length();
      straps.push(new THREE.BoxGeometry(len, 4, 46).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(1, 0, 0), d.normalize())).translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2));
      hooks.push(new THREE.TorusGeometry(42, 11, 10, 24).translate(to.x, 20, to.z), new THREE.CylinderGeometry(85, 85, 12, 28).translate(to.x, 5, to.z));
      const mid = from.clone().lerp(to, 0.62);
      hooks.push(box(120, 44, 70, mid.x, mid.y + 10, mid.z));
    }
  }
  add(chocks, yellow);
  add(straps, own(std({ color: '#e2571e', roughness: 0.75 })));
  add(hooks, gl.mats.polished);

  // cooling blower blowing into the nose
  const bx = -3500;
  const blue = own(std({ color: '#2f5f9e', roughness: 0.4, metalness: 0.4, side: THREE.DoubleSide }));
  add([lathe([[560, -200], [600, -190], [600, 190], [560, 200], [560, -200]], 56).rotateZ(-PI / 2).translate(bx, 760, 0)], blue);
  const rings = [];
  for (const r of [120, 230, 340, 450, 550]) rings.push(new THREE.TorusGeometry(r, 5, 6, 56).rotateY(PI / 2).translate(bx + 205, 760, 0));
  for (let k = 0; k < 8; k++) rings.push(member(V3(bx + 205, 760, 0), V3(bx + 205, 760 + 575 * Math.cos(k * PI / 4), 575 * Math.sin(k * PI / 4)), 5));
  for (const s of [1, -1]) rings.push(member(V3(bx, 700, s * 600), V3(bx - 260, 10, s * 640), 26), member(V3(bx, 700, s * 600), V3(bx + 260, 10, s * 640), 26), member(V3(bx - 260, 14, s * 640), V3(bx + 260, 14, s * 640), 26));
  add(rings, gl.mats.machined);
  const fan = new THREE.Group();
  fan.position.set(bx, 760, 0);
  group.add(fan);
  const blades = [];
  for (let k = 0; k < 6; k++) blades.push(new THREE.BoxGeometry(14, 440, 210).rotateY(0.6).translate(0, 320, 0).rotateX((k / 6) * PI * 2));
  part(blades, gl.mats.forged, fan);
  part([lathe([[0, 130], [80, 110], [120, -110], [0, -110]].reverse(), 32).rotateZ(-PI / 2)], gl.mats.dark, fan);

  // walls: sound-soaking foam panels and a door-height stripe
  const foam = own(painted(1024, 512, (q, w, h) => {
    q.fillStyle = '#232932'; q.fillRect(0, 0, w, h);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) {
      const [X, Y] = [x * 64, y * 64];
      const g = q.createLinearGradient(X, Y, X + ((x + y) % 2 ? 64 : 0), Y + ((x + y) % 2 ? 0 : 64));
      for (let k = 0; k < 4; k++) { g.addColorStop(k / 4, '#1b2028'); g.addColorStop(k / 4 + 0.13, '#46505d'); g.addColorStop(k / 4 + 0.24, '#1b2028'); }
      q.fillStyle = g; q.fillRect(X + 1, Y + 1, 62, 62);
    }
  }));
  foam.wrapS = foam.wrapT = THREE.RepeatWrapping;
  foam.repeat.set(4, 1);
  const wall = add(new THREE.PlaneGeometry(32000, 4000).translate(0, 2500, -3200), own(std({ map: foam, roughness: 0.95 })));
  const base = add([box(32000, 520, 60, 0, 240, -3180)], own(std({ color: '#5b6571', roughness: 0.5, metalness: 0.2 })));
  const stripe = add([box(32000, 40, 66, 0, 515, -3178)], yellow);
  const lamp = own(new THREE.MeshBasicMaterial({ color: '#f4f8ff', toneMapped: false }));
  add([-3200, 0, 3200].map((x) => box(1900, 50, 200, x, 3250, -2950)), lamp).castShadow = false;
  // fume pipe behind the tail
  const pipe = [];
  for (let k = 0; k < 26; k++) pipe.push(new THREE.TorusGeometry(150, 26, 8, 28).rotateY(PI / 2).translate(3500 + k * 46, 330, -430));
  add(pipe, gl.mats.ring);
  add([lathe([[150, 0], [300, -300], [308, -300], [160, 0]], 40).rotateZ(PI / 2).translate(3480, 330, -430).scale(1, 1, 1)], gl.mats.machined);

  // flames and smoke at the two pairs of tailpipes
  const sprite = (blending) => {
    const m = own(new THREE.SpriteMaterial({ map: gl.glow, transparent: true, depthWrite: false, blending, toneMapped: false }));
    const s = new THREE.Sprite(m);
    group.add(s);
    return s;
  };
  const outs = [V3(2245, 285, 465), V3(2245, 285, -465)];
  const flames = outs.flatMap((o) => [0, 1, 2, 3, 4].map((k) => ({ o, k, s: sprite(THREE.AdditiveBlending) })));
  const puffs = outs.flatMap((o) => [...Array(9)].map((_, k) => ({ o, k, s: sprite(THREE.NormalBlending) })));

  const fitPoints = [];
  for (const x of [-2850, 2420]) for (const y of [-430, 1400]) for (const z of [-950, 950]) fitPoints.push(V3(x, y, z));
  return {
    group, view: { yaw: 108, pitch: 10 }, fitPoints, labels: [],
    dispose() { car.dispose(); for (const m of owned) m.dispose(); },
    update({ throttle, wheelAngle, rollerAngle, fanPhase, flame, rich, time }) {
      wall.visible = base.visible = stripe.visible = gl.camera.position.z > -3000;
      const shake = throttle * 1.6;
      car.set({ lip: 0, drop: [-16 * throttle + Math.sin(time * 61) * shake, 30 * throttle + Math.sin(time * 53) * shake], spin: wheelAngle * car.radius[1] });
      for (const w of car.wheels) if (!w.axle) w.spin.rotation.z = 0;
      for (const d of drums) d.rotation.z = -rollerAngle;
      fan.rotation.x = fanPhase;
      const lit = flame > 0;
      for (const { o, k, s } of flames) {
        s.visible = lit;
        if (!lit) continue;
        const size = [210, 300, 380, 330, 230][k] * (0.8 + Math.random() * 0.4);
        s.position.set(o.x + 30 + k * 130, o.y + (Math.random() - 0.5) * 30, o.z);
        s.scale.set(size * 1.4, size, 1);
        s.material.color.set(['#9fc4ff', '#fff0b8', '#ffb347', '#ff7a1c', '#e0400a'][k]);
      }
      gl.lamps[0].intensity = lit ? 26000 : 0;
      gl.lamps[0].distance = 3500;
      gl.lamps[0].position.set(2650, 420, 300);
      const smoke = throttle > 0.1 && !lit;
      for (const { o, k, s } of puffs) {
        s.visible = smoke;
        if (!smoke) continue;
        const t = (time * 1.4 + k / 9) % 1;
        const size = 110 + t * 420;
        s.position.set(o.x + 40 + t * 900, o.y + t * t * 260, o.z + Math.sin(k * 5) * 60 * t);
        s.scale.set(size, size, 1);
        s.material.color.set(rich ? '#08080a' : '#c4c8d2');
        s.material.opacity = (rich ? 0.6 : 0.1) * throttle * Math.min(1, t * 8) * (1 - t);
      }
    },
  };
}

// st: { color, throttle, wheelAngle, rollerAngle, fanPhase, flame, rich, time }
export function draw(ctx, area, fit, st, turn, fixedQuality) {
  return draw3D(ctx, { subject: 'dyno', build: () => build(st.color), box: area, fit, st, turn, fixedQuality });
}
