// Skin: the hand, the sectioned block under the rod, and the patch under the array.
import * as THREE from 'three';
import { HAND_HEIGHT } from './data.js';
import { faceOutward } from './revolve.js';

const SKIN_Y = -0.4;
const ROD_R = 0.785;
const PORCELAIN = '#d6d0ca';
// The hand is turned about the device's axis so that the fingers point left.
const TURN = 3.68;
const TC = Math.cos(TURN);
const TS = Math.sin(TURN);

export function handHeight(x, z) {
  const u = Math.min(31.999, Math.max(0, x * TC - z * TS + 16));
  const v = Math.min(31.999, Math.max(0, x * TS + z * TC + 16));
  const i = Math.floor(u);
  const j = Math.floor(v);
  const a = u - i;
  const b = v - j;
  const h = (p, q) => HAND_HEIGHT[q * 33 + p];
  return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b;
}

// Skin that dissolves with distance from the device and darkens gently where parts touch it.
function dissolving(material, uniforms, { useAo = false, feet = 1 } = {}) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vMm;${useAo ? '\nattribute float ao;\nvarying float vAo;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvMm = position;${useAo ? '\nvAo = ao;' : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vMm;${useAo ? '\nvarying float vAo;' : ''}
        uniform float uReach;
        uniform float uUnits;
        uniform vec2 uFeet[19];`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float reach = 1.0 - smoothstep(uReach * 0.55, uReach, length(vMm));
        if (reach < 0.004) discard;
        diffuseColor.a *= reach;
        float shade = 1.0;
        for (int i = 0; i < ${feet}; i++) {
          float d = length(vMm.xz - uFeet[i]);
          float on = i == 0 ? 1.0 : uUnits;
          shade *= 1.0 - on * 0.42 * exp(-max(0.0, d - 4.6) * 0.75) * step(-9.0, vMm.y);
        }
        ${useAo ? 'shade *= mix(0.34, 1.0, pow(clamp(vAo, 0.0, 1.0), 0.8));' : ''}
        diffuseColor.rgb *= mix(vec3(shade), vec3(1.0), vec3(0.16, 0.07, 0.03) * (1.0 - shade));`);
  };
  material.customProgramCacheKey = () => `skin-${useAo}-${feet}`;
  return material;
}

const skinMaterial = (extra) => new THREE.MeshStandardMaterial({ color: PORCELAIN, roughness: 0.62, transparent: true, ...extra });

function withPrepass(geometry, make) {
  const g = new THREE.Group();
  const depth = new THREE.Mesh(geometry, make({ colorWrite: false }));
  const color = new THREE.Mesh(geometry, make({}));
  depth.renderOrder = -2;
  color.renderOrder = -1;
  color.castShadow = color.receiveShadow = true;
  color.frustumCulled = depth.frustumCulled = false;
  g.add(depth, color);
  g.userData.color = color;
  return g;
}

export async function loadHand(base, feet) {
  const [buffer, normalMap] = await Promise.all([
    fetch(new URL('hand.bin', base)).then((r) => {
      if (!r.ok) throw new Error(`hand.bin: ${r.status}`);
      return r.arrayBuffer();
    }),
    new THREE.TextureLoader().loadAsync(new URL('hand_normal.webp', base).href),
  ]);
  const headLength = new DataView(buffer).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headLength)));
  let at = 4 + headLength;
  const take = (Type, n) => {
    const a = new Type(buffer, at, n);
    at = Math.ceil((at + a.byteLength) / 4) * 4;
    return a;
  };
  const q = take(Uint16Array, head.v * 3);
  const n = take(Int16Array, head.v * 3);
  const uv = take(Uint16Array, head.v * 2);
  const ao = take(Uint8Array, head.v);
  const index = take(Uint16Array, head.i);
  const pos = new Float32Array(head.v * 3);
  for (let i = 0; i < pos.length; i++) pos[i] = head.min[i % 3] + (q[i] / 65535) * head.scale + (i % 3 === 1 ? SKIN_Y : 0);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(n, 3, true));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
  geometry.setAttribute('ao', new THREE.BufferAttribute(ao, 1, true));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.rotateY(TURN);
  normalMap.anisotropy = 8;

  const uniforms = { uReach: { value: 400 }, uUnits: { value: 0 }, uFeet: { value: feet } };
  const group = withPrepass(geometry, (extra) =>
    dissolving(skinMaterial({ normalMap, normalScale: new THREE.Vector2(0.75, 0.75), ...extra }), uniforms, { useAo: true }));
  return {
    group,
    setReach(r, opacity) {
      group.visible = r > 1 && opacity > 0.004;
      uniforms.uReach.value = r;
      group.userData.color.material.opacity = opacity;
      group.userData.color.castShadow = r > 90;
    },
  };
}

export const patchHeight = (x, z) => -(x * x) / 150 - (z * z) / 320;

export function makePatch(feet) {
  const geometry = new THREE.PlaneGeometry(150, 150, 48, 48).rotateX(-Math.PI / 2);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, SKIN_Y - 0.02 + patchHeight(p.getX(i), p.getZ(i)));
  geometry.computeVertexNormals();
  const uniforms = { uReach: { value: 0 }, uUnits: { value: 1 }, uFeet: { value: feet } };
  const group = withPrepass(geometry, (extra) => dissolving(skinMaterial(extra), uniforms, { feet: 19 }));
  return {
    group,
    setReach(r, units) {
      group.visible = r > 1;
      uniforms.uReach.value = r;
      uniforms.uUnits.value = units;
    },
  };
}

