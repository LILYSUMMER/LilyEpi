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
  paper.addColorStop(0, '#fffdf4');
  paper.addColorStop(1, '#f8e6d7');
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#bb8954';
  ctx.lineWidth = 9;
  ctx.strokeRect(3, 3, w - 6, h - 6);
  ctx.lineWidth = 3;
  ctx.strokeRect(21, 21, w - 42, h - 42);
  ctx.save();
  ctx.translate(w / 2, h * .21);
  ctx.lineWidth = 4;
  for (let i = 0; i < 8; i++) {
    ctx.rotate(PI / 4);
    ctx.beginPath();
    ctx.ellipse(0, -25, 13, 26, 0, 0, tau);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#30131b';
  ctx.textAlign = 'center';
  ctx.font = '166px "Times New Roman", "Liberation Serif", serif';
  ctx.fillText('ÉCLOS', w / 2, h * .63, w * .83);
  ctx.fillStyle = '#784331';
  ctx.font = '29px sans-serif';
  ctx.fillText('E A U   D E   P A R F U M', w / 2, h * .823);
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
  const plaque = add(new THREE.BoxGeometry(.57, .474, .008), new THREE.MeshStandardMaterial({
    map: paint(640, 532, stationery), roughness: .72, color: 0xf6f1ed,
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

// A single piece of silk, mapped from the throat to the scalloped edge.
// The fibres fan out with the surface, including when it folds into a bud.
function fibres(ctx, w, h) {
  ctx.fillStyle = '#fffafa';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 67; i++) {
    const x = w * i / 66;
    ctx.strokeStyle = i % 5 ? '#b43c650d' : '#b63c6222';
    ctx.lineWidth = i % 5 ? 1 : 3;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + 9 * sin(i), h * .32, x - 7, h * .65, w * .2 + x * .6, h);
    ctx.stroke();
  }
}

// Number, spread, lift, half-width. Wide guard petals turn outwards first,
// followed by an upright, tightly pleated centre.
const guards = [[7, 1, .18, .56], [8, .86, .39, .52], [8, .70, .53, .43]];
const heart = [[8, .54, .58, .35], [8, .41, .61, .28], [7, .27, .6, .205], [5, .14, .58, .14]];
function petals(random, whorls, blush) {
  const points = [], folded = [], colors = [], indices = [], uv = [];
  const loose = !whorls, inner = whorls === heart;
  const U = 14, V = 8;
  (whorls ?? [[1, 1, .24, .49]]).forEach(([count, radius, height, width], layer) => {
    for (let p = 0; p < count; p++) {
      const start = points.length / 3;
      const angle = loose ? 0 : (p + random() * .32) * tau / count + layer * 2.4;
      const twist = -.19 + random() * .61;
      const extent = radius * (.88 + random() * .22);
      const rise = height + (random() - .5) * (inner ? .19 : .29);
      const tilt = (random() - .5) * .67, phase = random() * tau;
      const light = blush * .6 + random() * .4;
      const foot = new THREE.Color(loose ? 0xc52255 : 0x56051d);
      const middle = new THREE.Color(0xbf1144).lerp(new THREE.Color(0xff8596), light ** 2);
      const lip = new THREE.Color(0xff7793).lerp(new THREE.Color(0xffe4d2), light);
      for (let v = 0; v <= V; v++) {
        const t = sin(v / V * PI / 2);
        const arc = angle + twist * t;
        for (let u = 0; u <= U; u++) {
          const theta = (u / U - .5) * PI, s = sin(theta);
          const edge = sin(7 * s + phase) + .56 * cos(13 * s - t * 3 + angle);
          const tip = t * (.68 + .32 * cos(theta) + t * t * (.039 * edge - .042 * Math.exp(-26 * s * s)));
          const span = width * s * (.05 + .95 * sin(t * 1.97) ** .86);
          const bow = sin(tip * PI);
          const r = extent * tip + (inner ? .122 : .07) * bow - .16 * s * s * t * width;
          // Cup the sides and turn the very last fold back over the edge.
          const fold = .31 * s * s + tilt * s + (inner ? .15 : .078) * edge;
          const z = rise * tip + width * (t * fold - .38 * bow - .068 * t ** 9);
          points.push(r * cos(arc) - span * sin(arc), r * sin(arc) + span * cos(arc), z);
          uv.push(u / U, t);
          if (!loose) {
            const bud = extent * (.30 * bow + .14 * tip);
            folded.push(bud * cos(arc) - .54 * span * sin(arc),
              bud * sin(arc) + .54 * span * cos(arc), tip * (.78 + .12 * rise) + z * .22);
          }
          const color = foot.clone().lerp(middle, smooth(t, .17, .82))
            .lerp(lip, smooth(t, .69, 1) * (.82 + .13 * sin(phase + 4 * s)))
            .multiplyScalar(.86 + .12 * edge + .17 * s * s + .42 * smooth(t, .965, 1));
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
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// Leave the tips just proud of the innermost folds, so a few tiny flecks
// of pollen catch the key light as the corolla turns.
function stamens(flowers) {
  const filament = new THREE.LatheGeometry([
    [.004, 0], [.005, .17], [.019, .19], [.016, .216], [0, .229],
  ].map(([r, y]) => new THREE.Vector2(r, y)), 5);
  const gold = new THREE.MeshStandardMaterial({
    color: 0xffb654, emissive: 0x873b08, roughness: .35, metalness: .49,
  });
  const stem = new THREE.Object3D();
  for (const { bloom } of flowers) {
    const cluster = new THREE.InstancedMesh(filament, gold, 18);
    for (let i = 0; i < cluster.count; i++) {
      const angle = 2.4 * i, radius = .024 * Math.sqrt(i);
      stem.position.set(radius * cos(angle), radius * sin(angle), 0);
      stem.rotation.set(PI / 2, 0, .18 * sin(angle));
      stem.scale.y = .92 + .16 * cos(1.7 * i);
      stem.updateMatrix();
      cluster.setMatrixAt(i, stem.matrix);
    }
    cluster.position.z = .423;
    bloom.add(cluster);
  }
}

const period = 5.05;

// Render the whole spray, from the diffuse vapour to the pin-sharp flares,
// in one draw. Expand each quad in eye space so it works from either XR eye.
function atomizer(root, random) {
  const path = new THREE.CatmullRomCurve3([
    [.31, .768, .19], [.77, .87, .41], [1.12, .58, .26],
    [.83, .24, .42], [.12, .50, -.56], [-.61, .65, -.47],
    [-1.16, .28, .1], [-.92, -.31, .57], [-.37, -.58, .79],
    [.42, -.70, .77], [1.08, -.34, .34], [.99, .07, -.1],
  ].map(p => new THREE.Vector3(...p)));
  const glints = [[-.31, .88, .13], [.206, .576, .086], [-.52, .262, .346],
    [.57, .233, .283], [-.4, -.899, .26], [.37, -.955, .2]];
  const count = 472;
  const spray = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.ShaderMaterial({
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    vertexShader: `
      varying vec2 offset;
      varying float sparkle;
      void main() {
        offset = 2.0 * position.xy;
        sparkle = instanceMatrix[1].y;
        vec4 centre = modelViewMatrix * instanceMatrix[3];
        centre.xy += position.xy * instanceMatrix[0].x * length(modelViewMatrix[0].xyz);
        gl_Position = projectionMatrix * centre;
      }`,
    fragmentShader: `
      varying vec2 offset;
      varying float sparkle;
      void main() {
        float r = max(0.0, 1.0 - length(offset));
        float rays = pow(max(0.0, 1.0 - min(abs(offset.x), abs(offset.y))), 48.0);
        float light = mix(.029 * r*r, .34 * r*r*r + pow(r, 12.0) + rays * r*r, sparkle);
        gl_FragColor = vec4(1.0, .84, .62, light);
      }`,
  }), count + glints.length);
  spray.renderOrder = 5;
  spray.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  spray.frustumCulled = false;
  root.add(spray);
  const droplets = Array.from({ length: count }, (_, i) => {
    const u = i / count;
    return { centre: path.getPoint(u), phase: random() * tau, start: .28 + u * 2.28,
      size: i % 7 ? .044 + random() ** 5 * .16 : .34, scatter: random() * Math.min(.24, u * 2) };
  });
  const matrix = new THREE.Matrix4();
  function light(i, x, y, z, diameter, sparkle) {
    matrix.makeScale(diameter, sparkle, 1).setPosition(x, y, z);
    spray.setMatrixAt(i, matrix);
  }
  return t => {
    droplets.forEach(({ centre, phase, start, size, scatter }, i) => {
      const age = (t - start + period) % period;
      const angle = phase + age * 1.6;
      const spread = scatter * (.37 + age * .79);
      const fade = smooth(age, 0, .11) * (1 - smooth(age, .38, 1.89));
      const shimmer = i % 7 ? .61 + .39 * sin(angle * 4) : 1;
      light(i, centre.x + spread * sin(phase), centre.y + spread * cos(angle) + .063 * age,
        centre.z + spread * sin(angle), size * fade * shimmer, i % 7 ? 1 : 0);
    });
    glints.forEach(([x, y, z], i) => {
      light(count + i, x, y, z, .39 * Math.max(0, cos(2.4 * t - i * 2.37)) ** 8, 1);
    });
    spray.instanceMatrix.needsUpdate = true;
  };
}

function petalSweep(root, random, silk) {
  const loose = new THREE.InstancedMesh(petals(random, null, .55), silk, 22);
  loose.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  loose.frustumCulled = false;
  root.add(loose);
  // An updraft carries the nearest petals across the heel, then lifts them
  // around the right shoulder. The lighter ones drift down behind the arc.
  const arc = new THREE.CatmullRomCurve3([
    [-.42, .88, -.66], [-1.03, .59, -.21], [-1.07, -.25, .48],
    [-.71, -.71, .75], [.06, -.8, .86], [.81, -.64, .77],
    [1.07, -.11, .48], [1.01, .66, .17], [.25, 1.09, -.38],
  ].map(p => new THREE.Vector3(...p)));
  const drift = Array.from({ length: loose.count }, (_, i) => ({
    phase: (i + random() * .61) / 11, size: .12 + random() * .18, depth: random() - .5,
  }));
  const dummy = new THREE.Object3D();
  return t => {
    loose.visible = t > .84;
    drift.forEach(({ phase, size, depth }, i) => {
      const near = i < 11, life = (phase + t * (near ? .14 : .092)) % 1;
      const a = tau * life + phase * 21;
      if (near) {
        arc.getPoint(life, dummy.position);
        dummy.position.z += depth * .29;
        dummy.position.y += .068 * sin(a * 2);
      } else {
        dummy.position.set((i % 2 ? -1 : 1) * (.91 + .28 * sin(a)), 1.31 - life * 2.3, depth - .17);
      }
      const scale = size * smooth(t, .84 + phase, 2.36 + phase) * smooth(Math.min(life, 1 - life), 0, .125);
      dummy.rotation.set(a * 1.5, a * .72, near ? .64 * sin(a) : a);
      dummy.scale.setScalar(scale * (near ? 1 : .57));
      dummy.updateMatrix();
      loose.setMatrixAt(i, dummy.matrix);
    });
    loose.instanceMatrix.needsUpdate = true;
  };
}

export function createModel() {
  const root = new THREE.Group(), hit = [];
  const press = flacon(root, hit);
  let seed = 417;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const silk = new THREE.MeshStandardMaterial({
    map: paint(256, 256, fibres), vertexColors: true, side: THREE.DoubleSide,
    roughness: .76, emissive: 0x360416, envMapIntensity: .39,
  });
  // The perfume sits in a diagonal bank of blooms. Anchor each by its
  // throat, burying the guards behind the glass and tilting the last one up.
  const flowers = [
    [.57, .359, -.47, .695, .59, .43, -.30, .94],
    [-.607, -.175, -.394, .73, 1.37, -.56, -.51, .39],
    [.614, -.708, .115, .55, 2.12, .22, -1.15, .71],
  ].map(([x, y, z, size, start, yaw, pitch, blush]) => {
    const bloom = new THREE.Group();
    bloom.position.set(x, y, z);
    root.add(bloom);
    const layers = [guards, heart].map(rows => new THREE.Mesh(petals(random, rows, blush), silk));
    bloom.add(...layers);
    return { bloom, layers, size, y, start, yaw, pitch };
  });
  stamens(flowers);
  const spray = atomizer(root, random);
  const sweep = petalSweep(root, random, silk);
  function update(t) {
    root.rotation.y = .16 * sin(t * .59 + .78);
    const pulse = t % period;
    press.position.y = -.049 * (smooth(pulse, .11, .32) - smooth(pulse, .45, .76));
    for (const { bloom, layers, start, size, y, yaw, pitch } of flowers) {
      const age = t - start;
      bloom.visible = age > 0;
      bloom.scale.setScalar(size * smooth(age, 0, .94));
      bloom.rotation.set(pitch + .058 * sin(t * .91 + y), yaw + .07 * sin(age), .48 * smooth(age, 0, 1.74));
      bloom.position.y = y + .02 * sin(t * .83 + start);
      layers.forEach((mesh, i) => {
        const opening = age - i * .35;
        const flutter = .5 + .5 * cos(tau * opening / period);
        mesh.morphTargetInfluences[0] = 1 - smooth(opening, .18, 1.73) * (1 - .125 * flutter ** 3);
        mesh.rotation.z = .105 * sin(opening * 1.33 + i);
      });
    }
    spray(t);
    sweep(t);
  }
  update(0);
  return { root, update, hit };
}
