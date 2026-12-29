import * as THREE from 'three';

const { PI, sin, cos, abs, sqrt } = Math;
const { smoothstep: smooth, lerp } = THREE.MathUtils;
const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const front = vec(0, 0, 1);
const up = vec(0, 1, 0);

// Periodic, slightly warped Voronoi cells: rounded leather pebbles separated by
// fine creases. Bake the slope, not the lighting, so it catches the environment.
function pebbleGrain() {
  const size = 256, cells = 24;
  let seed = 71;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const seeds = Array.from({ length: cells * cells }, () => [random(), random()]);
  const relief = new Float32Array(size * size);
  const rgba = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = i * cells / size + .07 * sin(j * PI / 8);
      const y = j * cells / size + .06 * sin(i * PI / 16);
      const u = Math.floor(x), v = Math.floor(y);
      let near = 10, next = 10;
      for (let b = v - 1; b <= v + 1; b++) {
        for (let a = u - 1; a <= u + 1; a++) {
          const [dx, dy] = seeds[(b + cells) % cells * cells + (a + cells) % cells];
          const d = (x - a - dx) ** 2 + (y - b - dy) ** 2;
          if (d < near) { next = near; near = d; }
          else if (d < next) next = d;
        }
      }
      relief[j * size + i] = .74 * Math.tanh(6 * (sqrt(next) - sqrt(near))) - .6 * near + .1 * random();
    }
  }
  const sample = (x, y) => relief[(y + size) % size * size + (x + size) % size];
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = sample(i - 1, j) - sample(i + 1, j);
      const y = sample(i, j - 1) - sample(i, j + 1);
      const k = 127 / sqrt(1 + x * x + y * y);
      rgba.set([128 + k * x, 128 + k * y, 128 + k, 255], (j * size + i) * 4);
    }
  }
  const map = new THREE.DataTexture(rgba, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = map.needsUpdate = true;
  return map;
}

// Join parts by finish. In particular, stitches and zipper teeth have real
// profiles, but don't cost a draw call per piece.
class Batch {
  positions = [];
  colors = [];
  uv = [];
  indices = [];

  point(p, light = 1, u = p.x + .46 * p.z, v = p.y + .67 * p.z) {
    this.positions.push(p.x, p.y, p.z);
    if (light.isColor) this.colors.push(light.r, light.g, light.b);
    else this.colors.push(light, light, light);
    this.uv.push(u / .44, v / .51);
  }

  grid(cols, rows, point, flip = false) {
    const start = this.positions.length / 3;
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        point(i / cols, j / rows);
        if (i === cols || j === rows) continue;
        const a = start + j * (cols + 1) + i, b = a + cols + 1;
        if (flip) this.indices.push(a, b, a + 1, b, b + 1, a + 1);
        else this.indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }

  // Close the last ring with a single pole, avoiding collapsed quads.
  cap(count, tip, flip = false) {
    const end = this.positions.length / 3;
    this.point(tip);
    for (let i = end - count - 1; i < end - 1; i++) {
      if (flip) this.indices.push(i + 1, i, end);
      else this.indices.push(i, i + 1, end);
    }
  }

  // Sweep a round welt over the seam. Orient the frame against the panel
  // normal, including at the apex of each rolled handle.
  tube(path, steps, radius, sides = 6, axis = front) {
    let p, n, b, r;
    this.grid(sides, steps, (s, t) => {
      if (s === 0) {
        p = path(t);
        const tangent = path(Math.min(1, t + .0001)).sub(path(Math.max(0, t - .0001))).normalize();
        n = tangent.clone().cross(axis).normalize();
        b = tangent.cross(n);
        r = typeof radius === 'function' ? radius(t) : radius;
      }
      this.point(p.clone().addScaledVector(n, r * cos(2 * PI * s))
        .addScaledVector(b, r * sin(2 * PI * s)), 1, s * 2 * PI * r, t * steps * .034);
    });
  }

  stitch(path, count, radius = .002, axis = front) {
    for (let i = 0; i < count; i++) {
      const a = path((i + .10) / count), b = path((i + .84) / count);
      const mid = a.clone().lerp(b, .5);
      const across = b.clone().sub(a).cross(axis).setLength(radius);
      const k = this.positions.length / 3;
      for (const p of [a, b, mid.clone().add(across), mid.clone().addScaledVector(axis, -radius),
        mid.clone().sub(across), mid.addScaledVector(axis, radius)]) this.point(p);
      for (let j = 0; j < 4; j++) {
        const m = k + 2 + j, n = k + 2 + (j + 1) % 4;
        this.indices.push(k, n, m, k + 1, m, n);
      }
    }
  }

