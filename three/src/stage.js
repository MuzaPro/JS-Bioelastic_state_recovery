// Studio light, camera and picture. While something moves, each frame is drawn once. When it
// rests, the page keeps adding frames with the lamps and the camera slightly shifted: that
// gives soft shadows and clean edges. Then it stops drawing altogether.
import * as THREE from 'three';

const REST_SAMPLES = 72;

const quad = (fragmentShader, uniforms) => new THREE.ShaderMaterial({
  uniforms,
  fragmentShader,
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  depthTest: false,
  depthWrite: false,
  blending: THREE.NoBlending,
});

const halton = (i, b) => {
  let f = 1;
  let r = 0;
  while (i > 0) {
    f /= b;
    r += f * (i % b);
    i = Math.floor(i / b);
  }
  return r;
};

function studio(renderer) {
  const s = new THREE.Scene();
  const room = new THREE.Mesh(
    new THREE.SphereGeometry(50, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 d; void main() { d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 d; void main() { float t = smoothstep(-0.7, 0.9, normalize(d).y); gl_FragColor = vec4(mix(vec3(0.10, 0.105, 0.115), vec3(0.62, 0.64, 0.67), t), 1.0); }',
    }),
  );
  s.add(room);
  const lamp = (w, h, power, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power, power), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  lamp(26, 34, 5.5, -30, 20, 14);
  lamp(8, 40, 6, 32, 10, 12);
  lamp(34, 12, 3.5, 4, 36, -14);
  lamp(10, 24, 2.5, 6, 6, -38);
  const pm = new THREE.PMREMGenerator(renderer);
  const t = pm.fromScene(s, 0.015).texture;
  pm.dispose();
  return t;
}

