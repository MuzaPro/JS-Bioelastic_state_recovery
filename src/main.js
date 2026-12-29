import * as THREE from 'three';
import { makeStage } from './stage.js';
import { makeDevice, makeMaterials, ACCENT, SKIN_Y, TRAVEL } from './device.js';
import { loadHand, makePatch, makeBlock } from './skin.js';
import { makeArray, makeWindows, UNITS, FEET } from './array.js';
import { makeActuator, MAX } from './actuator.js';
import { makeOverlay } from './overlay.js';
import { makeGraph } from './graph.js';
import { loadField, makeFieldView } from './field.js';
import { STATES, LABELS, PARTS } from './content.js';
import { makeGuide, press, part } from './guide.js';

const $ = (s) => document.querySelector(s);
const root = $('.haptic');
const canvas = $('.haptic-canvas');
const assets = new URL('assets/', document.baseURI);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const touch = matchMedia('(pointer: coarse)').matches;
const Click = touch ? 'Tap' : 'Click';
const say = (s) => s.replace('{Click}', Click).replace('{pointer}', touch ? 'your finger' : 'the mouse');

// One set of numbers describes a view. Moving between any two views blends these numbers,
// so no view has to pass through another.
// az, el: camera angles. size: half height to fit, mm. at: point looked at. wide: width / height to fit.
const VIEWS = [
  { az: 0.3, el: 0.62, size: 70, wide: 1.25, x: -28, y: -20, z: 10, explode: 0, cut: 0, conform: 1, hand: 175, patch: 0, units: 0, windows: 0 },
  { az: 0.3, el: 0.3, size: 18.4, wide: 1.05, x: 0, y: 13.2, z: 0, explode: 1, cut: 0, conform: 1, hand: 34, patch: 0, units: 0, windows: 0 },
  { az: 0.0, el: 0.2, size: 7.5, wide: 1.2, x: 0, y: 0.9, z: 0, explode: 0, cut: 2.5, conform: 0, hand: 0, patch: 0, units: 0, windows: 0 },
  { az: 0.42, el: 0.92, size: 36, wide: 1.2, x: 0, y: -2, z: 0, explode: 0, cut: 0, conform: 0, hand: 0, patch: 58, units: 1, windows: 0 },
  { az: 0.0, el: 0.52, size: 48, wide: 0.98, x: 0, y: 12, z: -20, explode: 0, cut: 0, conform: 0, hand: 0, patch: 62, units: 1, windows: 1 },
];
// On phones the mechanism sits higher, to leave room for the caption under it.
const NARROW = { 2: { ...VIEWS[2], size: 9.2, wide: 0.98, y: -0.8 } };
const narrow = matchMedia('(max-width: 760px)'); // the same width as in haptic.css
const viewOf = (i) => (narrow.matches && NARROW[i]) || VIEWS[i];
const KEYS = Object.keys(VIEWS[0]);

const smooth = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const clamp = (t, a = 0, b = 1) => Math.min(b, Math.max(a, t));