  mesh(parent, material) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    parent.add(mesh);
    return mesh;
  }
}

// A box gusset pinched at the top, soft pillow faces and a shallow saddle
// along the mouth. All four patterns meet at the same welt coordinates.
function panel(x, v, face = 1) {
  const edge = Math.max(0, 1 - Math.min(v, 1 - v) / .087);
  const round = 1 - sqrt(Math.max(0, 1 - edge ** 2));
  const w = 1.009 - .117 * v + .02 * sin(PI * v) - .084 * round;
  const u = abs(x);
  const y = -.974 + 1.345 * v - .038 * (1 - x * x) * v ** 3;
  const fold = Math.exp(-((1 - u) * 9 + Math.min(v, 1 - v) * 5));
  const z = .349 - .095 * v + .068 * sin(PI * v) - .097 * round
    - .043 * x * x - .057 * x ** 10 + .025 * fold * sin(28 * (v + u * .39))
    - .018 * Math.exp(-42 * u);
  return vec(w * x, y, face * z);
}

function gusset(side, v, z) {
  const p = panel(side, v);
  p.x += side * (1 - z * z) * (.039 - (.022 + v ** 2 * .109) * Math.exp(-7 * z * z));
  p.z *= z;
  return p;
}

// Reserve extra rows for the radiused corners.
function height(t) {
  if (t < .15) return .087 * (1 - cos(t * PI / .30));
  if (t > .85) return 1 - height(1 - t);
  return .087 + .826 * (t - .15) / .7;
}

function opening(y) {
  return smooth(.30 - y, 0, .2) * (.075 + .128 * smooth(.29 - y, 0, .78));
}

function shell(group, mat) {
  const frontPanels = new Batch(), leather = new Batch(), lining = new Batch();
  const piping = new Batch(), thread = new Batch();
  for (const side of [-1, 1]) {
    for (const face of [-1, 1]) {
      const batch = face > 0 ? frontPanels : leather;
      batch.grid(20, 32, (s, t) => {
        const x = side * (face > 0 ? .036 + .964 * s : s);
        const p = panel(x, height(t), face);
        const occlusion = Math.exp(-(((abs(p.x) - .397) / .106) ** 2 + ((p.y - .181) / .115) ** 2));
        batch.point(p, .98 - .46 * occlusion - .15 * s ** 10 - .21 * (1 - s) ** 20, p.x, p.y);
      }, side !== face);
      const edge = t => panel(side, height(t), face);
      piping.tube(edge, 32, .012, 7);
      thread.stitch(t => panel(.978 * side, height(.05 + .9 * t), face)
        .add(vec(0, 0, .004 * face)), 44);
      for (const end of [0, 1]) {
        piping.tube(t => panel(side * t, end, face), 19, .011);
        thread.stitch(t => panel(side * (.056 + .919 * t), end ? .985 : .015, face)
          .add(vec(0, 0, .006 * face)), 31);
      }
    }
    leather.grid(12, 32, (s, t) => {
      const z = 2 * s - 1, v = height(t);
      leather.point(gusset(side, v, z), .76 - .38 * v * (1 - z * z) ** 4, z * .3, v * 1.35);
    }, side > 0);
    for (const end of [0, 1]) {
      leather.grid(20, 12, (s, t) => {
        const z = 2 * t - 1;
        const p = panel(side * s, end);
        p.x += (gusset(side, end, z).x - panel(side, end).x) * s ** 4;
        p.z *= z;
        leather.point(p, end ? .83 - .34 * (1 - z * z) ** 6 : .54, p.x, p.z);
      }, end === (side > 0 ? 1 : 0));
      piping.tube(t => gusset(side, end, 2 * t - 1), 14, .01, 6, up);
    }
    piping.tube(t => panel(side * t, 1).setZ(0), 20, .011, 6, up);
  }
  // Bias-cut satin gathers at the top stop, with the folds fanning out as
  // they meet the carpet. Bake the warm reflected light into the ridges;
  // the silk's specular highlights still move with the viewer.
  lining.grid(40, 32, (s, t) => {
    const x = 2 * s - 1;
    const p = panel(.02, height(t));
    p.x = (.12 + opening(p.y)) * x;
    const phase = 22 * x + .85 * sin(6 * p.y + x * 4) + .47 * cos(12 * p.y - x * 3);
    const crest = .5 + .5 * cos(phase);
    p.z -= .025 + (.037 + .052 * (1 - crest) ** 2 - .015 * x * x) * sin(PI * t);
    const bounce = Math.exp(-(((p.y + .395) / .224) ** 2 + (p.x / .16) ** 2));
    const glow = (.32 + .64 * crest) * bounce + .17 * crest ** 5;
    lining.point(p, new THREE.Color(.12 + .12 * crest + .67 * glow, .005 + .31 * glow ** 1.4, .015 + .045 * glow));
  });
  const moving = frontPanels.mesh(group, mat.leather);
  const hit = [moving, leather.mesh(group, mat.leather), lining.mesh(group, mat.lining)];
  piping.mesh(group, mat.welt);
  thread.mesh(group, mat.thread);
  return { moving, hit };
}

