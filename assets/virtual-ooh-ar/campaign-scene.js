import * as THREE from 'three';
import { lightCues } from './lighting.js';
import { pavement, waterLight } from './street-light.js';

// Connected to the same clock in the hero, phone preview, camera and WebXR.
// Only the selected model's geometry, procedural maps and animation are built.
const shots = {
  tide:     { load: () => import('./models/tide.js'),    width: 5.25, tilt: -.06 },
  zest:     { load: () => import('./models/zest.js'),     width: 2.52, tilt: .11 },
  bloom:    { load: () => import('./models/bloom.js'),    width: 2.59, tilt: .07 },
  runway:   { load: () => import('./models/runway.js'),   width: 2.6, tilt: .12 },
  woongdee: { load: () => import('./models/woongdee.js'), width: 2.4, tilt: .06 },
};

export function seeded(seed) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function glowTexture(rgb) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, `rgba(${rgb},1)`);
  grd.addColorStop(.4, `rgba(${rgb},.45)`);
  grd.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// An invisible HDR light rig. Three prefilters it once, so glass, polished
// metal and satin leather reflect the same long windows at different roughnesses.
export function lightStudio(scene, video) {
  const w = 256, h = 128;
  const pixels = new Uint16Array(w * h * 4);
  const half = THREE.DataUtils.toHalfFloat;
  const rand = seeded(33);
  const blocks = Array.from({length: 56}, () => .5 + .23 * rand());
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w, v = y / h;
      const tower = blocks[Math.floor(u * blocks.length)];
      let light = v > tower ? .65 + .52 * (1 - v) : v < .38 ? .16 : .046;
      if (v > .4 && v < tower && y % 5 === 1 && rand() > .56) light = 1.8;
      if (v > .36 && v < .81 && (x % 81 < 6 || x % 81 === 9)) light = 4;
      if (v > .59 && v < .84 && u > .82 && u < .93) light = 6;
      if (v > .74 && v < .91 && u > .31 && u < .6) light = 2.5;
      const i = 4 * (y * w + x);
      pixels[i] = half(light * (v > tower ? .81 : 1.06));
      pixels[i + 1] = half(light * .93);
      pixels[i + 2] = half(light * (v > tower ? 1.12 : .84));
      pixels[i + 3] = half(1);
    }
  }
  const hdr = new THREE.DataTexture(pixels, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  hdr.needsUpdate = true;
  scene.environment = hdr;
  const sky = new THREE.HemisphereLight(0xe9f5ff, 0xffe1ca, 1.19);
  const key = new THREE.DirectionalLight(0xfff6e7, 2.24);
  key.position.set(-3, 5, 4);
  const rim = new THREE.DirectionalLight(0xc6ebff, 1.55);
  rim.position.set(3, 2, -4);
  scene.add(key, sky, rim);
  return { cue: lightCues(key, rim, sky, video), dispose() {
    scene.remove(key, sky, rim);
    scene.environment = null;
    hdr.dispose();
  }};
}

function dropResources(root, textures) {
  const surfaces = new Set(), meshes = new Set();
  root.traverse(node => {
    if (node.geometry) meshes.add(node.geometry);
    if (node.isInstancedMesh) node.dispose();
    if (node.material) [node.material].flat().forEach(mat => surfaces.add(mat));
  });
  for (const mat of surfaces) {
    for (const value of Object.values(mat)) if (value?.isTexture) textures.add(value);
    mat.dispose();
  }
  meshes.forEach(g => g.dispose());
  textures.forEach(tex => tex.dispose());
}

export function buildCampaign(kind, {camera, studio, height = 0, grow, physical, onLoad, onError}) {
  const shot = shots[kind];
  const root = new THREE.Group(), frame = new THREE.Group(), turntable = new THREE.Group();
  root.add(frame);
  frame.add(turntable);
  root.visible = false;
  const textures = new Set(), maps = new Map(), pending = [];
  let model, street, loaded = false, disposed = false;
  let start = null, ready = false, bearing = null, magnification = 1;

  function load(name) {
    if (maps.has(name)) return maps.get(name);
    let texture;
    pending.push(new Promise((resolve, reject) => {
      texture = new THREE.TextureLoader().load(`/assets/virtual-ooh-ar/models/${name}.webp`, resolve, undefined, reject);
      textures.add(texture);
    }));
    maps.set(name, texture);
    return texture;
  }

  shot.load().then(async module => {
    if (disposed) return;
    model = module.createModel({load, random:seeded(126)});
    turntable.add(model.root);
    // Street stays put when a visitor spins the product.
    street = kind === 'tide' ? waterLight(!grow && !physical, load('ocean')) : pavement(kind, physical);
    if (street) frame.add(street.root);
    await Promise.all(pending);
    if (disposed) return;
    loaded = true;
    onLoad?.();
  }).catch(error => {
    if (!disposed) onError?.(kind, error);
  });

  function update(t, eye) {
    root.visible = loaded && start !== null && !disposed;
    if (!root.visible) {
      if (start !== null && t - start < 5) start = t;
      return;
    }
    const age = Math.max(0, t - start);
    if (!physical) {
      const horizontal = Math.hypot(eye.x, eye.z);
      const elevation = height - eye.y;
      const distance = Math.hypot(horizontal, elevation);
      const field = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const span = distance * field;
      // The near end of the catwalk reaches 2.2 units towards the camera.
      // Reserve the bottom fifth of a phone for the live controls, accounting
      // for perspective enlargement as the runway approaches the lens.
      const runwayLimit = .28 / (1.3 + .28 * 2.2 * field);
      const heightLimit = kind === 'runway' ? (grow ? runwayLimit : .268)
        : grow && camera.aspect > 1 ? .265 : kind === 'tide' ? .273 : .32;
      const fit = span * Math.min(camera.aspect * (grow ? .815 : .88) / shot.width, heightLimit);
      // Never bill-board toward the viewer as they move past a GPS anchor.
      if (!bearing) bearing = [Math.atan2(elevation, horizontal), Math.atan2(eye.x, eye.z)];
      frame.rotation.set(bearing[0] + shot.tilt, bearing[1], 0, 'YXZ');
      frame.position.y = height;
      frame.scale.setScalar((grow ? Math.min(fit, 19 / shot.width) : fit) * magnification);
    }
    model.update(age, turntable.rotation.y);
    street?.update(age, turntable.rotation.y, camera);
    studio?.cue(kind, age);
    ready = age > .7;
  }

  return {
    root, update,
    get hit() { return model?.hit ?? []; },
    center: target => frame.getWorldPosition(target),
    ready: () => ready && loaded,
    show(t) { start = t; ready = false; bearing = null; },
    view(yaw, size = 1) { turntable.rotation.y = yaw; magnification = size; },
    dispose() {
      disposed = true;
      root.removeFromParent();
      dropResources(root, textures);
    },
  };
}
