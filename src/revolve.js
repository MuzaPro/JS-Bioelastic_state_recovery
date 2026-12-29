// Solids of revolution that can be opened like a fan.
// A part is a closed outline in (radius, height), in mm. Opening the cut re-spaces the
// same vertices over the remaining angle and turns two flat section faces with them.
import * as THREE from 'three';

const TAU = Math.PI * 2;

// Rounds the corners of a closed outline and gives every point its normal.
function roundOutline(outline, bevel) {
  let area = 0;
  outline.forEach(([r, y], i) => {
    const [r2, y2] = outline[(i + 1) % outline.length];
    area += r * y2 - r2 * y;
  });
  const pts = area < 0 ? [...outline].reverse() : outline;
  const n = pts.length;
  const dir = pts.map((p, i) => {
    const q = pts[(i + 1) % n];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return { x: (q[0] - p[0]) / l, y: (q[1] - p[1]) / l, l };
  });
  const out = [];
  pts.forEach((p, i) => {
    const a = dir[(i + n - 1) % n];
    const b = dir[i];
    const size = p[0] < 1e-4 ? 0 : Math.min(bevel, a.l * 0.4, b.l * 0.4);
    const steps = size ? 3 : 1;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const u = 1 - t;
      const s = { x: p[0] - a.x * size, y: p[1] - a.y * size };
      const e = { x: p[0] + b.x * size, y: p[1] + b.y * size };
      const nx = a.y * u + b.y * t;
      const ny = -a.x * u - b.x * t;
      const l = Math.hypot(nx, ny) || 1;
      out.push({
        r: Math.max(0, u * u * s.x + 2 * u * t * p[0] + t * t * e.x),
        y: u * u * s.y + 2 * u * t * p[1] + t * t * e.y,
        nr: nx / l,
        ny: ny / l,
      });
    }
  });
  return out;
}

export function revolve(outline, material, sectionMaterial, opts = {}) {
  const { bevel = 0.06, segments = 96, from = 0, to = TAU, lift = null, section = outline } = opts;
  const ring = roundOutline(outline, bevel);
  const cap = roundOutline(section, section === outline ? bevel : 0.02);
  const m = ring.length;
  const count = m * (segments + 1);
  const total = count + cap.length * 2;
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  const index = [];

  for (let s = 0; s < segments; s++) {
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m;
      if (ring[i].r < 1e-4 && ring[j].r < 1e-4) continue;
      const a = s * m + i;
      const b = s * m + j;
      index.push(a, a + m, b, b, a + m, b + m);
    }
  }
  const bodyCount = index.length;
  const flat = THREE.ShapeUtils.triangulateShape(cap.map((p) => new THREE.Vector2(p.r, p.y)), []);
  flat.forEach(([a, b, c]) => index.push(count + a, count + b, count + c));
  flat.forEach(([a, b, c]) => index.push(count + cap.length + a, count + cap.length + c, count + cap.length + b));
  cap.forEach((p, i) => {
    for (const o of [0, cap.length]) {
      uv[(count + o + i) * 2] = p.r;
      uv[(count + o + i) * 2 + 1] = p.y;
    }
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.addGroup(0, bodyCount, 0);
  geometry.addGroup(bodyCount, index.length - bodyCount, 1);

  const mesh = new THREE.Mesh(geometry, [material, sectionMaterial]);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;

  let checked = false;
  mesh.userData.open = (cut, conform = 0) => {
    const a0 = Math.max(from, cut / 2);
    const a1 = Math.min(to, TAU - cut / 2);
    mesh.visible = a1 - a0 > 0.01;
    if (!mesh.visible) return;
    let k = 0;
    for (let s = 0; s <= segments; s++) {
      const phi = a0 + ((a1 - a0) * s) / segments;
      const sin = Math.sin(phi);
      const cos = Math.cos(phi);
      for (const p of ring) {
        const x = p.r * sin;
        const z = p.r * cos;
        pos[k] = x;
        pos[k + 1] = p.y + (lift ? lift(x, z) * conform : 0);
        pos[k + 2] = z;
        nor[k] = p.nr * sin;
        nor[k + 1] = p.ny;
        nor[k + 2] = p.nr * cos;
        k += 3;
      }
    }
    for (const [phi, sign] of [[a0, -1], [a1, 1]]) {
      const sin = Math.sin(phi);
      const cos = Math.cos(phi);
      for (const p of cap) {
        pos[k] = p.r * sin;
        pos[k + 1] = p.y + (lift ? lift(p.r * sin, p.r * cos) * conform : 0);
        pos[k + 2] = p.r * cos;
        nor[k] = sign * cos;
        nor[k + 1] = 0;
        nor[k + 2] = -sign * sin;
        k += 3;
      }
    }
    if (!checked) {
      faceOutward(geometry);
      checked = true;
    }
    geometry.setDrawRange(0, cut > 1e-3 || to - from < TAU - 1e-3 ? Infinity : bodyCount);
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.normal.needsUpdate = true;
  };
  mesh.userData.open(0);
  return mesh;
}

// Turns every triangle so that its front agrees with its stored normals.
export function faceOutward(geometry) {
  const p = geometry.attributes.position;
  const n = geometry.attributes.normal;
  const idx = geometry.index.array;
  const [a, b, c, u, v, w] = Array.from({ length: 6 }, () => new THREE.Vector3());
  for (let i = 0; i < idx.length; i += 3) {
    a.fromBufferAttribute(p, idx[i]);
    b.fromBufferAttribute(p, idx[i + 1]);
    c.fromBufferAttribute(p, idx[i + 2]);
    u.subVectors(b, a).cross(v.subVectors(c, a));
    w.fromBufferAttribute(n, idx[i]).add(v.fromBufferAttribute(n, idx[i + 1])).add(v.fromBufferAttribute(n, idx[i + 2]));
    if (u.dot(w) < 0) {
      const t = idx[i + 1];
      idx[i + 1] = idx[i + 2];
      idx[i + 2] = t;
    }
  }
  geometry.index.needsUpdate = true;
}
