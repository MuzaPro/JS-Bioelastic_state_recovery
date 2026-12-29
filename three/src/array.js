// Nineteen units at 13 mm pitch, the wiring between them, and the six detection windows.
import * as THREE from 'three';
import { revolve } from './revolve.js';
import { OUTLINES, ACCENT } from './device.js';
import { patchHeight } from './skin.js';

const PITCH = 13;

// Columns of 3, 4, 5, 4 and 3 units, as in Fig. 4f. -z is the top of the array.
export const UNITS = [];
for (let c = -2; c <= 2; c++) {
  const n = 5 - Math.abs(c);
  for (let k = 0; k < n; k++) UNITS.push({ c, x: c * PITCH * Math.cos(Math.PI / 6), z: (k - (n - 1) / 2) * PITCH });
}
UNITS.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)); // the first one is the hero unit
export const FEET = UNITS.map((u) => new THREE.Vector2(u.x, u.z));

const ease = (t) => t * t * (3 - 2 * t);
const clamp = (t) => Math.min(1, Math.max(0, t));

function normalAt(x, z) {
  return new THREE.Vector3((2 * x) / 150, 1, (2 * z) / 320).normalize();
}

// A flat, meandering ribbon along +x, centred on the origin.
function ribbon() {
  const pts = [];
  const N = 90;
  const half = 1.95;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const env = Math.min(1, Math.min(t, 1 - t) * 7);
    pts.push([-half + 2 * half * t + 0.28 * env * Math.sin(t * Math.PI * 8), 1.45 * ease(env) * Math.sin(t * Math.PI * 4)]);
  }
  const pos = [];
  const index = [];
  const w = 0.36;
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(N, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nx = -(b[1] - a[1]) / l;
    const nz = (b[0] - a[0]) / l;
    for (const [s, y] of [[-1, 0], [-1, 0.13], [1, 0.13], [1, 0]]) pos.push(p[0] + nx * w * s, y, p[1] + nz * w * s);
    if (i < N) for (let k = 0; k < 3; k++) {
      const q = i * 4 + k;
      index.push(q, q + 1, q + 4, q + 4, q + 1, q + 5);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

export function makeArray(mat) {
  const group = new THREE.Group();
  const others = UNITS.slice(1);
  const cap = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.42 });
  const amber = new THREE.MeshStandardMaterial({ color: '#c98f3c', roughness: 0.45, metalness: 0.25 });
  const o = OUTLINES;
  const pieces = [
    ['adhesive', mat.elastomer], ['harnessRing', mat.resin], ['harnessTop', mat.resin], ['base', mat.iron],
    ['sleeve', mat.iron], ['bobbin', mat.resin], ['membrane', cap],
  ].map(([k, m]) => ({ g: revolve(k === 'adhesive' ? [[2.05, -0.4], [5.7, -0.4], [5.7, 0], [2.05, 0]] : o[k], m, m, { segments: 48 }).geometry, m, k }));
  for (let i = 0; i < 6; i++) {
    const c = ((i + 0.5) * Math.PI) / 3;
    pieces.push({ g: revolve(o.harnessPost, mat.resin, mat.resin, { from: c - 0.26, to: c + 0.26, segments: 6, bevel: 0.04 }).geometry, m: mat.resin });
  }
  let caps;
  const meshes = pieces.map(({ g, m, k }) => {
    g.clearGroups();
    const mesh = new THREE.InstancedMesh(g, m, others.length);
    mesh.castShadow = mesh.receiveShadow = k !== 'adhesive';
    mesh.frustumCulled = false;
    if (k === 'membrane') caps = mesh;
    group.add(mesh);
    return mesh;
  });

  const wires = [];
  UNITS.forEach((a, i) => UNITS.forEach((b, j) => {
    if (j > i && Math.abs(Math.hypot(a.x - b.x, a.z - b.z) - PITCH) < 0.1) wires.push([a, b]);
  }));
  const wire = new THREE.InstancedMesh(ribbon(), amber, wires.length);
  wire.castShadow = wire.receiveShadow = true;
  wire.frustumCulled = false;
  group.add(wire);

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const q2 = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const dark = new THREE.Color('#26282c');
  const lit = new THREE.Color(ACCENT);
  const c = new THREE.Color();

  return {
    group,
    pick: meshes,
    update(grow, pressed) {
      group.visible = grow > 0.001;
      if (!group.visible) return;
      others.forEach((u, i) => {
        const d = Math.hypot(u.x, u.z) / 26;
        const t = ease(clamp(grow * 1.7 - d * 0.7));
        p.set(u.x, patchHeight(u.x, u.z), u.z);
        q.setFromUnitVectors(up, normalAt(u.x, u.z));
        m4.compose(p, q, s.setScalar(Math.max(1e-4, t)));
        meshes.forEach((m) => m.setMatrixAt(i, m4));
        caps.setColorAt(i, c.copy(dark).lerp(lit, pressed[i + 1]));
      });
      wires.forEach(([a, b], i) => {
        const x = (a.x + b.x) / 2;
        const z = (a.z + b.z) / 2;
        const t = ease(clamp(grow * 1.9 - 0.9));
        p.set(x, patchHeight(x, z) + 0.06, z);
        q.setFromUnitVectors(up, normalAt(x, z));
        q2.setFromAxisAngle(up, -Math.atan2(b.z - a.z, b.x - a.x));
        wire.setMatrixAt(i, m4.compose(p, q.multiply(q2), s.set(1, 1, 1).multiplyScalar(Math.max(1e-4, t))));
      });
      meshes.forEach((m) => { m.instanceMatrix.needsUpdate = true; });
      wire.instanceMatrix.needsUpdate = true;
      caps.instanceColor.needsUpdate = true;
    },
  };
}

