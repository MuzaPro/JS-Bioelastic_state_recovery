// Magnetic field lines over the cutaway. The field was computed for this geometry
// (tools/field.py): contours of the flux function are field lines. The magnet and the coil are
// drawn apart, so that it shows whether the coil runs with the magnet or against it.
import * as THREE from 'three';

const NS = 'http://www.w3.org/2000/svg';
const GAP = 74; // distance between arrowheads, px
const SPEED = 0.42; // gaps per second

export async function loadField(base) {
  const r = await fetch(new URL('field.bin', base));
  if (!r.ok) throw new Error(`field.bin: ${r.status}`);
  const buffer = await r.arrayBuffer();
  const [nr, nz, nx] = new Uint32Array(buffer, 0, 3);
  const [step, z0, travel] = new Float32Array(buffer, 12, 3);
  const size = nr * nz;
  const data = [new Int16Array(buffer, 32, size * nx), new Int16Array(buffer, 32 + size * nx * 2, size * nx)];
  const grid = new Float32Array(size);
  const value = (i, j) => grid[i * nz + j];

  // All contours at one level, as lists of [r, z] in mm, in the direction of the field.
  function contours(level) {
    const next = new Map();
    const heads = new Set();
    const tails = new Set();
    const where = new Map();
    // An edge has a number: 2 * node for the edge along r, 2 * node + 1 for the one along z.
    const cross = (i, j, along) => {
      const id = 2 * (i * nz + j) + along;
      if (!where.has(id)) {
        const a = value(i, j);
        const b = along ? value(i, j + 1) : value(i + 1, j);
        const t = (level - a) / (b - a);
        where.set(id, [(i + (along ? 0 : t)) * step, z0 + (j + (along ? t : 0)) * step]);
      }
      return id;
    };
    for (let i = 0; i < nr - 1; i++) for (let j = 0; j < nz - 1; j++) {
      const a = value(i, j) > level;
      const b = value(i + 1, j) > level;
      const c = value(i + 1, j + 1) > level;
      const d = value(i, j + 1) > level;
      if (a === b && b === c && c === d) continue;
      // Walk round the cell. The field keeps the higher side on its right.
      const enter = [];
      const leave = [];
      const side = (p, q, id) => { if (p !== q) (p ? leave : enter).push(id()); };
      side(a, b, () => cross(i, j, 0));
      side(b, c, () => cross(i + 1, j, 1));
      side(c, d, () => cross(i, j + 1, 0));
      side(d, a, () => cross(i, j, 1));
      enter.forEach((p, k) => {
        next.set(p, leave[k]);
        heads.add(p);
        tails.add(leave[k]);
      });
    }
    const lines = [];
    const follow = (start) => {
      const pts = [];
      let id = start;
      while (id !== undefined && where.has(id)) {
        pts.push(where.get(id));
        const n = next.get(id);
        next.delete(id);
        id = n;
        if (id === start) {
          pts.push(where.get(start));
          break;
        }
      }
      if (pts.length > 5) lines.push(pts);
    };
    heads.forEach((id) => { if (!tails.has(id)) follow(id); });
    while (next.size) follow(next.keys().next().value);
    return lines;
  }

  return {
    // which: 0 magnet, 1 coil. count: number of levels up to the strongest value.
    lines(which, x, count) {
      const u = Math.min(nx - 1.001, Math.max(0, (x / travel) * (nx - 1)));
      const k = Math.floor(u);
      const f = u - k;
      const d = data[which];
      for (let i = 0; i < size; i++) grid[i] = d[k * size + i] * (1 - f) + d[(k + 1) * size + i] * f;
      const out = [];
      for (let n = 0; n < count; n++) contours(((n + 0.5) / count) * 32767).forEach((l) => out.push(l));
      return out;
    },
    // Field direction [along r, along z] at a point, for tests.
    at(which, x, r, z) {
      const k = Math.round((x / travel) * (nx - 1)) * size;
      const i = Math.round(r / step);
      const j = Math.round((z - z0) / step);
      const p = (a, b) => data[which][k + a * nz + b];
      return [p(i, j - 1) - p(i, j + 1), p(i + 1, j) - p(i - 1, j)];
    },
  };
}