function handles(group, mat) {
  const leather = new Batch(), thread = new Batch(), welt = new Batch(), brass = new Batch();
  for (const face of [-1, 1]) {
    const arch = t => {
      const a = PI * t;
      const base = .067 * Math.exp(-68 * Math.min(t, 1 - t));
      return vec(-.397 * cos(a), .174 + .814 * sin(a), face * (.342 - base - .133 * sin(a) + .024 * sin(2 * a) ** 2));
    };
    const radius = t => .039 + .017 * Math.exp(-65 * Math.min(t, 1 - t));
    leather.tube(arch, 68, radius, 14);
    const seam = t => {
      const n = arch(t + .0001).sub(arch(t - .0001)).cross(front).normalize();
      return arch(t).addScaledVector(n, .021).add(vec(0, 0, face * radius(t) * .85));
    };
    welt.tube(seam, 58, .0035, 4);
    thread.stitch(t => seam(t).add(vec(0, 0, face * .004)), 68, .0018);
    for (const side of [-1, 1]) {
      // Bell-shaped end tabs, bound edges and inset brass studs.
      const tab = (t, scale, offset) => {
        const a = 2 * PI * t;
        const x = .397 * side + scale * .087 * cos(a) * (1 - .26 * sin(a));
        const y = .196 + .125 * scale * sin(a);
        const z = panel(x / .92, (y + .989) / 1.345).z;
        return vec(x, y, face * (z + offset));
      };
      leather.grid(24, 5, (s, t) => {
        const p = tab(s, 1 - .96 * t, -.009 + .059 * (1 - (1 - t) ** 7));
        leather.point(p, .57 + .42 * smooth(t, 0, .4), p.x, p.y);
      }, face < 0);
      leather.cap(24, tab(0, 0, .050), face < 0);
      welt.tube(t => tab(t, .97, .012), 24, .006);
      thread.stitch(t => tab(t, .81, .04), 23, .0023);
      const stud = tab(.75, .52, .049);
      brass.grid(12, 3, (s, t) => {
        t *= .75;
        const r = .017 * cos(t * PI / 2);
        brass.point(stud.clone().add(vec(r * cos(s * 2 * PI), r * sin(s * 2 * PI),
          face * .011 * sin(t * PI / 2))));
      }, face < 0);
      brass.cap(12, stud.add(vec(0, 0, face * .011)), face < 0);
      const foot = vec(side * .8, -.971, face * .17);
      brass.grid(12, 2, (s, t) => {
        const r = [.045, .047, .037][t * 2];
        brass.point(foot.clone().add(vec(r * cos(s * 2 * PI), -.04 * t, r * sin(s * 2 * PI))));
      });
      brass.cap(12, foot.add(vec(0, -.04, 0)));
    }
  }
  welt.mesh(group, mat.welt);
  thread.mesh(group, mat.thread);
  brass.mesh(group, mat.gold);
  return leather.mesh(group, mat.leather);
}

