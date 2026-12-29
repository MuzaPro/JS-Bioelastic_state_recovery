// Labels with leader lines, and the two force arrows, drawn as SVG over the canvas.
import * as THREE from 'three';

const NS = 'http://www.w3.org/2000/svg';
const el = (name, parent, attrs = {}) => {
  const e = document.createElementNS(NS, name);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent.appendChild(e);
  return e;
};

export function makeOverlay(svg, { onPick } = {}) {
  const marks = [];
  const p = new THREE.Vector3();
  const q = new THREE.Vector3();
  const right = new THREE.Vector3();
  let W = 1;
  let H = 1;
  const project = (v) => {
    q.copy(v).project(camera);
    return [((q.x + 1) / 2) * W, ((1 - q.y) / 2) * H];
  };
  let camera;

  const forces = {};
  for (const [k, text] of [['skin', 'Skin']]) {
    const g = el('g', svg, { class: `force force-${k}` });
    forces[k] = { g, line: el('line', g), head: el('path', g), text: el('text', g, { 'text-anchor': 'middle' }) };
    forces[k].text.textContent = text;
  }

  return {
    update(o) {
      camera = o.camera;
      ({ W, H } = o.layout);
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      const small = o.layout.width < 520;

      o.labels.forEach((l, i) => {
        if (!marks[i]) {
          const g = el('g', svg, { class: 'label' });
          svg.prepend(g); // under the guide
          g.addEventListener('click', () => onPick?.(l.part));
          marks[i] = { g, line: el('path', g), dot: el('circle', g, { r: 2 }), name: el('text', g, { class: 'name' }), note: el('text', g, { class: 'note' }) };
          marks[i].name.textContent = l.name;
          marks[i].note.textContent = l.note;
        }
        const m = marks[i];
        const seen = !o.focus || o.focus === l.part ? 1 : 0.18;
        m.g.style.opacity = o.show * seen;
        m.g.style.display = o.show ? '' : 'none';
        if (!o.show) return;
        p.set(...l.at).add(o.parts[l.part].position).addScaledVector(right, l.r * 0.96 * l.side);
        const [x, y] = project(p);
        const mid = o.layout.left + o.layout.width / 2;
        const width = Math.max(m.name.getComputedTextLength(), small ? 0 : m.note.getComputedTextLength());
        const out = small ? o.layout.width / 2 - 14 : Math.min(o.layout.width / 2 - 150, o.layout.height * 0.36);
        const tx = mid + l.side * out;
        const end = small ? tx - l.side * (width + 6) : tx - l.side * 8;
        m.line.setAttribute('d', `M${x} ${y}H${l.side > 0 ? Math.max(x, end) : Math.min(x, end)}`);
        m.dot.setAttribute('cx', x);
        m.dot.setAttribute('cy', y);
        const anchor = (l.side > 0) !== small ? 'start' : 'end';
        for (const [t, dy] of [[m.name, small ? 4 : 0], [m.note, 17]]) {
          t.setAttribute('x', tx);
          t.setAttribute('y', y + dy + (small ? 0 : 2));
          t.setAttribute('text-anchor', anchor);
        }
        m.note.style.display = small ? 'none' : '';
      });

      for (const [k, way] of [['skin', 1]]) {
        const f = forces[k];
        const signed = o.forces ? o.forces[k].length * way : 0;
        const dir = Math.sign(signed);
        f.g.style.display = Math.abs(signed) > 0.35 ? '' : 'none';
        if (Math.abs(signed) <= 0.35) continue;
        f.g.style.opacity = o.forces.show;
        const { from } = o.forces[k];
        const length = Math.abs(signed);
        // Arrows stay beside the device however the view is turned.
        p.copy(right).multiplyScalar(from.x).setY(from.y);
        const [x, y] = project(p);
        p.y += dir * length;
        const [, y2] = project(p);
        f.line.setAttribute('x1', x); f.line.setAttribute('x2', x);
        f.line.setAttribute('y1', y); f.line.setAttribute('y2', y2 + dir * 6);
        f.head.setAttribute('d', `M${x - 5} ${y2 + dir * 8}L${x} ${y2}L${x + 5} ${y2 + dir * 8}Z`);
        f.text.setAttribute('x', x);
        f.text.setAttribute('y', dir > 0 ? y + 18 : y - 9);
      }
    },
  };
}
