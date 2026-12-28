import * as THREE from 'three';
import { effects, ramp } from './campaign-effects.js';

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

// Coordinates in the 1024 × 576 art direction grid, independent of texture resolution.
const artwork = {
  tide:  { cx: 564, cy: 271, w: 878, h: 395, glow: '42,175,255', seed: 7 },
  zest:  { cx: 531, cy: 235, w: 613, h: 470, glow: '255,167,40', seed: 13 },
  bloom: { cx: 520, cy: 286, w: 280, h: 456, glow: '255,197,163', seed: 29 },
  runway: { cx: 514, cy: 260, w: 414, h: 402, glow: '255,200,105', seed: 41 },
  woongdee: { cx: 545, cy: 207, w: 398, h: 380, glow: '130,220,255', seed: 51 },
};

// A curved, subdivided surface lets the fins, tail and spray move independently.
// Deform in object space so depth tests, the occluded silhouette and taps all agree.
function animatedSurface(kind, art) {
  const geometry = new THREE.PlaneGeometry(1024, 576, 52, 30);
  geometry.translate(512 - art.cx, art.cy - 288, 0);
  const pos = geometry.attributes.position;
  const base = pos.clone();
  const light = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
  geometry.setAttribute('color', light);
  const { sin, cos, abs, exp } = Math;
  const smooth = THREE.MathUtils.smoothstep;

  return {
    geometry,
    animate(t) {
      const sweep = ((t * 0.23) % 1) * 1000 - 480;
      for (let i = 0; i < pos.count; i++) {
        const x = base.getX(i);
        const y = base.getY(i);
        let shine;
        if (kind === 'tide') {
          const phase = t * 1.75 - x * 0.008;
          const tail = smooth(x, -100, 435);
          const fin = smooth(-y, 8, 196) * (1 - tail);
          const wave = (5 + 46 * tail) * sin(phase);
          pos.setXYZ(i, x + 13 * fin * cos(phase) - 7 * tail * sin(phase * 2),
            y + wave + 14 * fin * sin(phase + 1), 29 * tail * cos(phase) + 44 * fin);
          shine = 0.16 * sin(2 * phase + y * 0.038) ** 8;
        } else if (kind === 'zest') {
          shine = 0.43 * exp(-(((x - y * 0.34 - sweep) / 32) ** 2));
        } else if (kind === 'woongdee') {
          const breath = (1 - smooth(abs(y), 48, 180)) * sin(t * 2);
          pos.setXYZ(i, x * (1 + .014 * breath), y + 4 * breath, 0);
          shine = 0;
        } else {
          pos.setZ(i, 28 * (1 - Math.min(1, (x / 138) ** 2)));
          shine = 0.7 * exp(-(((x + y * 0.22 - sweep) / 28) ** 2));
        }
        light.setXYZ(i, 1 + shine, 1 + shine, 1 + shine);
      }
      pos.needsUpdate = light.needsUpdate = true;
    },
  };
}