function slider(group, mat) {
  const car = new THREE.Group();
  group.add(car);
  function plate(outline, depth, bevel) {
    const geometry = new THREE.ExtrudeGeometry(outline, {
      depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 8,
    });
    const mesh = new THREE.Mesh(geometry, mat.polished);
    car.add(mesh);
    return mesh;
  }
  const base = new THREE.Shape();
  base.moveTo(-.026, -.037);
  base.lineTo(-.039, .019);
  base.quadraticCurveTo(0, .043, .039, .019);
  base.lineTo(.026, -.037);
  base.closePath();
  plate(base, .018, .006);
  const hinge = new THREE.Mesh(new THREE.TorusGeometry(.022, .006, 7, 20), mat.polished);
  hinge.rotation.y = PI / 2;
  hinge.position.set(0, -.005, .033);
  car.add(hinge);

  const tab = new THREE.Shape();
  tab.moveTo(-.018, .013);
  tab.lineTo(-.032, -.104);
  tab.quadraticCurveTo(0, -.116, .032, -.104);
  tab.lineTo(.018, .013);
  tab.closePath();
  for (const [width, y, h] of [[.012, -.002, .012], [.024, -.083, .015]]) {
    const hole = new THREE.Path();
    hole.moveTo(-width, y + h);
    hole.lineTo(width, y + h);
    hole.lineTo(width, y - h);
    hole.lineTo(-width, y - h);
    hole.closePath();
    tab.holes.push(hole);
  }
  const pull = plate(tab, .009, .0035);
  pull.position.set(0, -.022, .040);
  return { car, pull };
}

function zipper(group, mat, panels) {
  const tape = new Batch(), teeth = new Batch(), welt = new Batch(), stitches = new Batch();
  const track = v => panel(.02, v).setX(0);
  for (const side of [-1, 1]) {
    tape.grid(3, 44, (s, t) => {
      const x = .004 + .046 * s;
      tape.point(panel(side * x, height(t)).add(vec(0, 0, .005)), .5 + .5 * s);
    }, side < 0);
    welt.tube(t => panel(side * .049, height(t)).add(vec(0, 0, .006)), 40, .009);
    stitches.stitch(t => panel(side * .066, height(.04 + .92 * t)).add(vec(0, 0, .003)), 46);
    // Alternate sides by half a pitch. The three cross-sections catch a
    // distinct highlight along the chamfer of every individual tooth.
    for (let i = 0; i < 78; i++) {
      const p = track(.080 + (i + .25 * side) * .0116);
      teeth.grid(4, 2, (s, t) => {
        const inside = s === 0 || s >= .75;
        const x = inside ? .0004 : .024;
        const y = s === .25 || s === 0 || s === 1 ? -.0059 : .0059;
        const inset = t === 1 ? .002 : 0;
        teeth.point(vec(side * (x + (inside ? inset : -inset)), p.y + Math.sign(y) * (abs(y) - inset),
          p.z + [0, .016, .020][2 * t]));
      }, side < 0);
      const k = teeth.positions.length / 3 - 5;
      if (side > 0) teeth.indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
      else teeth.indices.push(k, k + 2, k + 1, k, k + 3, k + 2);
    }
  }
  const { car, pull } = slider(group, mat);
  const parts = [panels, tape.mesh(group, mat.tape), teeth.mesh(group, mat.gold),
    welt.mesh(group, mat.welt), stitches.mesh(group, mat.thread)];
  // Retain rest positions so reversing or seeking the timeline never drifts.
  const patterns = parts.map(({ geometry }) => {
    const pos = geometry.attributes.position;
    const rest = pos.array.slice();
    const amount = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      const falloff = THREE.MathUtils.clamp((.38 - abs(x)) / .332, 0, 1);
      amount[i] = Math.sign(x) * falloff * opening(y);
    }
    return { geometry, pos, rest, amount };
  });
  let last;
  return t => {
    const open = smooth(t, .84, 2.10);
    car.position.copy(track(lerp(.974, .081, open)));
    car.position.z += .025;
    const glint = sin(PI * open);
    pull.rotation.x = -.19 - .47 * glint + .065 * sin(12 * t) * (1 - smooth(t, 2.1, 2.7));
    pull.rotation.z = glint * .16 * sin(6 * t) + .03 * sin(t * 1.9);
    mat.polished.emissiveIntensity = glint ** 2 * .93;
    if (last === open) return;
    last = open;
    for (const { geometry, pos, rest, amount } of patterns) {
      for (let i = 0; i < pos.count; i++) {
        if (amount[i] === 0) continue;
        const spread = amount[i] * smooth(pos.getY(i) - car.position.y, .018, .345);
        pos.setX(i, rest[3 * i] + spread);
        pos.setZ(i, rest[3 * i + 2] + .118 * abs(spread));
      }
      pos.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
    }
  };
}

