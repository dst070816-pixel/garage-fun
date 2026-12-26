import { turnButtons } from '../turning.js?v=2';
import { audio } from '../audio.js?v=12';
import { jointRipple, jointSpeedRatio } from '../joint-physics.js?v=1';
import { mountDifferential } from './differential.js?v=1';
import { crispContext, labBackdrop, groundShadow, instrumentPanel, glowStroke } from '../render-kit.js?v=2';

const JOINT_TYPES = {
  ujoint: {
    name: 'Universal Joint (Cardan)',
    maxAngle: 42,
    isCV: false,
    desc: 'Two forks (yokes) hold a cross in the middle. When it bends, the far shaft speeds up and slows down twice every turn.',
  },
  rzeppa: {
    name: 'Rzeppa CV Joint (6-Ball)',
    maxAngle: 45,
    isCV: true,
    desc: 'Six balls sit in curved grooves. A cage keeps them exactly halfway round the bend (β/2), so both shafts always turn at the same speed.',
  },
  tripod: {
    name: 'Tripod Plunging CV Joint',
    maxAngle: 26,
    isCV: true,
    desc: 'Three rollers slide along three grooves, so the shaft can move in and out as well as bend. When it bends, the middle wobbles in a tiny circle, three times every turn.',
  },
  double_cardan: {
    name: 'Double Cardan (CV Driveshaft)',
    maxAngle: 38,
    isCV: true,
    desc: 'Two U-joints back to back, each doing half the bend. The first one makes the speed wobble, and the second one cancels it out.',
  },
  guibo: {
    name: 'Guibo Flex Disc (Rag Joint)',
    maxAngle: 12,
    isCV: true,
    desc: 'A rubber disc with six steel sleeves (bushes). One shaft bolts to three of them and the other shaft to the other three. The rubber bends and soaks up shocks.',
  },
  slip_yoke: {
    name: 'Splined Slip Yoke',
    maxAngle: 25,
    isCV: false,
    desc: 'Long teeth (splines) let the shaft slide in and out, so it can get longer or shorter as the axle moves. Try Axial Plunge. It has one U-joint, so its speed still wobbles when it bends.',
  },
};

