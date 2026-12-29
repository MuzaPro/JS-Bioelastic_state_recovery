// The potential energy curve of Fig. 2b, with the armature as a marker on it.
import { STEP } from './data.js';
import { MAX } from './actuator.js';

const W = 300;
const H = 128;
const X = (mm) => 34 + (mm / 2.2) * (W - 44);
const Y = (mj) => 66 - (mj / 0.15) * 56;

export function makeGraph(svg) {
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = `
    <path class="axis" d="M${X(0)} 6V106M${X(0)} ${Y(0)}H${W - 8}"/>
    <path class="tick" d="M${X(0) - 4} ${Y(0.1)}h4M${X(0) - 4} ${Y(-0.1)}h4M${X(1)} ${Y(0) - 3}v6M${X(2)} ${Y(0) - 3}v6"/>
    <text x="${X(0) - 8}" y="${Y(0.1) + 4}" text-anchor="end">0.1</text>
    <text x="${X(0) - 8}" y="${Y(0) + 4}" text-anchor="end">0</text>
    <text x="${X(0) - 8}" y="${Y(-0.1) + 4}" text-anchor="end">−0.1</text>
    <text x="${X(1)}" y="${Y(0) + 17}" text-anchor="middle">1</text>
    <text x="${X(2)}" y="${Y(0) + 17}" text-anchor="middle">2 mm</text>
    <text x="${W - 8}" y="${H - 4}" text-anchor="end">Indentation</text>
    <path class="curve"/><circle class="marker" r="5"/>`;
  const curve = svg.querySelector('.curve');
  const marker = svg.querySelector('.marker');
  return {
    update(a) {
      let d = '';
      for (let x = 0; x <= MAX + 1e-6; x += STEP) d += `${d ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(a.energy(x)).toFixed(1)}`;
      curve.setAttribute('d', d);
      marker.setAttribute('cx', X(a.shown));
      marker.setAttribute('cy', Y(a.energy(a.shown)));
    },
  };
}