export function makeFieldView(svg, field) {
  const el = (name, parent, attrs = {}) => {
    const e = document.createElementNS(NS, name);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    parent.appendChild(e);
    return e;
  };
  const defs = el('defs', svg);
  const glow = el('radialGradient', defs, { id: 'haptic-field-fade', gradientUnits: 'userSpaceOnUse' });
  [[0.66, 1], [1, 0]].forEach(([o, a]) => el('stop', glow, { offset: o, 'stop-color': '#fff', 'stop-opacity': a }));
  const mask = el('mask', defs, { id: 'haptic-field-mask', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 5000, height: 5000 });
  const disc = el('circle', mask, { fill: 'url(#haptic-field-fade)' });
  const root = el('g', svg, { class: 'field', mask: 'url(#haptic-field-mask)' });
  const kinds = ['magnet', 'coil'].map((k) => {
    const g = el('g', root, { class: `field-${k}` });
    return { g, halo: el('path', g, { class: 'halo' }), line: el('path', g, { class: 'line' }), head: el('path', g, { class: 'head' }), paths: [], sign: 1 };
  });
  const poles = ['N', 'S'].map((t) => {
    const e = el('text', svg, { class: 'pole', 'text-anchor': 'middle' });
    e.textContent = t;
    return e;
  });

  const v = new THREE.Vector3();
  let phase = 0;

  function heads(k) {
    let d = '';
    for (const { pts, at, total, lag } of k.paths) {
      const own = (phase + lag) % 1;
      const n = Math.max(1, Math.round(total / GAP));
      const gap = total / n;
      let i = 1;
      for (let m = 0; m < n; m++) {
        const s = (m + (k.sign > 0 ? own : 1 - own)) * gap;
        while (i < at.length - 1 && at[i] < s) i++;
        const f = (s - at[i - 1]) / (at[i] - at[i - 1] || 1);
        const x = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f;
        const y = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f;
        const p = pts[Math.max(0, i - 2)];
        const q = pts[Math.min(pts.length - 1, i + 1)];
        const l = (Math.hypot(q[0] - p[0], q[1] - p[1]) || 1) * k.sign;
        const a = (q[0] - p[0]) / l;
        const b = (q[1] - p[1]) / l;
        d += `M${(x + a * 5.5).toFixed(1)} ${(y + b * 5.5).toFixed(1)}L${(x - a * 4 - b * 4).toFixed(1)} ${(y - b * 4 + a * 4).toFixed(1)}L${(x - a * 4 + b * 4).toFixed(1)} ${(y - b * 4 - a * 4).toFixed(1)}Z`;
      }
    }
    k.head.setAttribute('d', d);
  }

  return {
    // The drawn direction beside the computed one: 1 means they agree. For tests.
    check(x) {
      const out = [];
      [0, 1].forEach((which) => field.lines(which, x, 3).forEach((l) => {
        let same = 0;
        for (let i = 2; i < l.length - 2; i++) {
          const b = field.at(which, x, l[i][0], l[i][1]);
          same += Math.sign(b[0] * (l[i + 1][0] - l[i - 1][0]) + b[1] * (l[i + 1][1] - l[i - 1][1]));
        }
        out.push(+(same / (l.length - 4)).toFixed(2));
      }));
      return { agree: out, upInMagnet: field.at(0, x, 1, 6.3 - x)[1] > 0, coilUpInCore: field.at(1, x, 1.5, 0.9)[1] > 0 };
    },
    // x: indentation, mix: coil from -1 (release) to 1 (press), cut: angle of the opening
    update({ camera, layout, show, x, mix, cut, travel }) {
      root.style.display = show > 0.01 ? '' : 'none';
      poles.forEach((p) => { p.style.display = show > 0.01 ? '' : 'none'; });
      if (show <= 0.01) return;
      const project = (r, z, side) => {
        v.set(Math.sin(cut / 2) * r * side, z, Math.cos(cut / 2) * r).project(camera);
        return [((v.x + 1) / 2) * layout.W, ((1 - v.y) / 2) * layout.H];
      };
      const centre = project(0, 2.9, 1);
      const scale = Math.abs(project(0, 3.9, 1)[1] - centre[1]);
      for (const e of [glow, disc]) {
        e.setAttribute('cx', centre[0]);
        e.setAttribute('cy', centre[1]);
        e.setAttribute('r', scale * 7.3);
      }
      root.style.opacity = show;
      (scale < 24 ? [[0, 4, 1], [1, 2, Math.abs(mix)]] : [[0, 5, 1], [1, 3, Math.abs(mix)]]).forEach(([which, count, strength], n) => {
        const k = kinds[n];
        k.g.style.display = strength > 0.02 ? '' : 'none';
        k.g.style.opacity = strength;
        if (strength <= 0.02) return;
        k.sign = which && mix < 0 ? -1 : 1;
        k.paths = [];
        let d = '';
        field.lines(which, x, count).forEach((line, number) => {
          // Closed lines start where they rise nearest the axis, so arrows do not jump.
          const closed = line[0] === line[line.length - 1];
          let l = line;
          if (closed) {
            const zMid = which ? 2 : 4.2 + travel - x;
            let best = 0;
            let least = Infinity;
            line.forEach((p, i) => {
              const c = p[0] + 3 * Math.abs(p[1] - zMid);
              if (c < least) { least = c; best = i; }
            });
            l = line.slice(best, -1).concat(line.slice(0, best + 1));
          }
          for (const side of [-1, 1]) {
            const pts = l.map((p) => project(p[0], p[1], side));
            const at = [0];
            for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
            if (at[at.length - 1] < 30) continue;
            k.paths.push({ pts, at, total: at[at.length - 1], lag: (number * 0.38) % 1 }); // staggered
            d += `M${pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}`;
          }
        });
        k.line.setAttribute('d', d);
        k.halo.setAttribute('d', d);
        heads(k);
      });
      const small = scale < 24;
      [[4.46, 0], [3.96, 1]].forEach(([z, i]) => {
        const p = project(0, z + travel - x, 1);
        poles[i].setAttribute('x', p[0]);
        poles[i].setAttribute('y', p[1] + (small ? 3 : 4.5));
        poles[i].style.fontSize = small ? '9px' : '13px';
        poles[i].style.opacity = show;
      });
    },
    // The arrows travel without redrawing the 3D picture.
    travel(dt) {
      phase = (phase + dt * SPEED) % 1;
      kinds.forEach((k) => { if (k.g.style.display !== 'none') heads(k); });
    },
  };
}