export function makeStage(canvas, { maxPixels = 3.2e6, shadow = 2048 } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'high-performance' });
  renderer.setClearColor(0, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

  const scene = new THREE.Scene();
  scene.environment = studio(renderer);
  scene.environmentIntensity = 0.5;
  const camera = new THREE.PerspectiveCamera(20, 1, 20, 3000);

  const light = (color, intensity, radius) => {
    const l = new THREE.DirectionalLight(color, intensity);
    l.castShadow = true;
    l.shadow.mapSize.set(shadow, shadow);
    l.shadow.bias = -0.0004;
    l.shadow.radius = radius;
    scene.add(l, l.target);
    return l;
  };
  const KEY = 1.75;
  const DOME = 1.25;
  const key = light('#fffaf3', KEY, 5);
  const dome = light('#eef3fb', 0, 2);
  // Equal, on average, to the dome lamp wandering over the whole sky.
  const sky = new THREE.HemisphereLight('#eef3fb', '#000000', DOME / 2);
  scene.add(sky);

  const floats = renderer.extensions.has('EXT_color_buffer_float');
  const target = (type, samples) => new THREE.WebGLRenderTarget(4, 4, { type, samples, depthBuffer: samples !== undefined, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const frame = target(THREE.HalfFloatType, 4);
  let sum = target(floats ? THREE.FloatType : THREE.HalfFloatType);
  let next = target(floats ? THREE.FloatType : THREE.HalfFloatType);
  [sum, next].forEach((t) => { t.texture.minFilter = t.texture.magFilter = THREE.NearestFilter; });

  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  screen.frustumCulled = false;
  const mix = quad(`varying vec2 vUv; uniform sampler2D a, b; uniform float w; void main() {
    vec4 o = texture2D(a, vUv);
    vec4 s = texture2D(b, vUv);
    // One invalid pixel would otherwise stay in the average for good.
    if (!(s.r >= 0.0 && s.g >= 0.0 && s.b >= 0.0 && s.a >= 0.0)) s = w < 1.0 ? o : vec4(0.0);
    s = min(s, vec4(24.0));
    gl_FragColor = w < 1.0 ? mix(o, s, w) : s;
  }`, { a: { value: null }, b: { value: null }, w: { value: 1 } });
  // Khronos PBR Neutral keeps pale skin and copper true to their colours.
  const show = quad(`
    varying vec2 vUv; uniform sampler2D a;
    vec3 neutral(vec3 c) {
      float x = min(c.r, min(c.g, c.b));
      float o = x < 0.08 ? x - 6.25 * x * x : 0.04;
      c -= o;
      float p = max(c.r, max(c.g, c.b));
      if (p < 0.76) return c;
      float d = 0.24;
      float n = 1.0 - d * d / (p + d - 0.76);
      c *= n / p;
      return mix(c, vec3(n), 1.0 - 1.0 / (0.15 * (p - n) + 1.0));
    }
    float noise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
    void main() {
      vec4 t = texture2D(a, vUv);
      if (t.a < 0.0005) { gl_FragColor = vec4(0.0); return; }
      vec3 c = neutral(max(t.rgb / t.a, 0.0));
      c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      c += (noise(gl_FragCoord.xy) - 0.5) / 255.0;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0) * t.a, t.a);
    }`, { a: { value: null } });

  const pass = (material, to) => {
    screen.material = material;
    renderer.setRenderTarget(to);
    renderer.render(screen, flat);
  };

  const view = { target: new THREE.Vector3(), reach: 60, shift: [0, 0] };
  const keyDir = new THREE.Vector3(-0.62, 0.95, 0.5).normalize();
  const side = new THREE.Vector3().crossVectors(keyDir, new THREE.Vector3(0, 1, 0)).normalize();
  const over = new THREE.Vector3().crossVectors(side, keyDir);
  const v = new THREE.Vector3();
  let W = 1;
  let H = 1;
  let n = 0;
  // Weak devices: the moving picture is drawn smaller and enlarged, and sharpens at rest.
  const STEPS = [1, 0.75, 0.55, 0.4];
  let step = 0;
  let scale = 1;
  let samples = REST_SAMPLES;
  let movedAt = 0;
  let lastMove = 0;
  let wasMoving = false;
  let typical = 16;
  let counted = 0;
  const setScale = (s) => {
    scale = s;
    [frame, sum, next].forEach((t) => t.setSize(Math.max(1, Math.round(W * s)), Math.max(1, Math.round(H * s))));
    n = 0;
  };

  function aim(l, dir) {
    const d = view.reach * 2.2;
    l.position.copy(view.target).addScaledVector(dir, d);
    l.target.position.copy(view.target);
    const c = l.shadow.camera;
    if (c.right !== view.reach) {
      c.left = c.bottom = -view.reach;
      c.right = c.top = view.reach;
      c.near = 1;
      c.far = d * 2.2;
      c.updateProjectionMatrix();
      l.shadow.normalBias = view.reach * 0.0011;
    }
  }

  return {
    renderer,
    scene,
    camera,
    view,
    get resting() { return n >= samples; },
    get pace() { return { step, typical, samples }; },
    resize(w, h, ratio) {
      const r = Math.min(ratio, Math.sqrt(maxPixels / (w * h)));
      renderer.setPixelRatio(r);
      renderer.setSize(w, h, false);
      W = Math.round(w * r);
      H = Math.round(h * r);
      setScale(1);
    },
    // moving: start again from one plain frame. Otherwise add one more sample.
    draw(moving) {
      const t = performance.now();
      if (moving) {
        const gap = t - lastMove;
        lastMove = movedAt = t;
        // Only frames that follow each other count, not the pause between two moves.
        if (wasMoving && gap < 1500) {
          typical += (gap - typical) * 0.2;
          if (++counted > 8) {
            const was = step;
            if (typical > 34 && step < STEPS.length - 1) step++;
            else if (typical < 18 && step > 0 && counted > 240) step--;
            if (step !== was) counted = 0;
          }
        }
        // A slow device gets fewer light samples at rest, so it stays responsive.
        samples = [REST_SAMPLES, 40, 20, 10][step];
        if (scale !== STEPS[step]) setScale(STEPS[step]);
        n = 0;
        wasMoving = true;
      } else if (scale < 1) {
        wasMoving = false;
        if (t - movedAt < 140) return;
        setScale(1);
      }
      if (!moving) wasMoving = false;
      if (n >= samples) return;
      const i = n;
      let jx = 0;
      let jy = 0;
      if (i === 0) {
        aim(key, keyDir);
        key.intensity = KEY;
        dome.intensity = 0;
        dome.castShadow = false;
        sky.intensity = DOME / 2;
      } else {
        const a = halton(i, 2) * Math.PI * 2;
        const r = Math.sqrt(halton(i, 3)) * 0.17;
        aim(key, v.copy(keyDir).addScaledVector(side, Math.cos(a) * r).addScaledVector(over, Math.sin(a) * r).normalize());
        const y = halton(i, 5);
        const b = halton(i, 7) * Math.PI * 2;
        const s = Math.sqrt(1 - y * y);
        aim(dome, v.set(Math.cos(b) * s, Math.max(0.02, y), Math.sin(b) * s).normalize());
        dome.castShadow = true;
        dome.intensity = DOME;
        sky.intensity = 0;
        jx = halton(i, 11) - 0.5;
        jy = halton(i, 13) - 0.5;
      }
      camera.setViewOffset(W, H, -view.shift[0] * W + jx, view.shift[1] * H + jy, W, H);
      renderer.setRenderTarget(frame);
      renderer.clear();
      renderer.render(scene, camera);
      // The first frame counts as several, so that the light settles instead of jumping.
      const w = i === 0 ? 1 : 1 / (i + Math.max(1, 7 - i * 0.12));
      mix.uniforms.a.value = sum.texture;
      mix.uniforms.b.value = frame.texture;
      mix.uniforms.w.value = w;
      pass(mix, next);
      [sum, next] = [next, sum];
      show.uniforms.a.value = scale < 1 ? frame.texture : sum.texture;
      pass(show, null);
      n++;
    },
  };
}