async function start() {
  const phone = Math.min(screen.width, screen.height) < 600;
  const stage = makeStage(canvas, { maxPixels: phone ? 1.4e6 : 3.2e6, shadow: phone ? 1024 : 2048 });
  const { scene, camera, view } = stage;
  const mat = makeMaterials();
  const device = makeDevice(mat);
  const block = makeBlock();
  const patch = makePatch(FEET);
  const array = makeArray(mat);
  const windows = makeWindows();
  const [hand, field] = await Promise.all([loadHand(assets, FEET), loadField(assets)]);
  scene.add(device.group, block.mesh, patch.group, array.group, windows.group, hand.group);

  const actuator = makeActuator();
  const fieldView = makeFieldView($('.haptic-labels'), field);
  const overlay = makeOverlay($('.haptic-labels'), { onPick: (p) => { guide.done(); pick(p === picked ? null : p); } });
  const graph = makeGraph($('.haptic-graph'));

  // What the finger shows in each view, and where. Times in seconds.
  const swing = (t) => Math.sin(part(t, 0.6, 2.8) * Math.PI * 2);
  const SWING = 58; // px
  const tap = (t) => ({ down: press(t, 0.75, 1.15) });
  const once = (t, f) => { if (t > 0.85 && !once.did) { once.did = true; f(); } };
  const guide = makeGuide($('.haptic-labels'), [
    {
      label: `${Click} to look inside`, offset: [0, -58], length: 3.4,
      at: (v) => v.set(0, 5, 0),
      play: (t) => { turn.tx = -swing(t) * SWING * 0.005; },
      end: () => { turn.tx = 0; },
      move: (t) => ({ free: [0.46, 0.62], x: swing(t) * SWING, down: press(t, 0.35, 2.85) }),
      act: () => go(1),
    },
    {
      label: 'Press a piece to learn more', offset: [0, -34], length: 2.8,
      at: (v) => v.set(0, 2, 3).add(device.parts.coil.position),
      play: (t) => { hoverPart = t > 0.85 && t < 2.3 ? 'coil' : null; },
      end: () => { hoverPart = null; },
      move: tap,
      act: () => pick('coil'),
    },
    {
      label: 'Drag down', offset: [0, 150], offsetSmall: [0, 96], length: 3,
      at: (v) => v.set(0, 1.9 + TRAVEL - actuator.shown, 0.8),
      free: () => actuator.x < 0.02 && actuator.pulse <= 0 && !actuator.vibrating,
      play: (t) => {
        // As far as 0.95 mm, so that the skin pushes it back.
        actuator.held = t < 2;
        if (t < 2) actuator.x = 0.95 * part(t, 0.7, 1.7);
      },
      end: () => { actuator.held = false; },
      move: (t) => ({ down: press(t, 0.45, 2) }),
      act: () => actuator.toggle(),
    },
    null, // the array is only looked at
    {
      label: `${Click} a window`, offset: [0, -30], length: 1.9,
      at: (v) => windows.panes[2].g.getWorldPosition(v),
      free: () => !cue,
      start: () => { once.did = false; },
      play: (t) => once(t, () => send(2)),
      move: tap,
      act: () => send(2),
    },
  ], { calm });

  // state
  const now = { ...VIEWS[0], hand: 0, solid: 0 }; // solid: opacity of the hand
  let from = { ...now };
  let to = VIEWS[0];
  let current = 0;
  let clock = 1;
  let length = 1;
  const turn = { x: 0, y: 0, tx: 0, ty: 0 };
  const pressed = UNITS.map(() => 0);
  const goal = UNITS.map(() => 0);
  let cue = null;
  let hoverPart = null;
  let picked = null; // the part being read about
  let hoverWindow = -1;
  const fade = {};
  Object.keys(device.parts).forEach((k) => { fade[k] = 0; });
  let dirty = true;
  let last = 0;
  let running = false;
  let onScreen = true;
  let layout = { shift: [0, 0], width: 1, height: 1 };

  function wake() {
    dirty = true;
    if (!running && onScreen && !document.hidden) {
      running = true;
      last = performance.now();
      requestAnimationFrame(tick);
    }
  }

  function go(i, { instant = false, focus = false } = {}) {
    if (i < 0 || i >= STATES.length) return;
    const changed = i !== current;
    from = { ...now };
    to = viewOf(i);
    current = i;
    clock = 0;
    length = instant || calm.matches ? 0.001 : from.hand && to.hand && from.hand !== to.hand ? 2.6 : 1.8;
    turn.tx = turn.ty = 0;
    hoverPart = picked = null;
    hoverWindow = -1;
    if (i !== 2) {
      actuator.vibrating = false;
      actuator.held = false;
      if (actuator.x > 1 && actuator.coil !== -1) actuator.toggle();
    }
    if (i !== 3) goal.fill(0);
    if (i !== 4) cue = null;
    paintText(changed || instant, focus);
    guide.enter(i);
    wake();
  }

  // ---------- text ----------
  const tabs = [...document.querySelectorAll('.haptic-tab')];
  const copy = $('.haptic-copy');
  // Phones show the first lines of the text; the button opens the rest.
  const more = $('.haptic-more');
  function expand(open) {
    copy.classList.toggle('is-open', open);
    more.setAttribute('aria-expanded', open);
    more.textContent = open ? 'Show less' : 'Read more';
  }
  more.addEventListener('click', () => expand(!copy.classList.contains('is-open')));
  function paintText(change, focus) {
    const s = STATES[current];
    tabs.forEach((t, i) => {
      t.setAttribute('aria-selected', i === current);
      t.tabIndex = i === current ? 0 : -1;
      if (i === current && focus) t.focus({ preventScroll: true });
    });
    root.dataset.state = s.id;
    if (change) swap();
  }
  // Fades to the text of the part being read about, or else of the view.
  function swap() {
    const s = STATES[current];
    const p = PARTS.find((q) => q.part === picked);
    copy.classList.add('is-changing');
    clearTimeout(paintText.t);
    paintText.t = setTimeout(() => {
      expand(false);
      copy.classList.toggle('is-part', !!p);
      $('.haptic-title').textContent = p ? p.name : s.title;
      $('.haptic-made').textContent = p ? p.made : '';
      $('.haptic-made').hidden = !p;
      $('.haptic-text').textContent = p ? p.text : s.text;
      $('.haptic-photo')?.toggleAttribute('hidden', s.id !== 'intro'); // only in the flavinlab.io version
      $('.haptic-parts').hidden = s.id !== 'design';
      $('.haptic-overview').hidden = !p;
      $('.haptic-next').textContent = p ? 'Next piece' : 'Go through the pieces';
      $('.haptic-hint').hidden = !!p || !s.hint;
      $('.haptic-hint').textContent = say(s.hint);
      $('.haptic-controls').hidden = s.id !== 'mechanism';
      copy.classList.remove('is-changing');
      measure();
    }, calm.matches ? 0 : p || copy.classList.contains('is-part') ? 160 : 260);
  }
  function pick(part) {
    if (current !== 1 || part === picked) return;
    picked = part;
    swap();
    wake();
  }
  $('.haptic-overview').addEventListener('click', () => {
    pick(null);
    $('.haptic-next').focus({ preventScroll: true });
  });
  $('.haptic-next').addEventListener('click', () => {
    guide.done();
    pick(PARTS[(PARTS.findIndex((q) => q.part === picked) + 1) % PARTS.length].part);
  });
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') pick(null); });
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => i !== current && go(i));
    t.addEventListener('keydown', (e) => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (d) {
        e.preventDefault();
        go((current + d + tabs.length) % tabs.length, { focus: true });
      }
    });
  });

  const switchButton = $('.haptic-switch');
  const vibrateButton = $('.haptic-vibrate');
  switchButton.addEventListener('click', () => { guide.done(); actuator.toggle(); wake(); });
  vibrateButton.addEventListener('click', () => { guide.done(); actuator.vibrating = !actuator.vibrating; wake(); });
  function paintControls() {
    const down = actuator.x > 1;
    const label = actuator.pulse > 0 ? (actuator.coil > 0 ? 'Pressing…' : 'Releasing…') : down ? 'Release' : 'Press';
    if (switchButton.textContent !== label) switchButton.textContent = label;
    switchButton.disabled = actuator.pulse > 0;
    vibrateButton.setAttribute('aria-pressed', actuator.vibrating);
    const shaking = actuator.vibrating && actuator.swing > 0;
    const coil = shaking ? 'Coil alternating' : actuator.coil === 0 ? 'Coil off' : actuator.coil > 0 ? 'Coil +200 mA' : 'Coil −200 mA';
    const state = actuator.x < 0.02 ? 'Relaxed' : actuator.compressed ? 'Compressed' : 'In transition';
    const M = '<b class="is-magnet">magnet’s field</b>';
    const C = '<b class="is-coil">coil’s field</b>';
    const words = shaking
      ? `The current alternates. The ${C} runs with the ${M}, then against it, and the armature vibrates.`
      : actuator.coil > 0
      ? `Inside the core, the ${C} runs with the ${M}. Together they pull the armature down.`
      : actuator.coil < 0
        ? `Inside the core, the ${C} runs against the ${M}. The hold weakens, and the skin pushes the armature up.`
        : actuator.compressed
          ? `Coil off. The ${M} closes through the core and holds the armature down.`
          : actuator.x < 0.02
            ? `Coil off. The ${M} barely reaches the core. The skin keeps the armature up.`
            : '';
    if (words && paintControls.words !== words) {
      caption.innerHTML = words;
      paintControls.words = words;
    }
    const text = `${state} · ${coil}`;
    const el = $('.haptic-status');
    if (el.textContent !== text) el.textContent = text;
  }

  // ---------- array ----------
  function send(index) {
    const row = Math.floor(index / 3);
    const col = index % 3;
    cue = { index, t: 0, row, columns: [[-2, -1], [0], [1, 2]][col], glow: 0, ball: 0 };
    wake();
  }
  function stepCue(dt) {
    if (!cue) return false;
    cue.t += dt;
    const t = cue.t;
    cue.ball = clamp(t / 1.9);
    cue.glow = smooth(clamp((t - 0.75) / 0.25)) * (1 - smooth(clamp((t - 2.6) / 0.5)));
    // Top row: the wave runs from the bottom of the array to its top. Bottom row: the reverse.
    UNITS.forEach((u, i) => {
      const along = (u.z + 26) / 52; // 0 at the top
      const lead = 1.05 + 1.1 * (cue.row === 0 ? 1 - along : along);
      goal[i] = cue.columns.includes(u.c) && t > lead && t < lead + 0.42 ? 1 : 0;
    });
    if (t > 3.2) {
      goal.fill(0);
      cue = null;
    }
    return true;
  }

  // ---------- pointer ----------
  const ray = new THREE.Raycaster();
  const point = new THREE.Vector2();
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 9, 24), new THREE.MeshBasicMaterial());
  grip.position.y = 2.6;
  const near = new THREE.Mesh(new THREE.SphereGeometry(12, 12, 8), grip.material);
  [grip, near].forEach((m) => m.updateMatrixWorld());
  const cast = (e, list, deep = false) => {
    const b = canvas.getBoundingClientRect();
    point.set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2);
    ray.setFromCamera(point, camera);
    return ray.intersectObjects(list, deep)[0]?.object;
  };
  const target = (e) => {
    if (current === 0) return cast(e, [near]) ? { open: true } : null;
    if (current === 1) {
      const m = cast(e, device.meshes);
      return m ? { part: m.userData.part } : null;
    }
    if (current === 2) return cast(e, [grip]) ? { grip: true } : null;
    if (current === 3) return null;
    const m = cast(e, windows.panes.map((p) => p.pane));
    return m ? { window: m.userData.window.row * 3 + m.userData.window.col } : null;
  };

  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    guide.done();
    const hit = target(e);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, tx: turn.tx, ty: turn.ty, hit, moved: false, x0: actuator.x };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) {
      if (e.pointerType === 'touch') return;
      const hit = target(e);
      canvas.style.cursor = !hit ? 'grab' : hit.grip ? 'ns-resize' : 'pointer';
      const p = hit?.part ?? null;
      const w = hit?.window ?? -1;
      if (p !== hoverPart || w !== hoverWindow) {
        hoverPart = p;
        hoverWindow = w;
        wake();
      }
      return;
    }
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 5) drag.moved = true;
    if (!drag.moved) return;
    if (drag.hit?.grip) {
      const mm = (2 * now.size) / canvas.clientHeight;
      actuator.held = true;
      actuator.vibrating = false;
      actuator.coil = 0;
      actuator.pulse = 0;
      actuator.x = clamp(drag.x0 + dy * mm * 0.8, 0, MAX);
    } else {
      turn.tx = clamp(drag.tx - dx * 0.005, -0.75, 0.75);
      if (e.pointerType !== 'touch') turn.ty = clamp(drag.ty + dy * 0.004, -0.25, 0.45);
      canvas.style.cursor = 'grabbing';
    }
    wake();
  });
  const release = (e, act) => {
    if (!drag || drag.id !== e.pointerId) return;
    const { hit, moved } = drag;
    drag = null;
    actuator.held = false;
    if (act && !moved && !hit) pick(null);
    if (act && !moved && hit) {
      if (hit.open) go(1);
      if (hit.grip && actuator.pulse <= 0) actuator.toggle();
      if (hit.part) pick(hit.part === picked ? null : hit.part);
      if (hit.window !== undefined) send(hit.window);
    }
    wake();
  };
  // On touch screens the canvas scrolls the page, except when the finger is on the armature.
  canvas.addEventListener('touchstart', (e) => {
    if (current === 2 && target(e.changedTouches[0])) e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('pointerup', (e) => release(e, true));
  canvas.addEventListener('pointercancel', (e) => release(e, false));
  canvas.addEventListener('pointerleave', () => {
    if (hoverPart || hoverWindow >= 0) {
      hoverPart = null;
      hoverWindow = -1;
      wake();
    }
  });

  // ---------- layout ----------
  function measure() {
    const b = canvas.getBoundingClientRect();
    if (!b.width || !b.height) return;
    const free = $('.haptic-free').getBoundingClientRect();
    const cx = (free.left + free.width / 2 - b.left) / b.width - 0.5;
    const cy = (free.top + free.height / 2 - b.top) / b.height - 0.5;
    layout = { shift: [cx, -cy], width: free.width, height: free.height, W: b.width, H: b.height, left: free.left - b.left, top: free.top - b.top };
    if (measure.w !== b.width || measure.h !== b.height || measure.d !== devicePixelRatio) {
      measure.w = b.width;
      measure.h = b.height;
      measure.d = devicePixelRatio;
      stage.resize(b.width, b.height, Math.min(2, devicePixelRatio));
    }
    wake();
  }
  new ResizeObserver(measure).observe(root);
  narrow.addEventListener('change', () => go(current, { instant: true }));
  new IntersectionObserver(([e]) => {
    onScreen = e.isIntersecting;
    if (onScreen) wake();
  }).observe(root);
  document.addEventListener('visibilitychange', wake);

  function place() {
    const { W, H, width, height } = layout;
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    // Fit the subject into the free part of the canvas, by height or by width.
    const need = Math.max(now.size / (height / H), (now.size * now.wide) / (width / H));
    const dist = need / half;
    const az = now.az + turn.x;
    const el = clamp(now.el + turn.y, 0.04, 1.35);
    view.target.set(now.x, now.y, now.z);
    camera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist).add(view.target);
    camera.lookAt(view.target);
    camera.aspect = W / H;
    camera.near = dist * 0.3;
    camera.far = dist * 3;
    view.reach = Math.max(14, now.size * 1.75);
    view.shift = layout.shift;
    camera.setViewOffset(W, H, -view.shift[0] * W, view.shift[1] * H, W, H);
    camera.updateMatrixWorld();
  }

  const accent = new THREE.Color(ACCENT);
  const black = new THREE.Color(0);
  const capDark = mat.membrane.color.clone();
  const shownPart = () => hoverPart || picked;
  function highlight(dt) {
    // The part pointed at keeps its colour, the others step back towards white.
    let busy = false;
    for (const k in fade) {
      const want = current === 1 && shownPart() && shownPart() !== k ? 1 : 0;
      const d = want - fade[k];
      if (Math.abs(d) > 0.004) {
        fade[k] += d * Math.min(1, dt * 10);
        busy = true;
      } else fade[k] = want;
    }
    return busy;
  }
  // Each part gets its own copies of the materials, so it can step back alone.
  device.meshes.forEach((m) => {
    m.material = m.material.map((x) => {
      const y = x.clone();
      y.userData.own = x.color.clone();
      y.userData.metal = x.metalness;
      return y;
    });
  });
  const pale = new THREE.Color('#e4e4e3');
  function paintParts() {
    device.meshes.forEach((m) => {
      const f = fade[m.userData.part];
      m.material.forEach((x) => {
        x.color.copy(x.userData.own).lerp(pale, f * 0.88);
        x.metalness = x.userData.metal * (1 - f);
      });
      if (m.userData.part === 'coil') {
        const glow = Math.abs(actuator.mix || actuator.wave) * now.cut / 2.5;
        m.material.forEach((x) => {
          if (x.map || x.userData.metal) {
            x.emissive.copy(black).lerp(accent, 0.55 * glow);
          }
        });
      }
      if (m.userData.part === 'diaphragm') m.material[0].color.copy(capDark).lerp(accent, pressed[0] * now.units).lerp(pale, f * 0.88);
    });
  }

  const caption = $('.haptic-caption');
  function paintLabels() {
    const show = current === 1 ? clamp((now.explode - 0.8) / 0.2) : 0;
    const force = current === 2 ? clamp((now.cut - 2) / 0.5) : 0;
    const x = actuator.shown;
    overlay.update({
      camera,
      layout,
      parts: device.parts,
      labels: LABELS.design,
      show,
      focus: shownPart(),
      forces: force && {
        show: force,
        // Schematic.
        skin: { from: new THREE.Vector3(5.6, SKIN_Y - 3.4, 0), length: 2.1 * (x / MAX) },
      },
    });
    fieldView.update({ camera, layout, show: force, x, mix: actuator.mix || actuator.wave, cut: now.cut, travel: TRAVEL });
    caption.style.opacity = force;
  }

  function tick(t) {
    const dt = Math.min(0.3, (t - last) / 1000 || 0.016);
    last = t;
    let moving = dirty;
    dirty = false;

    if (clock < 1) {
      clock = Math.min(1, clock + dt / length);
      // Between the whole hand and the close-up: the hand fades out, the camera moves with only
      // the device in view, and the hand fades back in at its new extent.
      const swap = from.hand !== to.hand;
      const both = swap && from.hand && to.hand;
      const e = smooth(both ? clamp((clock - 0.16) / 0.62) : clock);
      // Parts open once the camera is near, and close before it leaves.
      const open = !both ? e : smooth(to.explode > from.explode ? clamp((clock - 0.42) / 0.58) : clamp(clock / 0.5));
      KEYS.forEach((k) => { if (k !== 'hand') now[k] = from[k] + (to[k] - from[k]) * (k === 'explode' ? open : e); });
      if (swap) {
        const out = from.solid * (1 - smooth(clamp(clock / 0.3)));
        now.hand = clock < 0.5 ? from.hand : to.hand;
        now.solid = clock < 0.5 ? (from.hand ? out : 0) : to.hand ? smooth(clamp((clock - 0.66) / 0.34)) : 0;
      } else if (to.hand) now.solid = from.solid + (1 - from.solid) * e;
      // Opening parts and zooming feel even when size blends as a ratio.
      now.size = from.size * (to.size / from.size) ** e;
      moving = true;
    }
    for (const k of ['x', 'y']) {
      const d = turn[`t${k}`] - turn[k];
      if (Math.abs(d) > 0.0006) {
        turn[k] += d * Math.min(1, dt * 11);
        moving = true;
      }
    }
    for (let left = dt; left > 0; left -= 0.03) if (actuator.step(Math.min(0.03, left))) moving = true;
    if (guide.step(dt, clock >= 1)) moving = true;
    if (stepCue(dt)) moving = true;
    if (highlight(dt)) moving = true;
    pressed.forEach((p, i) => {
      const d = goal[i] - p;
      if (Math.abs(d) > 0.004) {
        pressed[i] += d * Math.min(1, dt * 14);
        moving = true;
      } else pressed[i] = goal[i];
    });

    if (moving) {
      const x = actuator.shown;
      device.update({ explode: now.explode, cut: now.cut, conform: now.conform, indent: x });
      // In the array every unit has a smaller adhesive disc, so the wiring stays in view.
      device.parts.adhesive.scale.set(1 - 0.25 * now.units, 1, 1 - 0.25 * now.units);
      block.mesh.visible = now.cut > 0.01;
      block.mesh.material.opacity = smooth(clamp(now.cut / 1.4));
      if (block.mesh.visible) block.update(now.cut, x, now.conform);
      hand.setReach(now.hand, now.solid);
      patch.setReach(now.patch, clamp(now.units));
      array.update(now.units, pressed);
      windows.update(now.windows, cue, hoverWindow);
      paintParts();
      place();
      paintLabels();
      if (current === 2) graph.update(actuator);
      paintControls();
    }
    stage.draw(moving);
    guide.draw({ camera, layout });

    if (current === 2 && now.cut > 2 && !calm.matches) {
      fieldView.travel(dt);
      if (onScreen && !document.hidden) return void requestAnimationFrame(tick);
    }
    if ((moving || !stage.resting || guide.waiting) && onScreen && !document.hidden) requestAnimationFrame(tick);
    else running = false;
  }

  measure();
  const wanted = STATES.findIndex((s) => s.id === location.hash.slice(1));
  go(Math.max(0, wanted), { instant: true });
  requestAnimationFrame(() => root.classList.add('is-ready'));

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    root.classList.add('is-still');
  });
  // For tests and screenshots.
  window.haptic = { guide, fieldView, now, units: UNITS, camera, windows, go, send, actuator, stage, goal, wake, turn };
}

start().catch((error) => {
  console.error(error);
  root.classList.add('is-still', 'is-ready');
});