// A round block of skin in section. It deforms with the rod and warms where it stores energy.
export function makeBlock() {
  const R = 8.6;
  const D = 6.2;
  const TAU = Math.PI * 2;
  const segs = 72;
  const radii = [];
  for (let i = 0; i <= 6; i++) radii.push((ROD_R * i) / 6);
  for (let i = 1; i <= 26; i++) radii.push(ROD_R + (2.7 - ROD_R) * (i / 26) ** 1.7);
  for (let i = 1; i <= 8; i++) radii.push(2.7 + (R - 2.7) * (i / 8));
  // depth fractions; doubled values keep the borders between layers sharp
  const borders = [0.035, 0.27];
  const rows = [];
  const span = (a, b, n, layer) => {
    for (let i = 0; i <= n; i++) rows.push({ s: a + ((b - a) * i) / n, layer });
  };
  span(0, borders[0], 2, 0);
  span(borders[0], borders[1], 12, 1);
  span(borders[1], 0.74, 12, 2); // the lowest part is left out, it hardly moves
  const layers = ['#c79c88', '#ecd6ca', '#f4e8d6'].map((c) => new THREE.Color(c));
  const top = new THREE.Color(PORCELAIN);
  const warm = new THREE.Color('#e0672c');

  const nr = radii.length;
  const ny = rows.length;
  const nTop = nr * (segs + 1);
  const nSide = ny * (segs + 1);
  const nCap = nr * ny;
  const total = nTop + nSide + nCap * 2;
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const col = new Float32Array(total * 3);
  const index = [];
  const quad = (a, b, c, d) => index.push(a, b, c, c, b, d);
  for (let s = 0; s < segs; s++) {
    for (let i = 0; i < nr - 1; i++) quad(s * nr + i, s * nr + i + 1, (s + 1) * nr + i, (s + 1) * nr + i + 1);
    for (let i = 0; i < ny - 1; i++) {
      const o = nTop;
      quad(o + s * ny + i, o + s * ny + i + 1, o + (s + 1) * ny + i, o + (s + 1) * ny + i + 1);
    }
  }
  for (const o of [nTop + nSide, nTop + nSide + nCap]) {
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nr - 1; i++) quad(o + j * nr + i, o + j * nr + i + 1, o + (j + 1) * nr + i, o + (j + 1) * nr + i + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, transparent: true }));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;

  const shape = (r) => {
    if (r <= ROD_R) return 1;
    const w = Math.max(0, 1 - (r - ROD_R) / (2.7 - ROD_R));
    return 1 - Math.sqrt(1 - w * w);
  };
  const height = (r, s, d) => SKIN_Y - 0.03 - s * D - d * shape(r) * (1 - s) ** 2.2;
  const strain = (r, s, d) => Math.min(1, (d / 2.1) * Math.exp(-(((Math.max(0, r - 0.7)) / 1.5) ** 2) - (s * 3.1) ** 2)) * 0.85;
  const c = new THREE.Color();
  let key = '';
  let checked = false;

  return {
    mesh,
    update(cut, d, conform) {
      const k = `${cut.toFixed(4)}|${d.toFixed(4)}|${conform.toFixed(3)}`;
      if (k === key) return;
      key = k;
      const a0 = cut / 2;
      const a1 = TAU - cut / 2;
      let o = 0;
      const put = (x, y, z, nx, ny2, nz, color) => {
        pos[o] = x; pos[o + 1] = y + (conform ? handHeight(x, z) * conform : 0); pos[o + 2] = z;
        nor[o] = nx; nor[o + 1] = ny2; nor[o + 2] = nz;
        col[o] = color.r; col[o + 1] = color.g; col[o + 2] = color.b;
        o += 3;
      };
      const slope = radii.map((r) => {
        const e = 0.01;
        return Math.max(-6, Math.min(6, (height(r + e, 0, d) - height(Math.max(0, r - e), 0, d)) / (2 * e)));
      });
      for (let s = 0; s <= segs; s++) {
        const phi = a0 + ((a1 - a0) * s) / segs;
        const sin = Math.sin(phi);
        const cos = Math.cos(phi);
        radii.forEach((r, i) => {
          const l = Math.hypot(1, slope[i]);
          c.copy(top).lerp(warm, strain(r, 0, d) * 0.55);
          put(r * sin, height(r, 0, d), r * cos, (-slope[i] * sin) / l, 1 / l, (-slope[i] * cos) / l, c);
        });
      }
      for (let s = 0; s <= segs; s++) {
        const phi = a0 + ((a1 - a0) * s) / segs;
        const sin = Math.sin(phi);
        const cos = Math.cos(phi);
        rows.forEach((w) => put(R * sin, height(R, w.s, d), R * cos, sin, 0, cos, layers[w.layer]));
      }
      for (const [phi, sign] of [[a0, -1], [a1, 1]]) {
        const sin = Math.sin(phi);
        const cos = Math.cos(phi);
        rows.forEach((w) => radii.forEach((r) => {
          c.copy(layers[w.layer]).lerp(warm, strain(r, w.s, d));
          put(r * sin, height(r, w.s, d), r * cos, sign * cos, 0, -sign * sin, c);
        }));
      }
      if (!checked) {
        faceOutward(geometry);
        checked = true;
      }
      for (const a of ['position', 'normal', 'color']) geometry.attributes[a].needsUpdate = true;
    },
  };
}
