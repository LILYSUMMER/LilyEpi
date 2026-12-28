import * as THREE from 'three';

const { sin, cos, PI } = Math;
const smooth = THREE.MathUtils.smoothstep;
const tau = 2 * PI;

function paint(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function stationery(ctx, w, h) {
  const paper = ctx.createLinearGradient(0, 0, w, h);
  paper.addColorStop(0, '#fff7eb');
  paper.addColorStop(1, '#f4d7c9');
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#bb8954';
  ctx.lineWidth = 5;
  ctx.strokeRect(3, 3, w - 6, h - 6);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(15, 15, w - 30, h - 30);
  ctx.fillStyle = '#321c1c';
  ctx.textAlign = 'center';
  ctx.font = '154px "Times New Roman", "Liberation Serif", serif';
  ctx.fillText('ÉCLOS', w / 2, h * .645, w * .81);
}

// Bake the transmitted light, not the reflections. The bright caustic sits just
// above the punt; the folded bands pool at the foot of each cut in the glass.
function caustics(ctx, w, h) {
  const light = ctx.createRadialGradient(w / 2, h * .9, 0, w / 2, h * .84, w * .91);
  ['#fffcea', '#ffb761', '#bc5032', '#f99c78', '#ffb699', '#d36657'].forEach((color, i) =>
    light.addColorStop([0, .055, .16, .37, .71, 1][i], color));
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, w, h);
  // Small changes of angle separate the reflected window from its image
  // on the far wall. Project them into the taper of the inner chamber.
  for (let i = 0; i < 2; i++) {
    const streak = ctx.createLinearGradient(.05 * w, .45 * h, .5 * w, .48 * h);
    for (const [p, c] of [
      [0, '#6c2318'], [.04, '#ffe9d0'], [.08, '#833016'], [.15, '#ffb98b'],
      [.21, '#782614'], [.23, '#ffe0c4'], [.27, '#a43822'], [.35, '#cb6741'],
      [.36, '#fffce4'], [.39, '#ffeed6'], [.41, '#993b26bd'], [.55, '#ffeba100'],
    ]) streak.addColorStop(p, c);
    ctx.fillStyle = streak;
    ctx.fillRect(0, 0, w / 2, h);
    const flare = ctx.createLinearGradient(.22 * w, .88 * h, .5 * w, .83 * h);
    for (const [p, c] of [
      [0, '#ffceb000'], [.32, '#ee512800'], [.40, '#ffefd7cf'], [.43, '#6d151485'],
      [.61, '#ff742000'], [.77, '#fff2cc6e'], [.8, '#f7845200'],
    ]) flare.addColorStop(p, c);
    ctx.fillStyle = flare;
    ctx.fillRect(0, 0, w / 2, h);
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  const pool = ctx.createLinearGradient(0, 0, 0, h);
  for (const [p, c] of [
    [0, '#601c10'], [.018, '#fffbe5'], [.038, '#752219cc'], [.10, '#f9895700'],
    [.9, '#ffc29600'], [.945, '#8a2813c9'], [.96, '#ffffef'], [.985, '#953e29'],
    [1, '#fff8d7'],
  ]) pool.addColorStop(p, c);
  ctx.fillStyle = pool;
  ctx.fillRect(0, 0, w, h);
}

// One continuous cut around the perimeter. Keep a perfectly flat face for
// the plaque but split each side into long, alternating brilliant facets.
const cut = [
  [-.61, 1], [.61, 1], [.67, .975], [.86, .79], [.97, .55],
  [1, .38], [1, -.38], [.97, -.55], [.86, -.79], [.67, -.975],
  [.61, -1], [-.61, -1], [-.67, -.975], [-.86, -.79], [-.97, -.55],
  [-1, -.38], [-1, .38], [-.97, .55], [-.86, .79], [-.67, .975],
];

function crystal(profile, liquid = false) {
  const positions = [], uvs = [], colors = [];
  const rings = profile.map(([y, w, d]) => cut.map(([x, z]) => [x * w, y, z * d, x]));
  const shades = [0xffebdc, 0xad5736, 0xfff8f1, 0x662b1d, 0xffab83, 0xffffff];
  function facet(a, b, c, color, opacity) {
    const tint = new THREE.Color(color);
    for (const p of [a, b, c]) {
      positions.push(p[0], p[1], p[2]);
      colors.push(tint.r, tint.g, tint.b, opacity);
      uvs.push(.5 + (p[3] ?? 0) * .5, (p[1] + .795) / 1.031);
    }
  }
  for (let j = 1; j < rings.length; j++) {
    const bottom = rings[j - 1], top = rings[j];
    for (let i = 0; i < cut.length; i++) {
      const next = (i + 1) % cut.length;
      const a = bottom[i], b = bottom[next], c = top[next], d = top[i];
      const pane = (i % 5 === 0 && top[i][1] - bottom[i][1] > .8) || liquid;
      if (pane) {
        facet(a, b, c, 0xffffff, .105);
        facet(c, d, a, 0xffffff, .105);
        continue;
      }
      // A raised apex makes the reflected strips roll across adjacent cuts.
      const mid = a.map((x, k) => (x + b[k] + c[k] + d[k]) * .25);
      mid[0] *= 1.035;
      mid[2] *= 1.035;
      const points = [a, b, c, d, a];
      for (let k = 0; k < 4; k++) {
        const tone = (i * 5 + j + k) % shades.length;
        const start = points[k], end = points[k + 1];
        // Reserve a polished, hairline bevel on the long ridges. Recess the
        // facets themselves so the narrow bands catch a different reflection.
        const ridge = (k === 3 && j === 5) || (k === 0 && (j === 2 || j === 7));
        if (ridge) {
          const inset = p => p.map((x, axis) => (x + .065 * (mid[axis] - x)) * (axis === 1 ? 1 : .995));
          const l = inset(start), r = inset(end);
          facet(start, end, l, 0xfff8eb, .9);
          facet(end, r, l, 0xfff8eb, .9);
          facet(start, l, mid, shades[tone], .69);
          facet(l, r, mid, shades[tone], .69);
          facet(r, end, mid, shades[tone], .69);
        } else {
          facet(start, end, mid, shades[tone], tone === 3 ? .74 : .53);
        }
      }
    }
  }
  for (let i = 0; i < cut.length; i++) {
    const n = (i + 1) % cut.length, last = rings.length - 1;
    facet(rings[0][n], rings[0][i], [0, profile[0][0], 0], 0xffebd6, .48);
    facet(rings[last][i], rings[last][n], [0, profile[last][0], 0], 0xfff0db, .38);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (liquid) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  else geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  geometry.computeVertexNormals();
  return geometry;
}

function flacon(root, hit) {
  const press = new THREE.Group();
  root.add(press);
  function add(geometry, material, parent = root) {
    const mesh = new THREE.Mesh(geometry, material);
    parent.add(mesh);
    hit.push(mesh);
    return mesh;
  }
  const shell = crystal([
    [-1, .372, .25], [-.987, .391, .27], [-.91, .463, .315], [-.886, .47, .322],
    [-.872, .468, .326], [.247, .61, .434], [.269, .609, .431],
    [.418, .438, .329], [.434, .406, .304], [.459, .174, .161],
  ]);
  const glass = new THREE.MeshStandardMaterial({
    vertexColors: true, transparent: true, depthWrite: false, metalness: .81,
    roughness: .068, envMapIntensity: 1.16,
  });
  const rear = glass.clone();
  rear.side = THREE.BackSide;
  rear.opacity = .98;
  add(shell, rear).renderOrder = 1;
  add(shell, glass).renderOrder = 4;
  // Cut the inside of the heavy heel as well. Its facets move in parallax
  // behind the outer wall and carry the colour of the liquid into the base.
  add(crystal([
    [-.963, .334, .198], [-.915, .411, .252], [-.812, .391, .241],
    [-.767, .339, .21], [-.756, .28, .18],
  ]), glass).renderOrder = 2;
  const map = paint(512, 512, caustics);
  const perfume = add(crystal([
    [-.795, .258, .155], [-.759, .326, .208], [-.70, .374, .231],
    [.217, .538, .351], [.233, .533, .347], [.236, .515, .332],
  ], true), new THREE.MeshStandardMaterial({
    map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: .23,
    roughness: .095, metalness: .48, transparent: true, opacity: .91, envMapIntensity: .72,
  }));
  perfume.renderOrder = 3;
  const plaque = add(new THREE.BoxGeometry(.535, .445, .008), new THREE.MeshStandardMaterial({
    map: paint(640, 532, stationery), roughness: .62, color: 0xf1e9e5,
  }));
  plaque.position.set(0, -.14, .402);
  plaque.rotation.x = Math.atan(.108 / 1.119);

  const gold = new THREE.MeshStandardMaterial({
    color: 0xffc28c, roughness: .136, metalness: .97, envMapIntensity: 1.34,
  });
  const silver = new THREE.MeshStandardMaterial({
    color: 0xffeee3, roughness: .12, metalness: .94, envMapIntensity: 1.14,
  });
  function turn(profile, material, parent) {
    return add(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 48), material, parent);
  }
  turn([
    [.191, .438], [.211, .449], [.214, .456], [.214, .48], [.208, .489],
    [.187, .49], [.183, .495], [.183, .562], [.188, .566], [.207, .57],
    [.214, .576], [.214, .584], [.208, .592], [.15, .592], [.15, .56],
  ], gold);
  turn([
    [.149, .54], [.149, .634], [.182, .637], [.203, .651], [.267, .676],
    [.319, .708], [.352, .747], [.36, .779], [.359, .785], [0, .785],
  ], gold, press);
  turn([
    [.354, .785], [.36, .792], [.359, .822], [.346, .861], [.32, .899],
    [.282, .935], [.23, .964], [.166, .986], [.092, .998], [0, 1],
  ], silver, press);
  const outlet = new THREE.Group();
  press.add(outlet);
  outlet.rotation.y = 1.01;
  outlet.position.y = .817;
  const bezel = add(new THREE.CylinderGeometry(.041, .045, .02, 32), gold, outlet);
  const bore = add(new THREE.CylinderGeometry(.021, .021, .022, 24),
    new THREE.MeshStandardMaterial({ color: 0x3c211b, metalness: .68 }), outlet);
  for (const mesh of [bezel, bore]) {
    mesh.position.z = .358;
    mesh.rotation.x = PI / 2;
  }
  return press;
}

// Individual scalloped, cupped petals share one indexed mesh per corolla.
// The second surface is the folded bud. Both normals and positions morph,
// so even a scrubbed reveal needs no per-frame vertex uploads.
function corolla(random, loose = false) {
  const points = [], folded = [], colors = [], indices = [];
  // count, root radius, lip radius, height, half width
  const whorls = loose ? [[1, 0, 1, .17, .42]] : [
    [9, .15, .99, .20, .49], [9, .14, .89, .42, .465],
    [8, .12, .73, .56, .415], [8, .09, .535, .61, .36],
    [7, .07, .373, .66, .285], [6, .04, .207, .69, .18], [4, 0, .073, .72, .125],
  ];
  const U = 14, V = 7;
  whorls.forEach(([count, base, radius, height, width], layer) => {
    for (let p = 0; p < count; p++) {
      const start = points.length / 3;
      const angle = (p + random() * .32) * tau / count + layer * 2.4;
      const twist = -.11 + random() * .48;
      const extent = radius * (.89 + random() * .23);
      const rise = height + (random() - .5) * .22;
      const blush = random();
      const foot = new THREE.Color(loose ? 0xcd5461 : 0x670e25);
      const middle = new THREE.Color(0xb02b43).lerp(new THREE.Color(0xf6746f), blush);
      const lip = new THREE.Color(0xf18c80).lerp(new THREE.Color(0xffd4bd), blush);
      for (let v = 0; v <= V; v++) {
        const t = v / V;
        const arc = angle + twist * t;
        for (let u = 0; u <= U; u++) {
          // Sample an elliptical lip more densely as it rolls around the
          // corners, with a shallow dimple between the two rounded lobes.
          const theta = (u / U - .5) * PI, s = sin(theta);
          const edge = sin(5 * s + angle) + .48 * cos(9 * s - t * 3);
          const tip = t * (.66 + .34 * cos(theta) + t * t * (.028 * edge - .048 * Math.exp(-25 * s * s)));
          const span = width * s * (.07 + .93 * sin(t * 1.79) ** .82);
          const bow = sin(tip * PI);
          const r = base + (extent - base) * tip + .118 * bow - .052 * s * s * t;
          const z = rise * tip + t * width * (.31 * s * s + .12 * s + .055 * edge) - .126 * bow;
          points.push(r * cos(arc) - span * sin(arc), r * sin(arc) + span * cos(arc), z);
          if (!loose) {
            const bud = base + extent * (.26 * bow + .14 * tip);
            folded.push(bud * cos(arc) - .54 * span * sin(arc),
              bud * sin(arc) + .54 * span * cos(arc), tip * (.78 + .12 * rise) + z * .22);
          }
          const color = foot.clone().lerp(middle, smooth(t, .05, .79))
            .lerp(lip, smooth(t, .66, 1) * (.76 - .055 * layer));
          colors.push(color.r, color.g, color.b);
          if (u && v) {
            const i = start + v * (U + 1) + u;
            indices.push(i - U - 2, i - 1, i, i - U - 2, i, i - U - 1);
          }
        }
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  if (!loose) {
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(folded, 3));
    geometry.computeVertexNormals();
    geometry.morphAttributes.position = [geometry.attributes.position];
    geometry.morphAttributes.normal = [geometry.attributes.normal];
    geometry.deleteAttribute('normal');
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function createModel() {
  const root = new THREE.Group(), hit = [];
  const press = flacon(root, hit);
  let seed = 417;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const silk = new THREE.MeshStandardMaterial({
    vertexColors: true, side: THREE.DoubleSide, roughness: .78, emissive: 0x32060a, envMapIntensity: .68,
  });
  const flowers = [
    [.89, .53, -.12, .406, .73, -.64, -.31],
    [-.91, -.045, .015, .494, 1.42, .53, -.37],
    [.844, -.646, .14, .359, 2.16, -.42, -.56],
  ].map(([x, y, z, size, start, yaw, pitch]) => {
    const mesh = new THREE.Mesh(corolla(random), silk);
    mesh.position.set(x, y, z);
    root.add(mesh);
    return { mesh, size, y, start, yaw, pitch };
  });
  const path = new THREE.CatmullRomCurve3([
    [.31, .765, .19], [.79, .84, .38], [.97, .57, .01],
    [.53, .346, -.55], [-.4, .252, -.55], [-.94, -.032, .004],
    [-.63, -.455, .55], [.27, -.61, .68], [.87, -.604, .152],
  ].map(p => new THREE.Vector3(...p)));
  const spray = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),
    new THREE.MeshBasicMaterial({ color: 0xffeed5, transparent: true, depthWrite: false, opacity: .8 }), 352);
  spray.renderOrder = 5;
  const loose = new THREE.InstancedMesh(corolla(random, true), silk, 16);
  for (const mesh of [spray, loose]) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    root.add(mesh);
  }
  const dummy = new THREE.Object3D();
  const droplets = Array.from({ length: spray.count }, (_, i) => {
    const u = i / (spray.count - 1);
    return { position: path.getPoint(u), phase: random() * tau, time: .29 + u * 1.95,
      radius: .0035 + random() ** 2 * .011, scatter: random() * Math.min(.105, u * .99) };
  });
  const petals = Array.from({ length: loose.count }, (_, i) => ({
    side: i % 2 ? -1 : 1, phase: random(), distance: .60 + .63 * random(),
    depth: random() - .55, size: .065 + random() * .115, drift: .081 + random() * .093,
  }));
  function update(t) {
    root.rotation.y = .16 * sin(t * .59 + .78);
    press.position.y = -.049 * (smooth(t, .11, .32) - smooth(t, .45, .76));
    for (const { mesh, start, size, y, yaw, pitch } of flowers) {
      const age = t - start;
      mesh.visible = age > 0;
      mesh.scale.setScalar(size * smooth(age, 0, 1.04));
      mesh.morphTargetInfluences[0] = 1 - smooth(age, .16, 1.69);
      mesh.rotation.set(pitch + .045 * sin(t * .59 + y), yaw, .38 * smooth(age, 0, 1.72) + .047 * sin(t * .53));
      mesh.position.y = y + .025 * sin(t * .83 + start);
    }
    spray.visible = t > .29 && t < 3.3;
    if (spray.visible) {
      droplets.forEach(({ position, time, phase, radius, scatter }, i) => {
        const age = t - time, angle = phase + age * 2.4;
        const spread = scatter * (.7 + age);
        dummy.position.set(position.x + spread * sin(phase), position.y + spread * cos(angle) + .06 * age,
          position.z + spread * sin(angle));
        dummy.scale.setScalar(radius * smooth(age, 0, .065) * (1 - smooth(age, .16, 1.03)));
        dummy.rotation.set(angle, phase, age);
        dummy.updateMatrix();
        spray.setMatrixAt(i, dummy.matrix);
      });
      spray.instanceMatrix.needsUpdate = true;
    }
    loose.visible = t > 1;
    petals.forEach(({ side, phase, distance, depth, size, drift }, i) => {
      const life = (phase + Math.max(t, 0) * drift) % 1;
      const a = tau * life + phase * 13;
      const scale = size * smooth(t, 1 + phase, 2.8 + phase) * smooth(Math.min(life, 1 - life), 0, .16);
      dummy.position.set(side * (distance + .17 * sin(a)), 1.23 - life * 2.42, depth + .23 * cos(a));
      dummy.rotation.set(a * 1.2, a * .69, a * 1.47);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      loose.setMatrixAt(i, dummy.matrix);
    });
    loose.instanceMatrix.needsUpdate = true;
  }
  update(0);
  return { root, update, hit };
}
