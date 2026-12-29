// The transducer, in mm. Dimensions measured from the scale drawing in Extended Data Fig. 1d,
// with the 1.57 mm titanium rod as the reference. y = 0 is the underside of the core.
import * as THREE from 'three';
import { revolve } from './revolve.js';
import { handHeight } from './skin.js';

export const TRAVEL = 2.1; // indentation in the compressed state, mm
export const SKIN_Y = -0.4; // the adhesive layer is 0.4 mm thick
export const ROD_R = 0.785;
export const ACCENT = '#d9652b';

const box = (r0, r1, y0, y1) => [[r0, y0], [r1, y0], [r1, y1], [r0, y1]];

const metal = (color, roughness) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 1 });
const matte = (color, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });

function wireSection() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#5a2c17';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#d98a5c';
  g.beginPath();
  g.arc(64, 64, 55, 0, 7);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(8 / 0.62, 8 / 0.62);
  t.offset.set(-2.4 * (8 / 0.62), 0);
  t.anisotropy = 8;
  return t;
}

export function makeMaterials() {
  return {
    iron: metal('#9a9da1', 0.36),
    ironCut: matte('#a4a8ad'),
    magnet: metal('#c3b8a8', 0.24),
    magnetCut: matte('#75695d'),
    titanium: metal('#d6d8dc', 0.26),
    titaniumCut: matte('#d9dbde'),
    resin: matte('#303338', 0.48),
    resinCut: matte('#3d4145'),
    membrane: matte('#26282c', 0.4),
    membraneCut: matte('#2b2d31'),
    copper: metal('#d07a4b', 0.38),
    copperCut: new THREE.MeshStandardMaterial({ map: wireSection(), roughness: 0.55 }),
    elastomer: new THREE.MeshStandardMaterial({ color: '#e9ecf0', roughness: 0.25, transparent: true, opacity: 0.3, depthWrite: false }),
    elastomerCut: matte('#bcc3d6'),
    pad: matte('#aab2c8', 0.7),
  };
}

export const OUTLINES = {
  base: [[0.97, 0], [4.1, 0], [4.1, 0.53], [2.15, 0.53], [2.15, 1.34], [0.97, 1.34]],
  sleeve: box(3.1, 3.65, 0.56, 3.67),
  pad: box(1.05, 2.03, 1.34, 1.6),
  bobbin: [[2.17, 0.53], [2.4, 0.53], [2.4, 3.45], [3.05, 3.45], [3.05, 3.95], [2.4, 3.95], [2.4, 5.15], [2.76, 5.15], [2.76, 5.48], [2.17, 5.48]],
  coil: box(2.4, 3.02, 0.56, 3.42),
  iron: box(ROD_R + 0.06, 2.05, 1.62, 3.7),
  magnet: box(0, 2.05, 3.7, 4.72),
  rod: box(0, ROD_R, SKIN_Y - TRAVEL, 3.7),
  membrane: [[2.41, 4.4], [3.1, 4.4], [3.1, 5.8], [2.8, 5.8], [2.8, 6.95], [2.55, 7.2], [0, 7.2], [0, 6.86], [2.35, 6.86], [2.47, 6.74], [2.47, 5.5], [2.78, 5.5], [2.78, 5.13], [2.41, 5.13]],
  harnessRing: box(4.42, 4.75, 0, 0.38),
  harnessPost: [[4.42, 0.38], [4.75, 0.38], [4.75, 1.18], [3.78, 1.18], [3.78, 0.86], [4.42, 0.86]],
  harnessTop: box(3.74, 4.02, 0.55, 1.75),
  adhesive: box(2.05, 7.6, SKIN_Y, 0),
};

function coilOutline() {
  const turns = 28;
  const right = [];
  for (let i = 0; i <= turns * 4; i++) {
    const t = i / (turns * 4);
    right.push([2.985 + 0.035 * Math.abs(Math.sin(t * turns * Math.PI)), 0.56 + 2.86 * t]);
  }
  return [[2.4, 0.56], ...right, [2.4, 3.42]];
}

export function makeDevice(mat) {
  const group = new THREE.Group();
  const parts = {};
  const all = [];
  const part = (name, ...meshes) => {
    const g = new THREE.Group();
    meshes.forEach((m) => {
      m.userData.part = name;
      all.push(m);
      g.add(m);
    });
    group.add(g);
    parts[name] = g;
  };
  const o = OUTLINES;
  const solid = (outline, m, opts) => revolve(outline, mat[m], mat[m + 'Cut'], opts);

  part('adhesive', solid(o.adhesive, 'elastomer', { lift: handHeight, segments: 96 }));
  const posts = [];
  for (let i = 0; i < 6; i++) {
    const c = ((i + 0.5) * Math.PI) / 3;
    posts.push(solid(o.harnessPost, 'resin', { from: c - 0.26, to: c + 0.26, segments: 10, bevel: 0.04 }));
  }
  part('harness', solid(o.harnessRing, 'resin'), solid(o.harnessTop, 'resin', { bevel: 0.04 }), ...posts);
  part('core', solid(o.base, 'iron'), solid(o.sleeve, 'iron'), revolve(o.pad, mat.pad, mat.elastomerCut));
  part('coil', solid(o.bobbin, 'resin'), revolve(coilOutline(), mat.copper, mat.copperCut, { bevel: 0, section: o.coil }));
  part('armature', solid(o.iron, 'iron'), solid(o.magnet, 'magnet'), solid(o.rod, 'titanium', { bevel: 0.12 }));
  part('diaphragm', solid(o.membrane, 'membrane'));

  // How far each part travels when the view is exploded, mm.
  const apart = { adhesive: 0, harness: 2.4, core: 6, coil: 10.6, armature: 17.4, diaphragm: 21.2 };
  let lastCut = -1;
  let lastConform = -1;
  return {
    group,
    parts,
    meshes: all,
    update({ explode, cut, conform, indent }) {
      for (const k in parts) parts[k].position.y = apart[k] * explode;
      parts.armature.position.y += TRAVEL - indent;
      if (Math.abs(cut - lastCut) > 1e-4 || Math.abs(conform - lastConform) > 1e-4) {
        all.forEach((m) => {
          if (cut !== lastCut || m.userData.part === 'adhesive') m.userData.open(cut, conform);
        });
        lastCut = cut;
        lastConform = conform;
      }
    },
  };
}
