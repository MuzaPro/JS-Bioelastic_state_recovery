// The armature as a marker on the paper's energy curves (Fig. 2b). It always moves downhill;
// the coil changes the hill. Time is slowed down and friction is chosen for legibility.
import { ENERGY, STEP } from './data.js';

export const MAX = 2.1;
const PULSE = 3; // s; the field builds up first, so that its direction can be seen
const BUILD = 1.1;
// Vibration: the current alternates, too weak to switch the state in either direction.
const WEAK = 0.15; // of the switching current
const SHAKE = { relaxed: 0.2, compressed: 0.1 }; // mm, after Fig. 3c,d
const at = (curve, x) => {
  const u = Math.min(curve.length - 1.001, Math.max(0, x / STEP));
  const i = Math.floor(u);
  return curve[i] + (curve[i + 1] - curve[i]) * (u - i);
};

const energy = (x, mix) => {
  const off = at(ENERGY.off, x);
  return off + (at(mix >= 0 ? ENERGY.push : ENERGY.release, x) - off) * Math.abs(mix);
};

export function makeActuator() {
  const a = {
    x: 0, // indentation, mm
    coil: 0, // -1 release, 0 off, 1 push
    mix: 0, // eased coil
    held: false,
    vibrating: false,
    phase: 0,
    time: 0, // since the vibration began, s
    swing: 0, // 0 to 1: how far the vibration has built up
    pulse: 0,
    // The alternating current, -1 to 1. It works in the direction of coil.
    get wave() { return a.swing * Math.sin(a.phase); },
    energy: (x) => energy(x, a.mix + WEAK * a.wave),
    get compressed() { return a.x > 1.85; },
    get shown() {
      // Down while the coil's field runs with the magnet's, up while it runs against it.
      return a.x > 1
        ? a.x + (SHAKE.compressed / 2) * (a.wave - a.swing)
        : a.x + (SHAKE.relaxed / 2) * (a.wave + a.swing);
    },
    toggle() {
      a.held = false;
      a.coil = a.x > 1 ? -1 : 1;
      a.pulse = PULSE;
    },
    // Returns true while anything is still moving.
    step(dt) {
      // Vibration waits while the armature is switching or held.
      const shake = a.vibrating && a.pulse <= 0 && !a.held && a.mix === 0 && (a.x < 0.02 || a.compressed) ? 1 : 0;
      if (shake || a.swing) {
        // Slow at first, so that the change of direction can be seen.
        a.time += dt;
        a.phase += dt * (3.2 + 5.8 * Math.min(1, Math.max(0, (a.time - 4) / 2)));
        a.swing += (shake - a.swing) * Math.min(1, dt * 6);
        if (Math.abs(shake - a.swing) < 0.004) a.swing = shake;
      } else a.phase = a.time = 0;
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
        const slope = (energy(Math.min(MAX, a.x + e), a.mix) - energy(Math.max(0, a.x - e), a.mix)) / (2 * e);
        let v = -slope * 75;
        if (a.mix > 0.6) v = Math.max(v, 1.8);
        if (a.mix < -0.6) v = Math.min(v, -1.8);
        const least = 0.35;
        if (Math.abs(v) < least) v = least * (v === 0 ? (a.x > 1.85 ? 1 : -1) : Math.sign(v));
        a.x = Math.min(MAX, Math.max(0, a.x + Math.max(-5, Math.min(5, v)) * dt));
      }
      return a.x !== x0 || a.mix !== before || a.pulse > 0 || a.held || a.vibrating || a.swing > 0;
    },
  };
  return a;
}