// A translucent dome around each lamp gives the glow a soft falloff
// into the velvet without extra point lights or screen-space bloom.
function lampGlow(count) {
  const dome = new THREE.SphereGeometry(1, 12, 5, 0, 2 * PI, 0, PI / 2);
  const colors = [];
  for (let i = 0; i < dome.attributes.position.count; i++) {
    const r = dome.attributes.position.getY(i);
    colors.push(1, .19 + .55 * r ** 7, .028 + .31 * r ** 11, .88 * r ** 7);
  }
  dome.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  dome.scale(.128, .056, .128);
  dome.rotateX(.38 * PI);
  return new THREE.InstancedMesh(dome, new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, toneMapped: false,
    blending: THREE.AdditiveBlending,
  }), count);
}

function catwalk(group, mat) {
  const carpet = new THREE.Group();
  group.add(carpet);
  // Store the tailoring pattern in (width, thickness, length) coordinates.
  // A moving cylindrical bend unrolls the last section onto the avenue.
  const satin = new Batch(), trim = new Batch();
  satin.grid(24, 54, (s, t) => {
    const u = 2 * s - 1;
    const shadow = .29 + .71 * smooth(t, 0, .16);
    satin.point(vec(u, 0, t), shadow * (1 - .58 * abs(u) ** 10), u, t * 2.4);
  }, true);
  for (const side of [-1, 1]) {
    satin.grid(1, 54, (s, t) => {
      satin.point(vec(side, -.018 * s, t), .34);
    }, side > 0);
    for (const [u, width] of [[.99, .037], [.847, .014]]) {
      trim.grid(2, 54, (s, t) => {
        trim.point(vec(side * (u - width * s), s === .5 ? .007 : .002, t));
      }, side < 0);
    }
  }
  satin.grid(24, 1, (s, t) => satin.point(vec(s * 2 - 1, -.018 * t, 1), .51), true);
  const fabric = new THREE.MeshPhysicalMaterial({
    color: 0xd2091c, roughness: .56, sheen: .55, sheenColor: 0xff6362,
    sheenRoughness: .48, vertexColors: true, side: THREE.DoubleSide,
  });
  const braid = new THREE.MeshStandardMaterial({
    color: 0xffc657, metalness: .61, roughness: .29, side: THREE.DoubleSide,
    emissive: 0xff7f14, emissiveIntensity: .45,
  });
  const layers = [satin.mesh(carpet, fabric), trim.mesh(carpet, braid)].map(({ geometry }) => {
    const pos = geometry.attributes.position;
    return { pos, pattern: pos.array.slice(), geometry };
  });
  const pairs = 11;
  const socket = new THREE.InstancedMesh(new THREE.CylinderGeometry(.033, .039, .024, 10),
    mat.gold, 2 * pairs);
  const lens = new THREE.InstancedMesh(new THREE.SphereGeometry(.028, 10, 6),
    new THREE.MeshBasicMaterial({ color: 0xfff5c4, toneMapped: false }), 2 * pairs);
  const glow = lampGlow(2 * pairs);
  socket.frustumCulled = lens.frustumCulled = glow.frustumCulled = false;
  carpet.add(socket, lens, glow);
  const lamp = new THREE.Object3D(), light = new THREE.Color();
  const positions = [];
  let last;
  return (t, yaw) => {
    // Keep the far end on the same line of pavement when the bag is turned.
    // Roll it back through the opening as the zipper turns out of view.
    carpet.rotation.y = -yaw;
    const deployed = smooth(cos(yaw), .54, .945);
    const length = smooth(t, 2.08, 3.95) * deployed;
    carpet.visible = length > 0;
    if (!carpet.visible) return;
    if (length !== last) {
      last = length;
      const bend = 4.43 * smooth(length, .13, .35) * (1 - smooth(length, .78, 1));
      const fold = Math.max(0, length - .158);
      const p = vec();
      function drape(u, h, d) {
        const a = bend * Math.max(0, d - fold) / .158;
        const arc = bend < .00001 ? 0 : 2.46 * .158 / bend;
        const z = .19 + d * 2.46 + arc * (sin(a) - a);
        const path = (z - .19) / 2.46;
        const width = .102 + .589 * d ** 1.18;
        const x = u * width + .059 * sin(2 * PI * d) * smooth(d, 0, .36);
        const y = -.406 - .596 * smooth(path, -.035, .44) + arc * (1 - cos(a));
        const fluting = .017 * sin(11 * u + 4 * d) + .029 * u ** 4 + .013 * cos(16 * d - 2 * u);
        const offset = h + fluting * smooth(d, 0, .20);
        return p.set(x, y + offset * cos(a), z - offset * sin(a));
      }
      for (const { pos, pattern, geometry } of layers) {
        for (let i = 0; i < pos.count; i++) {
          drape(pattern[3 * i], pattern[3 * i + 1], pattern[3 * i + 2] * length);
          pos.setXYZ(i, p.x, p.y, p.z);
        }
        pos.needsUpdate = true;
        geometry.computeVertexNormals();
        geometry.computeBoundingSphere();
      }
      for (let i = 0; i < pairs * 2; i++) {
        const d = .091 + .087 * Math.floor(i / 2);
        positions[i] = drape(i % 2 ? .91 : -.91, .013, d).clone();
      }
    }
    for (let i = 0; i < pairs * 2; i++) {
      const j = Math.floor(i / 2);
      const on = smooth(t - .114 * j, 2.68, 2.84) * smooth(length, .091 + .087 * j, .13 + .087 * j);
      const pulse = (.5 + .5 * cos(4 * t - .77 * j)) ** 8;
      lamp.position.copy(positions[i]);
      lamp.scale.setScalar(on * (.72 + .037 * j));
      lamp.updateMatrix();
      socket.setMatrixAt(i, lamp.matrix);
      lamp.position.y += .026 * lamp.scale.y;
      lamp.scale.multiplyScalar(1 + .10 * pulse);
      lamp.updateMatrix();
      lens.setMatrixAt(i, lamp.matrix);
      lens.setColorAt(i, light.setRGB(1, .84 + .28 * pulse, .75 + 1.1 * pulse));
      lamp.scale.multiplyScalar(.92 + .51 * pulse);
      lamp.updateMatrix();
      glow.setMatrixAt(i, lamp.matrix);
    }
    glow.instanceMatrix.needsUpdate = true;
    lens.instanceColor.needsUpdate = lens.instanceMatrix.needsUpdate = socket.instanceMatrix.needsUpdate = true;
  };
}

