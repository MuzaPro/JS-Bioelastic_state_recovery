// The armature as a marker on the paper's energy curves (Fig. 2b). It always moves downhill;
// the coil changes the hill. Time is slowed down and friction is chosen for legibility.
import { ENERGY, STEP } from './data.js';

export const MAX = 2.1;
const PULSE = 3; // s; the field builds up first, so that its direction can be seen
const BUILD = 1.1;
const at = (curve, x) => {
  const u = Math.min(curve.length - 1.001, Math.max(0, x / STEP));
  const i = Math.floor(u);
  return curve[i] + (curve[i + 1] - curve[i]) * (u - i);
};

export function makeActuator() {
  const a = {
    x: 0, // indentation, mm
    coil: 0, // -1 release, 0 off, 1 push
    mix: 0, // eased coil
    held: false,
    vibrating: false,
    phase: 0,
    pulse: 0,
    energy(x) {
      const off = at(ENERGY.off, x);
      const c = at(a.mix >= 0 ? ENERGY.push : ENERGY.release, x);
      return off + (c - off) * Math.abs(a.mix);
    },
    get compressed() { return a.x > 1.85; },
    get shown() {
      if (!a.vibrating) return a.x;
      const s = 0.09 * (1 - Math.cos(a.phase));
      return a.x > 1 ? a.x - s : a.x + s;
    },
    toggle() {
      a.held = false;
      a.coil = a.x > 1 ? -1 : 1;
      a.pulse = PULSE;
    },
    // Returns true while anything is still moving.
    step(dt) {
      if (a.vibrating) a.phase += dt * 22;
      if (a.pulse > 0) {
        a.pulse -= dt;
        if (a.pulse <= 0) a.coil = 0;
      }
      const before = a.mix;
      a.mix += (a.coil - a.mix) * Math.min(1, dt * 5);
      if (Math.abs(a.mix - a.coil) < 0.004) a.mix = a.coil;
      const x0 = a.x;
      if (!a.held && a.pulse < PULSE - BUILD) {
        const e = 0.05;
        const slope = (a.energy(Math.min(MAX, a.x + e)) - a.energy(Math.max(0, a.x - e))) / (2 * e);
        let v = -slope * 75;
        if (a.mix > 0.6) v = Math.max(v, 1.8);
        if (a.mix < -0.6) v = Math.min(v, -1.8);
        const least = 0.35;
        if (Math.abs(v) < least) v = least * (v === 0 ? (a.x > 1.85 ? 1 : -1) : Math.sign(v));
        a.x = Math.min(MAX, Math.max(0, a.x + Math.max(-5, Math.min(5, v)) * dt));
      }
      return a.x !== x0 || a.mix !== before || a.pulse > 0 || a.held || a.vibrating;
    },
  };
  return a;
}