// One small procedural texture per scene. Foreground petals roll edge-on, droplets
// catch a white specular highlight and points of sea spray have a soft blue halo.
function particleMap(kind) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const g = canvas.getContext('2d');
  if (kind === 'bloom') {
    const fill = g.createLinearGradient(15, 20, 78, 78);
    ['#bb284a', '#ff8192', '#ffdbcb', '#ed6071'].forEach((color, i) => fill.addColorStop(i / 3, color));
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(12, 76);
    g.bezierCurveTo(8, 23, 48, 4, 66, 20);
    g.bezierCurveTo(90, 6, 101, 59, 60, 66);
    g.quadraticCurveTo(36, 66, 12, 76);
    g.fill();
  } else {
    const fill = g.createRadialGradient(42, 38, 1, 48, 48, 47);
    const colors = kind === 'zest'
      ? ['#fffedb', '#ffb628', '#f27800', '#ffe390', '#ff861400']
      : ['#fff', '#cdfaff', '#50dbff99', '#24aaff30', '#19aaff00'];
    colors.forEach((color, i) => fill.addColorStop(i / 4, color));
    g.fillStyle = fill;
    g.fillRect(0, 0, 96, 96);
    g.fillStyle = '#fff';
    g.beginPath();
    g.ellipse(32, 26, 13, 6, -0.75, 0, Math.PI * 2);
    g.fill();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function buildCampaign(kind, { grow, ghost, sky, camera, height, skyPatch, onError, onLoad }) {
  const art = artwork[kind];
  const rand = seeded(art.seed);
  const root = new THREE.Group();
  const anchor = new THREE.Group();
  const subject = new THREE.Group();
  root.add(anchor);
  anchor.add(subject);
  const surface = animatedSurface(kind, art);
  const shared = { transparent: true, depthWrite: false, toneMapped: false };
  let pending = 0;
  function load(name) {
    pending++;
    const texture = new THREE.TextureLoader().load(`/assets/campaigns/${name}.webp`, () => {
      if (--pending === 0) onLoad?.();
    }, undefined, () => onError(kind));
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }
  const map = load(kind === 'zest' ? 'can' : `${kind}-subject`);
  const material = new THREE.MeshBasicMaterial({ ...shared, map, vertexColors: true });
  const hero = new THREE.Mesh(surface.geometry, material);
  subject.add(hero);
  if (sky) skyPatch(material, sky, 'fade');
  const hidden = ghost && new THREE.MeshBasicMaterial({ ...shared, map, depthFunc: THREE.GreaterDepth });
  if (hidden) {
    const shade = new THREE.Mesh(surface.geometry, hidden);
    shade.renderOrder = 10;
    subject.add(shade);
    if (sky) skyPatch(hidden, sky, 'ghost');
  }

  // Layers fixed to the product must rotate with it; loose debris faces the lens.
  function sprite(texture, order, blending = THREE.NormalBlending, parent = anchor) {
    const options = { ...shared, map: texture, blending };
    const plane = parent === subject
      ? new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(options))
      : new THREE.Sprite(new THREE.SpriteMaterial(options));
    plane.renderOrder = order;
    parent.add(plane);
    if (sky) skyPatch(plane.material, sky, 'fade');
    return plane;
  }
  const glow = glowTexture(art.glow);
  const effect = effects[kind]({ sprite, load, subject, map, glow, rand });
  const aura = sprite(glow, -2, THREE.AdditiveBlending, subject);
  aura.position.z = -50;
  aura.scale.set(art.w * 1.6, art.h * 1.45, 1);

  const texture = particleMap(kind);
  const petals = kind === 'bloom';
  const ocean = kind === 'tide';
  const particles = Array.from({ length: petals ? 30 : ocean ? 46 : kind === 'zest' ? 52 : 0 }, (_, i) => ({
      sprite: sprite(texture, 1, ocean ? THREE.AdditiveBlending : THREE.NormalBlending),
      phase: rand(), side: i % 2 ? 1 : -1, speed: rand(), depth: rand(), radius: rand(),
      size: petals ? 18 + rand() * 36 : 3 + rand() ** 2 * 13,
  }));

  function scatter(t, fade) {
    for (const { sprite, side, phase, speed, depth, radius, size } of particles) {
      const rate = petals ? 0.09 : ocean ? 0.19 : 0.46;
      const life = (phase + t * rate * (0.8 + speed * 0.6)) % 1;
      const angle = life * Math.PI;
      const pulse = Math.sin(angle);
      const z = (depth - 0.5) * 255;
      sprite.renderOrder = z > 0 ? 1 : -1;
      sprite.material.opacity = fade * Math.min(1, pulse * 3);
      if (petals) {
        const a = t * (0.4 + speed * 0.5) + phase * 18;
        const orbit = (180 + radius * 218) * Math.sin(a);
        const front = Math.cos(a) > 0;
        sprite.renderOrder = front ? 1 : -1;
        sprite.position.set(orbit, 306 - life * 612 + 28 * Math.sin(2 * a), Math.cos(a) * 150);
        sprite.material.rotation = a * 1.7;
        sprite.scale.set(size, size * (0.12 + 0.88 * Math.abs(Math.cos(a * 2.3))), 1);
      } else if (ocean) {
        sprite.position.set(-450 + life * 1010, side * (48 + radius * 148)
          + 68 - life * 128 + 24 * Math.sin(angle * 3 + speed * 7), z);
        sprite.scale.setScalar(size * (0.76 + 0.35 * Math.cos(4 * t + 40 * phase)));
      } else {
        sprite.position.set(side * (87 + life * (155 + radius * 187)),
          -82 + (136 + speed * 247) * pulse - life * 145, z);
        sprite.material.rotation = -side * (0.4 + 0.7 * angle);
        sprite.scale.set(size, size * (1 + 0.8 * (1 - pulse)), 1);
      }
    }
  }

  let start = null;
  let ready = false;
  function update(t, eye) {
    // Delay the clock for slow image decodes, except for a deliberate seek to
    // the still frame in the reduced-motion preview.
    if (pending && start !== null && t - start < 5) start = t;
    root.visible = start !== null && pending === 0;
    if (!root.visible) return;
    const age = Math.max(0, t - start);
    const horizontal = Math.hypot(eye.x, eye.z);
    const elevation = height - eye.y;
    const distance = Math.hypot(horizontal, elevation);
    const visibleHeight = camera.isOrthographicCamera ? camera.top - camera.bottom
      : 2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    // Fit the visible pixels, not the transparent artboard. In AR, cap growth
    // so the subject still recedes naturally at the far end of the street.
    const fit = visibleHeight * Math.min(camera.aspect * 0.85 / (petals ? 480 : art.w), 0.7 / art.h);
    const scale = grow ? Math.min(fit, (ocean ? 16 : petals ? 9 : 13) / art.w * THREE.MathUtils.clamp(horizontal / 30, 1, 4)) : fit;
    anchor.position.y = height;
    anchor.rotation.set(Math.atan2(elevation, horizontal), Math.atan2(eye.x, eye.z), 0, 'YXZ');
    anchor.scale.setScalar(scale);
    subject.position.set(ocean ? -20 * Math.sin(age * 0.7) : 4 * Math.cos(age),
      (ocean ? 15 : 10) * Math.sin(age * 1.5), 0);
    subject.rotation.z = (ocean ? 0.036 : kind === 'zest' ? 0.079 : 0.018) * Math.sin(age * 1.4);
    subject.rotation.y = (ocean ? 0.08 : 0.15) * Math.cos(age * 0.8);
    subject.scale.setScalar(1 + 0.022 * Math.sin(age * 1.1));
    const enter = effect(age, subject);
    ready = enter > 0.85;
    material.opacity = enter;
    if (hidden) hidden.opacity = enter * 0.24;
    aura.material.opacity = enter * (0.33 + 0.08 * Math.sin(age * 2));
    surface.animate(age);
    scatter(age, ramp(age, ocean ? .55 : .97, .52));
  }

  return {
    root, hit: [hero], update,
    center: (target) => subject.getWorldPosition(target),
    ready: () => ready,
    show(t) { start = t; ready = false; },
    setSky(on) { if (hidden) hidden.depthFunc = on ? THREE.LessEqualDepth : THREE.GreaterDepth; },
  };
}