// The windows are a diagram, not to scale: in the study they stood 2.5 m in front of the wearer.
export function makeWindows() {
  const group = new THREE.Group();
  const W = 27;
  const H = 19;
  const gap = 1.6;
  const line = new THREE.MeshBasicMaterial({ color: '#8b929b', transparent: true });
  const panes = [];
  for (let row = 0; row < 2; row++) for (let col = 0; col < 3; col++) {
    const g = new THREE.Group();
    g.position.set((col - 1) * (W + gap), 9 + (1 - row) * (H + gap) + H / 2, -56);
    const bar = (w, h, x, y) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.22), line);
      b.position.set(x, y, 0);
      g.add(b);
    };
    bar(W, 0.22, 0, H / 2); bar(W, 0.22, 0, -H / 2); bar(0.22, H, W / 2, 0); bar(0.22, H, -W / 2, 0);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ color: '#8b929b', transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide }));
    pane.userData.window = { row, col };
    g.add(pane);
    group.add(g);
    panes.push({ g, pane, glow: 0 });
  }
  const ball = new THREE.Mesh(new THREE.SphereGeometry(4.6, 48, 32), new THREE.MeshStandardMaterial({ color: '#eceae6', roughness: 0.5, transparent: true }));
  ball.castShadow = true;
  ball.visible = false;
  group.add(ball);
  const grey = new THREE.Color('#8b929b');
  const lit = new THREE.Color(ACCENT);

  return {
    group,
    panes,
    update(show, cue, hover) {
      group.visible = show > 0.001;
      group.position.y = -6 * (1 - show);
      line.opacity = show;
      ball.visible = false;
      panes.forEach(({ pane, g }, i) => {
        const on = cue && cue.index === i ? cue.glow : 0;
        pane.material.color.copy(grey).lerp(lit, on);
        pane.material.opacity = show * (0.07 + 0.3 * on + (hover === i && !on ? 0.12 : 0));
        if (cue && cue.index === i && cue.ball > 0 && cue.ball < 1) {
          ball.visible = true;
          ball.position.set(g.position.x, g.position.y, g.position.z - 26 + 44 * cue.ball);
          ball.material.opacity = show * Math.min(1, Math.min(cue.ball, 1 - cue.ball) * 6);
        }
      });
    },
  };
}