// Lightweight 3D Math & Shaded Mesh Helpers
function rotX(p, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c];
}
function rotY(p, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
}
function rotZ(p, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]];
}
function addV(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
function subV(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function crossV(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function normV(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

// factor scales the base colour (diffuse light); spec blends toward white (shine).
function shadeHex(hex, factor, spec = 0) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (c) => {
    const lit = c * factor;
    return Math.min(255, Math.max(0, Math.round(lit + (255 - lit) * spec)));
  };
  return `rgb(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}

export function mountDrivetrainJoints(container) {
  container.innerHTML = `
    <div class="game-shell">
      <div>
        <div id="jnt-stage" data-view>
        <div class="canvas-frame" style="cursor: grab;">
          <canvas id="jnt-canvas" width="840" height="500" role="img" aria-label="A spinning shaft with a bend in the middle, and a graph of the speed going in and coming out."></canvas>
        </div>

        <div class="retro-panel drive-panel" style="align-items:center;">
          <div class="btn-row">
            <button type="button" id="jnt-mode" class="retro-btn retro-btn-sm">Drag: 3D Orbit</button>
            <button type="button" id="jnt-zoom-in" class="retro-btn retro-btn-sm">Zoom in</button>
            <button type="button" id="jnt-zoom-out" class="retro-btn retro-btn-sm">Zoom out</button>
            <button type="button" id="jnt-reset-cam" class="retro-btn retro-btn-sm retro-btn-primary">Reset view</button>
          </div>
          <p class="panel-note" style="margin:0;">Drag to turn, right-drag to move, scroll to zoom</p>
        </div>

        <div class="telemetry-strip">
          <div class="stat-box">
            <div class="stat-label">Input Speed</div>
            <div class="stat-value" id="jnt-inrpm">90 RPM</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Output Speed</div>
            <div class="stat-value" id="jnt-outrpm">90 RPM</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Speed Ripple</div>
            <div class="stat-value" id="jnt-ripple">0.0%</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Bend Angle</div>
            <div class="stat-value" id="jnt-ang">28°</div>
          </div>
        </div>
        </div>
        <div id="df-stage" data-view hidden></div>
      </div>

      <aside class="retro-panel">
        <h2 class="panel-title">3D Drivetrain Linkages</h2>

        <div class="control-group">
          <label class="control-label" for="jnt-type">Part to look at</label>
          <select id="jnt-type" class="retro-select">
            <optgroup label="Two wheels, one engine">
            <option value="diff">Differential</option>
            </optgroup>
            <optgroup label="Joints that bend">
            <option value="ujoint" selected>Universal Joint (Cardan)</option>
            <option value="rzeppa">Rzeppa CV Joint (6-Ball)</option>
            <option value="tripod">Tripod Plunging CV Joint</option>
            <option value="double_cardan">Double Cardan (CV Driveshaft)</option>
            <option value="guibo">Guibo Flex Disc (Rag Joint)</option>
            <option value="slip_yoke">Splined Slip Yoke</option>
            </optgroup>
          </select>
        </div>

        <div id="df-controls" data-view hidden></div>
        <div id="jnt-controls" data-view>

        <div class="control-group">
          <div class="control-label">
            <span>Shaft Bend Angle (β)</span>
            <span class="control-val" id="val-jang">28°</span>
          </div>
          <input id="sl-jang" type="range" min="-42" max="42" value="28" />
        </div>

        <div class="control-group">
          <div class="control-label">
            <span>Input Shaft RPM</span>
            <span class="control-val" id="val-jrpm">90 RPM</span>
          </div>
          <input id="sl-jrpm" type="range" min="0" max="260" value="90" />
        </div>

        <div class="control-group">
          <div class="control-label">
            <span>Axial Plunge / Telescope</span>
            <span class="control-val" id="val-jplunge">0 mm</span>
          </div>
          <input id="sl-jplunge" type="range" min="-32" max="32" value="0" />
        </div>

        <div class="info-note" id="jnt-desc"></div>
        </div>
      </aside>
    </div>
  `;

  const canvas = container.querySelector('#jnt-canvas');
  const frame = canvas.parentElement;
  const ctx = crispContext(canvas);

  const els = {
    type: container.querySelector('#jnt-type'),
    slAng: container.querySelector('#sl-jang'),
    slRpm: container.querySelector('#sl-jrpm'),
    slPlunge: container.querySelector('#sl-jplunge'),
    valAng: container.querySelector('#val-jang'),
    valRpm: container.querySelector('#val-jrpm'),
    valPlunge: container.querySelector('#val-jplunge'),
    btnMode: container.querySelector('#jnt-mode'),
    btnZoomIn: container.querySelector('#jnt-zoom-in'),
    btnZoomOut: container.querySelector('#jnt-zoom-out'),
    btnResetCam: container.querySelector('#jnt-reset-cam'),
    inRpm: container.querySelector('#jnt-inrpm'),
    outRpm: container.querySelector('#jnt-outrpm'),
    ripple: container.querySelector('#jnt-ripple'),
    ang: container.querySelector('#jnt-ang'),
    desc: container.querySelector('#jnt-desc'),
  };

  const state = {
    type: 'ujoint',
    bendDeg: 28,
    rpm: 90,
    plungeMm: 0,
    thetaIn: 0,
    yaw: 0.42,
    pitch: 0.34,
    panX: 0,
    panY: 0,
    zoom: 1.08,
    dragMode: 'orbit', // 'orbit' | 'pan'
    dragging: false,
    activeBtn: 0,
    lastX: 0,
    lastY: 0,
    history: [],
  };

  function syncJointLimits() {
    const cfg = JOINT_TYPES[state.type];
    els.desc.textContent = cfg.desc;
    els.slAng.min = -cfg.maxAngle;
    els.slAng.max = cfg.maxAngle;
    state.bendDeg = Math.max(-cfg.maxAngle, Math.min(cfg.maxAngle, state.bendDeg));
    els.slAng.value = state.bendDeg;
    els.valAng.textContent = `${state.bendDeg}°`;
  }
  syncJointLimits();

  let diff = null; // the differential has its own picture and controls, made the first time it is picked
  els.type.addEventListener('change', () => {
    const isDiff = els.type.value === 'diff';
    for (const [id, off] of [['df-stage', !isDiff], ['df-controls', !isDiff], ['jnt-stage', isDiff], ['jnt-controls', isDiff]]) container.querySelector(`#${id}`).hidden = off;
    if (isDiff) {
      diff ||= mountDifferential(container.querySelector('#df-stage'), container.querySelector('#df-controls'));
      audio.playShiftClunk();
      return;
    }
    state.type = els.type.value;
    state.history = [];
    syncJointLimits();
    audio.playShiftClunk();
  });

  els.slAng.addEventListener('input', () => {
    state.bendDeg = Number(els.slAng.value);
    els.valAng.textContent = `${state.bendDeg}°`;
  });
  els.slRpm.addEventListener('input', () => {
    state.rpm = Number(els.slRpm.value);
    els.valRpm.textContent = `${state.rpm} RPM`;
  });
  els.slPlunge.addEventListener('input', () => {
    state.plungeMm = Number(els.slPlunge.value);
    els.valPlunge.textContent = `${state.plungeMm} mm`;
  });

  els.btnMode.addEventListener('click', () => {
    state.dragMode = state.dragMode === 'orbit' ? 'pan' : 'orbit';
    els.btnMode.textContent = state.dragMode === 'orbit' ? 'Drag: 3D Orbit' : 'Drag: Pan View';
    audio.playClick();
  });
  els.btnZoomIn.addEventListener('click', () => { state.zoom = Math.min(2.3, state.zoom + 0.18); audio.playClick(); });
  els.btnZoomOut.addEventListener('click', () => { state.zoom = Math.max(0.55, state.zoom - 0.18); audio.playClick(); });
  els.btnResetCam.addEventListener('click', () => {
    state.yaw = 0.42; state.pitch = 0.34; state.panX = 0; state.panY = 0; state.zoom = 1.08;
    audio.playClick();
  });

  const orbit = (yaw, pitch) => {
    state.yaw += yaw;
    state.pitch = Math.max(-1.45, Math.min(1.45, state.pitch + pitch));
  };
  canvas.style.touchAction = 'pan-y'; // sideways drags turn it, up and down still scrolls the page
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    state.dragging = true;
    canvas.setPointerCapture(e.pointerId);
    state.activeBtn = e.button;
    state.lastX = e.clientX;
    state.lastY = e.clientY;
    frame.style.cursor = 'grabbing';
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!state.dragging) return;
    const dx = e.clientX - state.lastX;
    const dy = e.clientY - state.lastY;
    state.lastX = e.clientX;
    state.lastY = e.clientY;
    const isPan = state.activeBtn === 2 || e.shiftKey || state.dragMode === 'pan';
    if (isPan) {
      state.panX += dx;
      state.panY += dy;
    } else {
      orbit(dx * 0.01, dy * 0.01);
    }
  });
  const letGo = () => {
    state.dragging = false;
    frame.style.cursor = 'grab';
  };
  canvas.addEventListener('pointerup', letGo);
  canvas.addEventListener('pointercancel', letGo); // the browser took the finger over to scroll
  // the same turn or move, without dragging
  container.querySelector('.drive-panel').prepend(turnButtons((x, y) => {
    if (state.dragMode === 'pan') { state.panX += x * 40; state.panY += y * 40; } else orbit(x * 0.25, y * 0.2);
    audio.playClick();
  }));
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    state.zoom = Math.max(0.55, Math.min(2.3, state.zoom - e.deltaY * 0.0012));
  }, { passive: false });

  // 3D Scene Face Collector
  function createScene() {
    const faces = [];
    const lightDir = normV([0.45, -0.75, -0.65]);

    const worldTransform = (p) => {
      let q = rotY(p, state.yaw);
      q = rotX(q, state.pitch);
      return q;
    };

    // half-vector between light and the viewer (looking down +z) for specular shine
    const halfDir = normV([lightDir[0], lightDir[1], lightDir[2] - 1]);

    // Big faces are split into smaller tiles so the depth sort (painter's
    // algorithm) layers overlapping parts correctly.
    const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const TILE = 22;

    function pushQuad(p0, p1, p2, p3, color, stroke = 'rgba(8,10,14,0.35)') {
      const nu = Math.min(6, Math.ceil(Math.max(dist3(p0, p1), dist3(p3, p2)) / TILE));
      const nv = Math.min(6, Math.ceil(Math.max(dist3(p0, p3), dist3(p1, p2)) / TILE));
      if (nu > 1 || nv > 1) {
        const P = (u, v) => lerp3(lerp3(p0, p1, u), lerp3(p3, p2, u), v);
        for (let i = 0; i < nu; i++) {
          for (let j = 0; j < nv; j++) {
            pushTile(P(i / nu, j / nv), P((i + 1) / nu, j / nv), P((i + 1) / nu, (j + 1) / nv), P(i / nu, (j + 1) / nv), color, 'same');
          }
        }
        return;
      }
      pushTile(p0, p1, p2, p3, color, stroke);
    }

    function pushTile(p0, p1, p2, p3, color, stroke) {
      const w0 = worldTransform(p0);
      const w1 = worldTransform(p1);
      const w2 = worldTransform(p2);
      const w3 = worldTransform(p3);
      const n = normV(crossV(subV(w1, w0), subV(w2, w0)));
      const diff = Math.max(0.3, 0.45 + Math.abs(n[0] * lightDir[0] + n[1] * lightDir[1] + n[2] * lightDir[2]) * 0.72);
      const nh = Math.abs(n[0] * halfDir[0] + n[1] * halfDir[1] + n[2] * halfDir[2]);
      const spec = Math.pow(nh, 24) * 0.75;
      const avgZ = (w0[2] + w1[2] + w2[2] + w3[2]) * 0.25;
      faces.push({ pts: [w0, w1, w2, w3], z: avgZ, fill: shadeHex(color, diff, spec), stroke });
    }

    function addBox(x0, x1, y0, y1, z0, z1, color, xform) {
      const pts = [
        [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
        [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
      ].map(xform);
      pushQuad(pts[0], pts[1], pts[2], pts[3], color);
      pushQuad(pts[5], pts[4], pts[7], pts[6], color);
      pushQuad(pts[4], pts[0], pts[3], pts[7], color);
      pushQuad(pts[1], pts[5], pts[6], pts[2], color);
      pushQuad(pts[3], pts[2], pts[6], pts[7], color);
      pushQuad(pts[4], pts[5], pts[1], pts[0], color);
    }

    function addCylinderX(x0, x1, r, segs, color, xform, arcSpan = Math.PI * 2, arcStart = 0, capped = true) {
      for (let i = 0; i < segs; i++) {
        const a0 = arcStart + (i / segs) * arcSpan;
        const a1 = arcStart + ((i + 1) / segs) * arcSpan;
        const y0 = Math.cos(a0) * r, z0 = Math.sin(a0) * r;
        const y1 = Math.cos(a1) * r, z1 = Math.sin(a1) * r;
        pushQuad(xform([x0, y0, z0]), xform([x1, y0, z0]), xform([x1, y1, z1]), xform([x0, y1, z1]), color);
        if (capped && arcSpan >= Math.PI * 1.99) {
          pushQuad(xform([x0, 0, 0]), xform([x0, y1, z1]), xform([x0, y0, z0]), xform([x0, 0, 0]), color, null);
          pushQuad(xform([x1, 0, 0]), xform([x1, y0, z0]), xform([x1, y1, z1]), xform([x1, 0, 0]), color, null);
        }
      }
    }

    function addRingTubeX(x0, x1, rIn, rOut, segs, color, xform, arcSpan = Math.PI * 2, arcStart = 0) {
      for (let i = 0; i < segs; i++) {
        const a0 = arcStart + (i / segs) * arcSpan;
        const a1 = arcStart + ((i + 1) / segs) * arcSpan;
        const c0 = Math.cos(a0), s0 = Math.sin(a0);
        const c1 = Math.cos(a1), s1 = Math.sin(a1);
        // Outer wall
        pushQuad(xform([x0, c0 * rOut, s0 * rOut]), xform([x1, c0 * rOut, s0 * rOut]), xform([x1, c1 * rOut, s1 * rOut]), xform([x0, c1 * rOut, s1 * rOut]), color);
        // Inner wall
        pushQuad(xform([x0, c1 * rIn, s1 * rIn]), xform([x1, c1 * rIn, s1 * rIn]), xform([x1, c0 * rIn, s0 * rIn]), xform([x0, c0 * rIn, s0 * rIn]), '#252b36');
        // Front & Back flat annular rims
        pushQuad(xform([x0, c0 * rIn, s0 * rIn]), xform([x0, c0 * rOut, s0 * rOut]), xform([x0, c1 * rOut, s1 * rOut]), xform([x0, c1 * rIn, s1 * rIn]), color);
        pushQuad(xform([x1, c1 * rIn, s1 * rIn]), xform([x1, c1 * rOut, s1 * rOut]), xform([x1, c0 * rOut, s0 * rOut]), xform([x1, c0 * rIn, s0 * rIn]), color);
      }
    }

    function addSphere(cx, cy, cz, r, color, xform) {
      const rings = 6, segs = 10;
      for (let i = 0; i < rings; i++) {
        const t0 = -Math.PI / 2 + (i / rings) * Math.PI;
        const t1 = -Math.PI / 2 + ((i + 1) / rings) * Math.PI;
        for (let j = 0; j < segs; j++) {
          const p0a = (j / segs) * Math.PI * 2;
          const p1a = ((j + 1) / segs) * Math.PI * 2;
          const pt = (t, p) => xform([
            cx + r * Math.cos(t) * Math.cos(p),
            cy + r * Math.sin(t),
            cz + r * Math.cos(t) * Math.sin(p),
          ]);
          pushQuad(pt(t0, p0a), pt(t0, p1a), pt(t1, p1a), pt(t1, p0a), color, null);
        }
      }
    }

    // Surface of revolution around X from a [x, r] profile (housings, races, cages).
    function addRevolution(profile, segs, color, xform, arcSpan = Math.PI * 2, arcStart = 0) {
      for (let i = 0; i < segs; i++) {
        const a0 = arcStart + (i / segs) * arcSpan;
        const a1 = arcStart + ((i + 1) / segs) * arcSpan;
        const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        for (let k = 0; k < profile.length - 1; k++) {
          const [xa, ra] = profile[k];
          const [xb, rb] = profile[k + 1];
          pushQuad(
            xform([xa, c0 * ra, s0 * ra]), xform([xb, c0 * rb, s0 * rb]),
            xform([xb, c1 * rb, s1 * rb]), xform([xa, c1 * ra, s1 * ra]), color,
          );
        }
      }
    }

    return { faces, addBox, addCylinderX, addRingTubeX, addSphere, addRevolution, pushRaw: pushQuad };
  }

  let lastTime = performance.now();
  let rafId = 0;

  function step(now) {
    const dt = Math.min(0.032, (now - lastTime) / 1000);
    lastTime = now;
    if (els.type.value === 'diff') {
      diff.step(dt);
      rafId = requestAnimationFrame(step);
      return;
    }

    const omegaIn = (state.rpm * 2 * Math.PI) / 60;
    state.thetaIn += omegaIn * dt;

    const beta = (state.bendDeg * Math.PI) / 180;
    const cfg = JOINT_TYPES[state.type];

    const speedRatio = cfg.isCV ? 1 : jointSpeedRatio(beta, state.thetaIn);

    const outRpm = state.rpm * speedRatio;
    const ripplePct = cfg.isCV ? 0 : jointRipple(beta);

    state.history.push({ inR: state.rpm, outR: outRpm });
    if (state.history.length > 180) state.history.shift();

    els.inRpm.textContent = `${Math.round(state.rpm)} RPM`;
    els.outRpm.textContent = `${Math.round(outRpm)} RPM`;
    els.ripple.textContent = `${ripplePct.toFixed(1)}%`;
    els.ripple.classList.toggle('is-warning', ripplePct > 12);
    els.ang.textContent = `${state.bendDeg}°`;

    render(beta);
    rafId = requestAnimationFrame(step);
  }

  function render(beta) {
    const W = canvas.logicalWidth;
    const H = canvas.logicalHeight;
    labBackdrop(ctx, W, H, 440, { wall: '#1b222d', floor: '#1d232c' });
    groundShadow(ctx, W * 0.52 + state.panX, 462, 260 * state.zoom, 14, 0.5);

    const scene = createScene();
    const { addBox, addCylinderX, addSphere, addRevolution } = scene;
    const type = state.type;
    const cfgJ = JOINT_TYPES[type];
    const theta = state.thetaIn;
    const plungePx = type === 'tripod' || type === 'slip_yoke' ? state.plungeMm * 0.9 : 0;

    // Cardan relation (used by every U-joint): output angle for input angle th at bend b
    const cardan = (th, b) => Math.atan2(Math.sin(th), Math.cos(th) * Math.cos(b));
    const thetaOut = cfgJ.isCV ? theta : cardan(theta, beta);

    // Section-view cut: housings are drawn as the half facing away from the camera,
    // so you always look into them, while the parts inside keep spinning.
    const vd = rotY(rotX([0, 0, 1], -state.pitch), -state.yaw);
    const aView = Math.atan2(vd[2], vd[1]);
    const cutStart = aView - Math.PI * 0.5;
    const CUT = Math.PI;
    const TAU = Math.PI * 2;
    const inKept = (a) => (((a - cutStart) % TAU) + TAU) % TAU <= CUT;

    const T = (p, o) => addV(p, o);
    const inXform = (p) => rotX(p, theta);
    const outFrame = (spin, origin = [0, 0, 0], bend = beta) => (p) => T(rotZ(rotX(p, spin), bend), origin);

    // U-joint between two yokes at a pivot. Input yoke ears lie on local ±Y,
    // output yoke ears on local ±Z; the cross is one rigid body because the
    // cardan relation keeps those two arms exactly perpendicular.
    const buildUJoint = (inSpin, outSpin, bendA, pivot, inColor = '#cfd8e3', outColor = '#ff7b00') => {
      const xfIn = (p) => pivot(rotX(p, inSpin));
      const xfOut = (p) => pivot(rotZ(rotX(p, outSpin), bendA));
      addBox(-56, -42, -34, 34, -10, 10, inColor, xfIn);
      addBox(-42, 6, 24, 34, -10, 10, inColor, xfIn);
      addBox(-42, 6, -34, -24, -10, 10, inColor, xfIn);
      addBox(42, 56, -10, 10, -34, 34, outColor, xfOut);
      addBox(-6, 42, -10, 10, 24, 34, outColor, xfOut);
      addBox(-6, 42, -10, 10, -34, -24, outColor, xfOut);
      addBox(-9, 9, -28, 28, -9, 9, '#ffd23f', xfIn);
      addBox(-9, 9, -9, 9, -28, 28, '#ffd23f', xfOut);
      addCylinderX(-8, 8, 9, 10, '#ff4d4d', (p) => xfIn([p[1], p[0] + 29, p[2]]));
      addCylinderX(-8, 8, 9, 10, '#ff4d4d', (p) => xfIn([p[1], p[0] - 29, p[2]]));
      addCylinderX(-8, 8, 9, 10, '#ff4d4d', (p) => xfOut([p[1], p[2], p[0] + 29]));
      addCylinderX(-8, 8, 9, 10, '#ff4d4d', (p) => xfOut([p[1], p[2], p[0] - 29]));
    };

    if (type === 'ujoint') {
      addCylinderX(-230, -56, 15, 16, '#8892a4', inXform);
      buildUJoint(theta, thetaOut, beta, (p) => p);
      addCylinderX(56, 230, 15, 16, '#70a1ff', outFrame(thetaOut));
    } else if (type === 'double_cardan') {
      // Two U-joints, each bent β/2. The centre (H) yoke speeds up and slows down,
      // but its two yokes are in phase, so joint 2 exactly undoes joint 1.
      const half = beta / 2;
      const L = 120;
      const P1 = [-60, 0, 0];
      const P2 = T(rotZ([L, 0, 0], half), P1);
      const thetaMid = cardan(theta, half);
      addCylinderX(-260, -116, 15, 16, '#8892a4', inXform);
      buildUJoint(theta, thetaMid, half, (p) => T(p, P1));
      // H-yoke body + centring ball between the joints
      const midXf = (p) => T(rotZ(rotX(p, thetaMid), half), P1);
      addCylinderX(50, L - 50, 19, 14, '#ff7b00', midXf);
      addSphere(L / 2, 0, 0, 13, '#2ec4b6', midXf);
      // joint 2: H-yoke acts as the input; its ears are 90° on from joint 1's
      buildUJoint(thetaMid + Math.PI / 2, theta + Math.PI / 2, half, (p) => T(rotZ(p, half), P2), '#ff7b00', '#70a1ff');
      addCylinderX(56, 200, 15, 16, '#70a1ff', outFrame(theta, P2));
    } else if (type === 'rzeppa') {
      // Outer race (bell) on the input shaft, inner race on the output shaft.
      // Six balls sit in matching curved grooves in both races; the cage holds
      // them in the plane that bisects the shaft angle (β/2) — that is what
      // makes the joint constant-velocity.
      addCylinderX(-230, -60, 15, 16, '#8892a4', inXform);
      addRevolution([[-74, 0], [-74, 30], [-58, 30], [-50, 44], [-36, 54], [-14, 58], [8, 58], [22, 54], [26, 50]], 18, '#6b7689', (p) => p, CUT, cutStart);
      addRevolution([[-60, 0], [-48, 30], [-32, 40], [-12, 45], [8, 45], [22, 42], [26, 50]], 18, '#2a303b', (p) => p, CUT, cutStart);
      // outer-race ball grooves (spin with the input)
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        if (!inKept(theta + a)) continue;
        addBox(-26, 20, 43, 47, -6, 6, '#141820', (p) => inXform(rotX(p, a)));
      }
      // inner race (spherical) + grooves (spin with the output)
      const outXf = outFrame(thetaOut);
      addRevolution([[-20, 10], [-18, 22], [-8, 28], [8, 28], [18, 22], [20, 10]], 18, '#c96a12', outXf);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        addBox(-16, 16, 25, 29, -5, 5, '#5a2a05', (p) => outXf(rotX(p, a)));
      }
      addCylinderX(18, 230, 15, 16, '#70a1ff', outXf);
      // cage + balls in the bisecting plane
      const cageXf = outFrame(theta, [0, 0, 0], beta / 2);
      for (let i = 0; i < 6; i++) {
        const a0 = (i / 6) * Math.PI * 2 + 0.32;
        const a1 = ((i + 1) / 6) * Math.PI * 2 - 0.32;
        addRevolution([[-10, 33], [10, 33], [10, 41], [-10, 41], [-10, 33]], 3, '#e3b52f', cageXf, a1 - a0, a0);
        addSphere(0, Math.cos(a1 + 0.32) * 37, Math.sin(a1 + 0.32) * 37, 8.5, '#eef2f6', cageXf);
      }
    } else if (type === 'tripod') {
      // Tulip housing on the input with three axial channels. A three-arm spider
      // on the output shaft carries a roller on each arm. Rollers slide along the
      // channels (plunge) and along their arms as the joint bends, so the spider
      // centre orbits slightly, three times per turn.
      addCylinderX(-230, -70, 15, 16, '#8892a4', inXform);
      addRevolution([[-84, 0], [-84, 32], [-66, 32], [-60, 52], [56, 52], [56, 46], [-56, 46], [-60, 0]], 18, '#6b7689', (p) => p, CUT, cutStart);
      const R = 32;
      const chW = 12;
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        if (!inKept(theta + a)) continue;
        // channel walls either side of each roller track
        addBox(-56, 54, R - 10, 47, chW, chW + 6, '#4b5566', (p) => inXform(rotX(p, a)));
        addBox(-56, 54, R - 10, 47, -chW - 6, -chW, '#4b5566', (p) => inXform(rotX(p, a)));
      }
      const e = (R * (1 / Math.cos(beta) - 1)) / 2;
      const C = [plungePx, e * Math.cos(3 * theta), e * Math.sin(3 * theta)];
      const outXf = outFrame(theta, C);
      addCylinderX(-12, 12, 17, 14, '#ffd23f', outXf);
      addCylinderX(12, 230, 15, 16, '#70a1ff', outXf);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const armXf = (p) => outXf(rotX(p, a));
        addBox(-6, 6, 10, R + 2, -6, 6, '#ffd23f', armXf);
        // roller centre: on its arm, pulled exactly into its channel's mid-plane
        const d = rotZ(rotX([0, Math.cos(a), Math.sin(a)], theta), beta);
        const w = [0, -Math.sin(theta + a), Math.cos(theta + a)];
        let q = addV(C, [d[0] * R, d[1] * R, d[2] * R]);
        const qw = q[0] * w[0] + q[1] * w[1] + q[2] * w[2];
        q = subV(q, [w[0] * qw, w[1] * qw, w[2] * qw]);
        const v = normV(crossV(d, w));
        // roller barrel: axis along the arm (d), so it rolls along the channel
        const rollXf = (p) => [
          q[0] + d[0] * p[0] + w[0] * p[1] + v[0] * p[2],
          q[1] + d[1] * p[0] + w[1] * p[1] + v[1] * p[2],
          q[2] + d[2] * p[0] + w[2] * p[1] + v[2] * p[2],
        ];
        addCylinderX(-8, 8, 11.5, 12, '#2ec4b6', rollXf);
      }
    } else if (type === 'guibo') {
      // Rubber disc with six steel bushes. Input flange bolts to bushes 0,2,4,
      // output flange to 1,3,5. When the shafts are misaligned each bush moves
      // with its own flange, so the rubber between them stretches and twists.
      addCylinderX(-230, -40, 15, 16, '#8892a4', inXform);
      const outXf = outFrame(theta);
      addCylinderX(40, 230, 15, 16, '#70a1ff', outXf);
      const Rb = 40;
      const bushFrame = (i) => (i % 2 === 0 ? (p) => inXform(p) : (p) => outXf(p));
      const bushAngle = (i) => (i / 6) * Math.PI * 2;
      // flange hubs + arms
      addCylinderX(-40, -22, 18, 14, '#cfd8e3', inXform);
      addCylinderX(22, 40, 18, 14, '#ff7b00', outXf);
      for (let i = 0; i < 6; i++) {
        const a = bushAngle(i);
        if (i % 2 === 0) addBox(-34, -22, 10, Rb, -8, 8, '#cfd8e3', (p) => inXform(rotX(p, a)));
        else addBox(22, 34, 10, Rb, -8, 8, '#ff7b00', (p) => outXf(rotX(p, a)));
      }
      // rubber segments between neighbouring bushes (each end follows its bush)
      const P = (i, x, r) => {
        const a = bushAngle(i);
        return bushFrame(i)([x, Math.cos(a) * r, Math.sin(a) * r]);
      };
      const rubber = '#2b2f36';
      for (let i = 0; i < 6; i++) {
        const j = (i + 1) % 6;
        const xs = [-14, 14];
        const rs = [Rb - 14, Rb + 14];
        scene.pushRaw(P(i, xs[0], rs[1]), P(j, xs[0], rs[1]), P(j, xs[1], rs[1]), P(i, xs[1], rs[1]), rubber);
        scene.pushRaw(P(i, xs[0], rs[0]), P(i, xs[1], rs[0]), P(j, xs[1], rs[0]), P(j, xs[0], rs[0]), rubber);
        scene.pushRaw(P(i, xs[0], rs[0]), P(j, xs[0], rs[0]), P(j, xs[0], rs[1]), P(i, xs[0], rs[1]), rubber);
        scene.pushRaw(P(i, xs[1], rs[0]), P(i, xs[1], rs[1]), P(j, xs[1], rs[1]), P(j, xs[1], rs[0]), rubber);
      }
      // steel bushes + bolt heads, each riding with its own flange
      for (let i = 0; i < 6; i++) {
        const a = bushAngle(i);
        const fr = bushFrame(i);
        const bXf = (p) => fr([p[0], p[1] + Math.cos(a) * Rb, p[2] + Math.sin(a) * Rb]);
        addCylinderX(-16, 16, 7, 10, '#c9d1db', bXf);
        const boltX = i % 2 === 0 ? [-40, -34] : [34, 40];
        addCylinderX(boltX[0], boltX[1], 8.5, 6, '#e3b52f', bXf);
      }
    } else if (type === 'slip_yoke') {
      // Gearbox output (male splines) slides inside the slip yoke's female
      // splines, so the driveshaft can change length as the axle moves.
      // The yoke ends in a normal U-joint, so it still has cardan speed ripple.
      // static gearbox tail housing
      addRevolution([[-260, 0], [-260, 34], [-210, 34], [-196, 26], [-180, 26], [-180, 20]], 18, '#55606f', (p) => p, CUT, cutStart);
      // male spline shaft (input), slides with plunge
      const maleXf = (p) => T(rotX(p, theta), [-plungePx, 0, 0]);
      addCylinderX(-250, -90, 14, 16, '#aeb7c3', maleXf);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        addBox(-160, -92, 13, 17.5, -2.2, 2.2, '#8a94a1', (p) => maleXf(rotX(p, a)));
      }
      // slip yoke barrel (female, section view) + its internal spline teeth
      addRevolution([[-176, 22], [-176, 30], [-60, 30], [-56, 26], [-56, 0]], 18, '#cfd8e3', (p) => p, CUT, cutStart);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + Math.PI / 14;
        if (!inKept(theta + a)) continue;
        addBox(-172, -62, 18, 23, -2.2, 2.2, '#9aa4b0', (p) => inXform(rotX(p, a)));
      }
      buildUJoint(theta, thetaOut, beta, (p) => p);
      addCylinderX(56, 230, 15, 16, '#70a1ff', outFrame(thetaOut));
    }

    // Painter's Algorithm Depth Sort
    scene.faces.sort((a, b) => b.z - a.z);

    // Perspective Projection onto 2D Canvas
    const fov = 720;
    const cxScreen = W * 0.52 + state.panX;
    const cyScreen = H * 0.54 + state.panY;

    for (const f of scene.faces) {
      ctx.fillStyle = f.fill;
      ctx.beginPath();
      for (let i = 0; i < f.pts.length; i++) {
        const [x, y, z] = f.pts[i];
        const scale = (fov / (fov + z)) * state.zoom;
        const sx = cxScreen + x * scale;
        const sy = cyScreen + y * scale;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fill();
      if (f.stroke === 'same') {
        // hide hairline seams between tiles of one face
        ctx.strokeStyle = f.fill;
        ctx.lineWidth = 0.6;
        ctx.stroke();
      } else if (f.stroke) {
        ctx.strokeStyle = f.stroke;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // Velocity Ripple Oscilloscope Overlay (Top Left)
    const ox = 18, oy = 18, ow = 285, oh = 88;
    instrumentPanel(ctx, ox, oy, ow, oh, 'VELOCITY  INPUT (BLUE) vs OUTPUT (RED)');

    if (state.history.length > 1) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(ox + 4, oy + 20, ow - 8, oh - 24);
      ctx.clip();
      const trace = (key) => () => {
        state.history.forEach((h, i) => {
          const px = ox + 10 + (i / 180) * (ow - 20);
          const py = oy + oh - 16 - (h[key] / 320) * (oh - 36);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
      };
      glowStroke(ctx, '#4aa3ff', 2, trace('inR'));
      glowStroke(ctx, '#ff4d4d', 2.2, trace('outR'));
      ctx.restore();
    }
  }

  rafId = requestAnimationFrame(step);

  return () => {
    cancelAnimationFrame(rafId);
  };
}
