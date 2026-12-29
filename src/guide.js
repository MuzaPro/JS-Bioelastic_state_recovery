// Shows what can be done in a view; a view without a script has no guide. A marker and a short label sit on the model where the
// action is. A finger makes the gesture once or twice, and the model answers it. All of it goes
// away for good in a view as soon as the visitor has done something there.
import * as THREE from 'three';

const NS = 'http://www.w3.org/2000/svg';
const HAND = 'M8.9 13.6V4.4a1.6 1.6 0 0 1 3.2 0v6.1a1.55 1.55 0 0 1 3.1.1v.5a1.5 1.5 0 0 1 3 .1v.7a1.4 1.4 0 0 1 2.8.1v4a6 6 0 0 1-6 6h-1.7a6 6 0 0 1-4.9-2.6l-3.6-5.1a1.6 1.6 0 0 1 2.5-2Z';
const FIRST = 0.7; // s before the first showing
const AGAIN = 6; // s before the second
const SHOWINGS = 2;
const smooth = (t) => t * t * (3 - 2 * t);
const part = (t, a, b) => smooth(Math.min(1, Math.max(0, (t - a) / (b - a))));

export function makeGuide(svg, scripts, { calm }) {
  const el = (name, parent, attrs = {}) => {
    const e = document.createElementNS(NS, name);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    parent.appendChild(e);
    return e;
  };
  const root = el('g', svg, { class: 'guide' });
  const spot = el('g', root, { class: 'spot' });
  el('circle', spot, { r: 9, class: 'pulse' });
  el('circle', spot, { r: 5, class: 'dot' });
  const pill = el('g', root, { class: 'pill' });
  const box = el('rect', pill, { height: 30, y: -15, rx: 15 });
  const words = el('text', pill, { 'text-anchor': 'middle', y: 4.5 });
  const finger = el('g', root, { class: 'finger' });
  const ripple = el('circle', finger, { class: 'ripple' });
  const hand = el('path', finger, { d: HAND });

  const used = new Set();
  let i = 0;
  let t = -FIRST;
  let shown = 0;
  let playing = false;
  let half = 0;
  let seen = 0;
  const v = new THREE.Vector3();

  function stop() {
    if (playing) scripts[i]?.end?.();
    playing = false;
  }
  pill.addEventListener('click', () => {
    const { act } = scripts[i];
    guide.done();
    act();
  });

  const guide = {
    enter(index) {
      stop();
      i = index;
      t = -FIRST;
      shown = 0;
      seen = 0;
      words.textContent = scripts[i]?.label ?? '';
      half = 0;
    },
    // The visitor has taken over.
    done() {
      used.add(i);
      stop();
    },
    get waiting() { return !!scripts[i] && !used.has(i) && !calm.matches && shown < SHOWINGS; },
    // Returns true while the gesture moves the model.
    step(dt, ready) {
      if (!ready || !scripts[i] || used.has(i)) return false;
      seen = Math.min(1, seen + dt * 3);
      if (!guide.waiting) return false;
      const s = scripts[i];
      t += dt;
      if (t < 0) return false;
      if (!playing) {
        if (s.free && !s.free()) { t = -1; return false; }
        playing = true;
        s.start?.();
      }
      s.play(t);
      if (t >= s.length) {
        stop();
        shown += 1;
        t = -AGAIN;
      }
      return true;
    },
    draw({ camera, layout }) {
      const on = !!scripts[i] && !used.has(i) && seen > 0;
      root.style.display = on ? '' : 'none';
      if (!on) return;
      root.style.opacity = seen;
      const s = scripts[i];
      s.at(v).project(camera);
      const x = ((v.x + 1) / 2) * layout.W;
      const y = ((1 - v.y) / 2) * layout.H;
      if (!half) {
        half = words.getComputedTextLength() / 2 + 14;
        box.setAttribute('x', -half);
        box.setAttribute('width', half * 2);
      }
      const small = layout.width < 520;
      const [dx, dy] = (small && s.offsetSmall) || s.offset;
      const px = Math.min(layout.left + layout.width - half - 2, Math.max(layout.left + half + 2, x + dx));
      spot.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      pill.setAttribute('transform', `translate(${px.toFixed(1)} ${(y + dy).toFixed(1)})`);
      finger.style.display = playing ? '' : 'none';
      if (!playing) return;
      const m = s.move(t, small);
      const fx = m.free ? layout.left + layout.width * m.free[0] : x;
      const fy = m.free ? layout.top + layout.height * m.free[1] : y;
      const down = m.down;
      const shy = 1 - part(t, 0, 0.45); // comes in from below
      finger.style.opacity = part(t, 0, 0.35) * (1 - part(t, s.length - 0.4, s.length));
      finger.setAttribute('transform', `translate(${(fx + (m.x || 0) + shy * 18).toFixed(1)} ${(fy + (m.y || 0) + shy * 26).toFixed(1)})`);
      const k = 1.75 - 0.2 * down;
      hand.setAttribute('transform', `scale(${k.toFixed(3)}) translate(-10.5 -4)`);
      ripple.setAttribute('r', (8 + 12 * down).toFixed(1));
      ripple.style.opacity = down * 0.9;
    },
  };
  return guide;
}

// A press: 0 up, 1 down.
export const press = (t, a, b) => part(t, a, a + 0.18) * (1 - part(t, b, b + 0.22));
export { part };