export function createModel() {
  const root = new THREE.Group(), bag = new THREE.Group();
  root.add(bag);
  const grain = pebbleGrain();
  const mat = {
    leather: new THREE.MeshPhysicalMaterial({
      color: 0xcc0618, roughness: .34, clearcoat: .31, clearcoatRoughness: .24,
      normalMap: grain, normalScale: new THREE.Vector2(.62, .62),
      clearcoatNormalMap: grain, clearcoatNormalScale: new THREE.Vector2(.42, .42), vertexColors: true,
    }),
    welt: new THREE.MeshStandardMaterial({ color: 0x910315, roughness: .32 }),
    thread: new THREE.MeshStandardMaterial({ color: 0xf15142, roughness: .59 }),
    tape: new THREE.MeshStandardMaterial({ color: 0x830317, roughness: .67, vertexColors: true }),
    lining: new THREE.MeshPhysicalMaterial({
      vertexColors: true, roughness: .36, metalness: .28, sheen: .48,
      sheenColor: 0xff8742, sheenRoughness: .42,
    }),
    gold: new THREE.MeshStandardMaterial({ color: 0xffbd53, metalness: .83, roughness: .23, side: THREE.DoubleSide }),
    polished: new THREE.MeshStandardMaterial({
      color: 0xffce71, metalness: .87, roughness: .18, emissive: 0xff9224, emissiveIntensity: 0,
    }),
  };
  const { moving, hit } = shell(bag, mat);
  hit.push(handles(bag, mat));
  const unzip = zipper(bag, mat, moving);
  const unfurl = catwalk(bag, mat);
  function update(t, yaw = 0) {
    const intro = 1 - smooth(t, 0, .93);
    bag.rotation.y = -.52 * intro + .10 * sin(.85 * t);
    bag.position.y = .155 * intro + .009 * sin(1.57 * t);
    bag.scale.setScalar(1 - .14 * intro);
    unzip(t);
    unfurl(t, yaw + bag.rotation.y);
  }
  update(0);
  return { root, update, hit };
}
