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
  const w = 1.009 - .158 * v + .044 * sin(PI * v) - .084 * round;
  const u = abs(x);
  const y = -.974 + 1.345 * v - .038 * (1 - x * x) * v ** 3;
  const fold = Math.exp(-((1 - u) * 9 + Math.min(v, 1 - v) * 5));
  const z = .349 - .095 * v + .068 * sin(PI * v) - .097 * round
    - .043 * x * x - .057 * x ** 10 + .025 * fold * sin(28 * (v + u * .39));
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

const yoke = .64;
const track = x => panel(x, yoke);
const anchor = .481;

function shell(group, mat) {
  const pocket = new Batch(), leather = new Batch();
  const piping = new Batch(), thread = new Batch();
  // Pillow the diamonds in relief. Each bias seam meets a row of vertices;
  // the whole quilt can fold down with the lower bank of the zip.
  pocket.grid(72, 36, (s, t) => {
    const x = 2 * s - 1;
    const v = yoke * (t < .12 ? t * t / .12 : t);
    const p = panel(x, v);
    const a = 6 * s, b = 3 * t;
    const loft = abs(sin(PI * (a + b)) * sin(PI * (a - b))) ** .57;
    const hem = smooth(1 - abs(x), 0, .096) * smooth(Math.min(t, 1 - t), 0, .062);
    p.z += .037 * loft * hem;
    pocket.point(p, (.62 + .45 * loft * hem) * (.56 + .44 * smooth(v, 0, .22)), p.x, p.y);
  });
  for (const side of [-1, 1]) {
    for (const face of [-1, 1]) {
      leather.grid(16, face > 0 ? 14 : 26, (s, t) => {
        const v = face > 0 ? 1 - (1 - yoke) * (1 - t) ** 1.6 : height(t);
        const p = panel(side * s, v, face);
        const occlusion = Math.exp(-(((abs(p.x) - anchor) / .104) ** 2 + ((p.y - .13) / .137) ** 2));
        const dye = face > 0 ? .54 + .29 * smooth(v, yoke, .93) : .84;
        leather.point(p, dye * (1 - .66 * occlusion - .31 * s ** 8), p.x, p.y);
      }, side !== face);
      const edge = t => panel(side, height(t), face);
      piping.tube(edge, 28, .014, 5);
      thread.stitch(t => panel(.978 * side, height(.05 + .9 * t), face)
        .add(vec(0, 0, .005 * face)), 36);
      for (const end of [0, 1]) {
        piping.tube(t => panel(side * t, end, face), 14, .011, 5);
        thread.stitch(t => panel(side * (.056 + .919 * t), end ? .985 : .015, face)
          .add(vec(0, 0, .006 * face)), 25);
      }
    }
    leather.grid(10, 26, (s, t) => {
      const z = 2 * s - 1, v = height(t);
      leather.point(gusset(side, v, z), .76 - .38 * v * (1 - z * z) ** 4, z * .3, v * 1.35);
    }, side > 0);
    for (const end of [0, 1]) {
      leather.grid(15, 8, (s, t) => {
        const z = 2 * t - 1;
        const p = panel(side * s, end);
        p.x += (gusset(side, end, z).x - panel(side, end).x) * s ** 4;
        p.z *= z;
        leather.point(p, end ? .83 - .34 * (1 - z * z) ** 6 : .54, p.x, p.z);
      }, end === (side > 0 ? 1 : 0));
      piping.tube(t => gusset(side, end, 2 * t - 1), 10, .01, 5, up);
    }
    piping.tube(t => panel(side * t, 1).setZ(0), 12, .011, 5, up);
  }
  const moving = pocket.mesh(group, mat.leather);
  const hit = [moving, leather.mesh(group, mat.leather)];
  piping.mesh(group, mat.welt);
  thread.mesh(group, mat.thread);
  return { moving, hit };
}

// Cast the four serif letters as one piece of brass, with open counters and
// small chamfers to pick up the moving reflections above the pocket.
function signature(group, mat) {
  function polygon(x, points) {
    return new THREE.Shape(points.map(([u, v]) => new THREE.Vector2(x + u, v)));
  }
  const f = polygon(0, [[0, 0], [.45, 0], [.45, .05], [.30, .07], [.30, .46],
    [.52, .46], [.56, .34], [.60, .34], [.60, .66], [.56, .66], [.52, .54],
    [.30, .54], [.30, .93], [.61, .93], [.68, .76], [.72, .76], [.72, 1],
    [0, 1], [0, .95], [.12, .93], [.12, .07], [0, .05]]);
  const o = new THREE.Shape();
  o.absellipse(1.36, .5, .46, .52, 0, 2 * PI, false);
  const counter = new THREE.Path();
  counter.absellipse(1.36, .5, .258, .45, 0, 2 * PI, true);
  o.holes.push(counter);
  const l = polygon(2, [[0, 0], [.74, 0], [.77, .27], [.72, .27], [.62, .07],
    [.30, .07], [.30, .93], [.44, .95], [.44, 1], [0, 1], [0, .95],
    [.12, .93], [.12, .07], [0, .05]]);
  const d = polygon(2.96, [[.43, 1], [0, 1], [0, .95], [.12, .93], [.12, .07],
    [0, .05], [0, 0], [.43, 0]]);
  d.bezierCurveTo(4.1, 0, 4.1, 1, 3.39, 1);
  const bowl = new THREE.Path();
  bowl.moveTo(3.26, .07);
  bowl.lineTo(3.26, .93);
  bowl.bezierCurveTo(3.87, .98, 3.87, .02, 3.26, .07);
  d.holes.push(bowl);
  const casting = new THREE.ExtrudeGeometry([f, o, l, d], {
    depth: .14, bevelSize: .012, bevelThickness: .02, bevelSegments: 1, curveSegments: 8,
  });
  casting.translate(-1.96, 0, 0);
  casting.scale(.158, .147, .147);
  const mark = new THREE.Mesh(casting, mat.gold);
  mark.rotation.x = -.267;
  mark.position.set(0, .013, .329);
  group.add(mark);
}

function handles(group, mat) {
  const leather = new Batch(), thread = new Batch(), welt = new Batch(), brass = new Batch();
  signature(group, mat);
  for (const face of [-1, 1]) {
    const arch = t => {
      const a = PI * t;
      return vec(-anchor * cos(a), .323 + .667 * sin(a),
        face * (.33 - .155 * sin(a) + .034 * sin(2 * a) ** 2));
    };
    const radius = t => .042 + .017 * Math.exp(-42 * Math.min(t, 1 - t));
    leather.tube(arch, 48, radius, 10);
    const seam = t => {
      const n = arch(t + .0001).sub(arch(t - .0001)).cross(front).normalize();
      return arch(t).addScaledVector(n, .021).add(vec(0, 0, face * radius(t) * .85));
    };
    welt.tube(seam, 36, .004, 4);
    thread.stitch(t => seam(t).add(vec(0, 0, face * .004)), 52, .0023);
    for (const side of [-1, 1]) {
      const ring = t => vec(anchor * side + .066 * cos(2 * PI * t),
        .272 + .064 * sin(2 * PI * t), face * .332);
      brass.tube(ring, 22, .016, 7);
      // Ferrules capture each end of the rolled handle over the ring.
      brass.grid(14, 4, (s, t) => {
        const r = [.054, .064, .063, .056, .047][t * 4];
        brass.point(vec(anchor * side + r * cos(s * 2 * PI), .316 + .073 * t,
          face * (.33 - .011 * t) + r * sin(s * 2 * PI)));
      }, true);
      const tab = (t, scale, offset) => {
        const a = 2 * PI * t;
        const x = anchor * side + scale * .077 * cos(a) * (1 - .15 * sin(a));
        const y = .124 + .137 * scale * sin(a);
        const z = panel(x / .92, (y + .989) / 1.345).z;
        return vec(x, y, face * (z + offset));
      };
      leather.grid(18, 4, (s, t) => {
        const p = tab(s, 1 - .96 * t, -.009 + .083 * (1 - (1 - t) ** 7));
        leather.point(p, .57 + .42 * smooth(t, 0, .4), p.x, p.y);
      }, face < 0);
      leather.cap(18, tab(0, 0, .074), face < 0);
      welt.tube(t => tab(t, .95, .013), 18, .006, 5);
      thread.stitch(t => tab(t, .76, .066), 21, .0027);
      const stud = tab(.75, .35, .073);
      brass.grid(12, 3, (s, t) => {
        t *= .75;
        const r = .026 * cos(t * PI / 2);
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

// Pleated wine satin recesses into the bag behind the proscenium. The three
// nested arches have real depth, so the reveal also works from an oblique view.
function theatre(group, mat) {
  const satin = new Batch();
  satin.grid(80, 10, (s, t) => {
    const x = (2 * s - 1) * .83;
    const wing = smooth(abs(x), .18, .63);
    const crest = .5 + .5 * cos(95 * x + 1.1 * t);
    const z = .037 + (.175 + .039 * crest) * wing + .055 * t ** 8;
    const glow = (.025 + .38 * crest ** 3) * wing * sin(PI * t);
    satin.point(vec(x, -.69 + .643 * t, z),
      new THREE.Color(.012 + glow, .002 + .08 * glow, .008 + .024 * glow));
  });
  satin.mesh(group, mat.lining);
  const arches = [];
  for (let i = 0; i < 3; i++) {
    const w = .252 + .114 * i, z = .141 + .094 * i, y = -.252 + .038 * i;
    const brass = new Batch();
    for (const side of [-1, 1]) {
      brass.tube(t => vec(side * w, lerp(-.56, y - .04, t), z), 1, .012, 8);
      brass.tube(t => vec(side * (w - .04 + .04 * cos(t * PI / 2)),
        y - .04 + .04 * sin(t * PI / 2), z), 5, .012, 8);
    }
    brass.tube(t => vec((2 * t - 1) * (w - .04), y, z), 1, .012, 8);
    const finish = mat.gold.clone();
    finish.emissive.setHex(0xffb341);
    brass.mesh(group, finish);
    arches.push(finish);
  }
  return t => {
    arches.forEach((finish, i) => {
      const cue = (.5 + .5 * cos((t - 5.05) * PI / 1.6 - .58 * i)) ** 9;
      finish.emissiveIntensity = smooth(t, 1.22 + .16 * i, 1.5 + .16 * i) * (.45 + 2.5 * cue);
    });
  };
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
  plate(base, .018, .006).rotation.z = PI / 2;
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
  car.scale.setScalar(1.34);
  return { car, pull };
}

function zipper(group, mat, pocket) {
  const parts = [pocket];
  for (const side of [-1, 1]) {
    const tape = new Batch(), teeth = new Batch(), welt = new Batch(), stitches = new Batch();
    const edge = (s, dy, dz) => track(2 * s - 1).add(vec(0, side * dy, dz));
    tape.grid(44, 2, (s, t) => {
      tape.point(edge(s, .058 * t, .008 + (side < 0 ? .038 : -.01) * t), .52 + .48 * t);
    }, side < 0);
    welt.tube(t => edge(t, .046, side < 0 ? .039 : .002), 38, .012, 5);
    stitches.stitch(t => edge(.022 + .956 * t, .032, side < 0 ? .033 : .008), 60, .0024);
    // Half-pitch offset between the two banks of the horizontal pocket zip.
    for (let i = 0; i < 70; i++) {
      const p = track(-.808 + (i + .25 * side) * .0234);
      teeth.grid(4, 2, (s, t) => {
        const inside = s === 0 || s >= .75;
        const y = inside ? .0004 : .022;
        const x = s === .25 || s === 0 || s === 1 ? -.008 : .008;
        const inset = t === 1 ? .002 : 0;
        teeth.point(vec(p.x + Math.sign(x) * (abs(x) - inset), p.y + side * (y + (inside ? inset : -inset)),
          p.z + [0, .023, .028][2 * t]));
      }, side > 0);
      const k = teeth.positions.length / 3 - 5;
      if (side < 0) teeth.indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
      else teeth.indices.push(k, k + 2, k + 1, k, k + 3, k + 2);
    }
    const bank = [tape.mesh(group, mat.tape), teeth.mesh(group, mat.gold),
      welt.mesh(group, mat.welt), stitches.mesh(group, mat.thread)];
    if (side < 0) parts.push(...bank);
  }
  const { car, pull } = slider(group, mat);
  // Retain rest positions so reversing or seeking the timeline never drifts.
  const patterns = parts.map(({ geometry }) => {
    const pos = geometry.attributes.position;
    const rest = pos.array.slice();
    const amount = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      const drop = 1 - smooth(abs(x), .277, .765);
      amount[i] = drop * smooth(y, -.974, -.18);
    }
    return { geometry, pos, rest, amount };
  });
  let last;
  return t => {
    const open = smooth(t, .84, 2.10);
    car.position.copy(track(lerp(-.812, .812, open)));
    car.position.z += .033;
    const glint = sin(PI * open);
    pull.rotation.x = -.32 - .47 * glint + .065 * sin(12 * t) * (1 - smooth(t, 2.1, 2.7));
    pull.rotation.z = -.78 * glint + .07 * sin(t * 2.6);
    mat.polished.emissiveIntensity = glint ** 2 * .93;
    if (last === open) return;
    last = open;
    for (const { geometry, pos, rest, amount } of patterns) {
      for (let i = 0; i < pos.count; i++) {
        if (amount[i] === 0) continue;
        const spread = amount[i] * smooth(car.position.x - rest[3 * i], .01, .54 - .42 * open ** 6);
        pos.setY(i, rest[3 * i + 1] - .451 * spread);
        pos.setZ(i, rest[3 * i + 2] + .092 * spread);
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
  const dome = new THREE.SphereGeometry(1, 10, 4, 0, 2 * PI, 0, PI / 2);
  const colors = [];
  for (let i = 0; i < dome.attributes.position.count; i++) {
    const r = dome.attributes.position.getY(i);
    colors.push(1, .29 + .55 * r ** 7, .075 + .39 * r ** 11, .8 * r ** 7);
  }
  dome.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  dome.scale(.128, .056, .128);
  dome.rotateX(.38 * PI);
  return new THREE.InstancedMesh(dome, new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, toneMapped: false,
    blending: THREE.AdditiveBlending,
  }), count);
}

// Thin, faceted spokes catch the flash from every angle, including in AR.
function flashes(count) {
  const geometry = new THREE.OctahedronGeometry(1);
  const spikes = [];
  for (const [angle, length] of [[.15, .105], [PI / 2 + .15, .148], [.94, .053], [2.51, .053]]) {
    const spike = geometry.clone().scale(length, .007, .009).rotateZ(angle);
    spikes.push(...spike.attributes.position.array);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(spikes, 3));
  geometry.deleteAttribute('uv');
  geometry.deleteAttribute('normal');
  return new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial({
    color: 0xfffcea, toneMapped: false, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending,
  }), count);
}

// A miniature atelier mannequin, with a raked one-shoulder neckline, a fitted
// waist and a pleated trumpet skirt. The dress and the figure are fully in round.
function couture(carpet, mat) {
  const figure = new THREE.Group();
  carpet.add(figure);
  const gown = new Batch(), bronze = new Batch(), trim = new Batch();
  const profile = [
    [.008, .195, .173], [.025, .197, .165], [.105, .131, .115], [.226, .079, .075],
    [.335, .073, .069], [.485, .101, .081], [.54, .092, .078], [.622, .059, .055],
    [.67, .064, .061], [.73, .091, .079], [.763, .095, .077],
  ];
  function pleat(s, row) {
    const [y, w, r] = profile[row];
    const a = s * 2 * PI;
    const flare = (1 - smooth(y, 0, .36)) ** 2;
    const fold = 1 + (.024 + .19 * flare) * sin(10 * a + 14 * y);
    return vec(w * cos(a) * fold, y + .053 * cos(a) * smooth(y, .68, .76),
      r * sin(a) * fold - flare * .046);
  }
  gown.grid(40, profile.length - 1, (s, t) => {
    const p = pleat(s, Math.round(t * (profile.length - 1)));
    gown.point(p, .63 + .32 * cos(10 * s * 2 * PI + 14 * p.y));
  }, true);
  trim.tube(t => pleat(t, profile.length - 1), 32, .009, 5, up);
  trim.tube(t => pleat(t, 7), 28, .011, 5, up);
  const bust = [
    [.686, .064, .06], [.752, .082, .07], [.793, .107, .054], [.815, .099, .054],
    [.833, .038, .038], [.853, .022, .027], [.881, .024, .028], [.889, .031, .048],
    [.914, .044, .054], [.95, .045, .05], [.973, .033, .042], [.984, .005, .006],
  ];
  bronze.grid(16, bust.length - 1, (s, t) => {
    const [y, w, r] = bust[Math.round(t * (bust.length - 1))];
    bronze.point(vec(w * cos(s * PI * 2), y, r * sin(s * PI * 2) + .014 * smooth(y, .86, .91)));
  }, true);
  // Sculpted cap and chignon.
  for (const [y, z, radius] of [[.957, -.004, .05], [.99, -.043, .032]]) {
    gown.grid(14, 8, (s, t) => {
      const a = PI * (t - .5), r = radius * cos(a);
      gown.point(vec(r * cos(2 * PI * s), y + radius * sin(a), z + r * sin(2 * PI * s)));
    }, true);
  }
  const elbow = new THREE.CatmullRomCurve3([
    vec(.084, .8, 0), vec(.151, .73, -.018), vec(.183, .662, -.04),
    vec(.123, .599, .01), vec(.08, .555, .047),
  ]);
  bronze.tube(t => elbow.getPoint(t), 18, t => .024 - .013 * t, 8);
  const arm = new Batch();
  arm.tube(t => vec(-.008 - .028 * sin(PI * t), -.343 * t, .052 * t ** 4),
    12, t => .023 - .014 * t, 8);
  const fabric = new THREE.MeshPhysicalMaterial({
    color: 0x180d1e, roughness: .33, sheen: .53, sheenColor: 0xaca6cd, sheenRoughness: .34,
    vertexColors: true,
  });
  gown.mesh(figure, fabric);
  bronze.mesh(figure, mat.gold);
  trim.mesh(figure, mat.gold);
  const sleeve = arm.mesh(figure, mat.gold);
  sleeve.position.set(-.091, .8, 0);
  return (t, length, drape) => {
    const beat = (t - 3.6) % 6.4;
    figure.visible = beat > 0 && beat < 5.65 && length > .9;
    if (!figure.visible) return;
    const walk = smooth(beat, 0, 2.25) - smooth(beat, 3.38, 5.65);
    const turn = smooth(beat, 2.62, 3.38);
    const stride = sin(10 * t) * sin(PI * walk);
    const d = .456 * walk;
    figure.position.copy(drape(.024 * stride, .004 + .006 * abs(stride), d));
    figure.scale.setScalar((.205 + .324 * smooth(d, .042, .305)) * smooth(walk, 0, .09));
    figure.rotation.set(0, PI * turn + .19 * stride + .33 * walk ** 7, .027 * stride);
    sleeve.rotation.x = -.12 + .4 * stride;
  };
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
    satin.point(vec(u, 0, t), shadow * (1 - .68 * smooth(abs(u), .76, .92)), u, t * 2.4);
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
    color: 0xca071c, roughness: .54, sheen: .45, sheenColor: 0xff5357,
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
  const lens = new THREE.InstancedMesh(new THREE.SphereGeometry(.023, 8, 5),
    new THREE.MeshBasicMaterial({ color: 0xfff5c4, toneMapped: false }), 2 * pairs);
  const glow = lampGlow(2 * pairs), flash = flashes(2 * pairs);
  socket.frustumCulled = lens.frustumCulled = glow.frustumCulled = flash.frustumCulled = false;
  carpet.add(socket, lens, glow, flash);
  const walk = couture(carpet, mat);
  const lamp = new THREE.Object3D(), light = new THREE.Color();
  const positions = [];
  let last, drape;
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
      drape = (u, h, d) => {
        const a = bend * Math.max(0, d - fold) / .158;
        const arc = bend < .00001 ? 0 : 2.46 * .158 / bend;
        const z = .104 + d * 2.46 + arc * (sin(a) - a);
        const path = (z - .104) / 2.46;
        const width = .181 + .515 * d ** 1.18;
        const x = u * width + .028 * sin(2 * PI * d) * smooth(d, 0, .36);
        const y = -.466 - .536 * smooth(path, .126, .497) + arc * (1 - cos(a));
        const fluting = .017 * sin(11 * u + 4 * d) + .029 * u ** 4 + .013 * cos(16 * d - 2 * u);
        const offset = h + fluting * smooth(d, 0, .20);
        return p.set(x, y + offset * cos(a), z - offset * sin(a));
      };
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
    walk(t, length, drape);
    for (let i = 0; i < pairs * 2; i++) {
      const j = Math.floor(i / 2);
      const on = smooth(t - .114 * j, 2.68, 2.84) * smooth(length, .091 + .087 * j, .13 + .087 * j);
      const phase = (t - 5.05) * PI / 1.6;
      const pulse = (.5 + .5 * cos(phase - 1.45 - .31 * j)) ** 13;
      // Offset the shutters on opposite sides with a paired exposure at
      // the turn. Everything derives from show time, never from frame rate.
      const delay = (i % 2 ? .12 : -.12) * (j - 4);
      const snap = Math.max(0, cos((t - 6 - .24 * (j - 4) - delay) * PI / 1.6)) ** 93;
      lamp.position.copy(positions[i]);
      lamp.scale.setScalar(on * (.72 + .037 * j));
      lamp.updateMatrix();
      socket.setMatrixAt(i, lamp.matrix);
      lamp.position.y += .026 * lamp.scale.y;
      lamp.scale.multiplyScalar(1 + .21 * pulse + .26 * snap);
      lamp.updateMatrix();
      lens.setMatrixAt(i, lamp.matrix);
      lens.setColorAt(i, light.setRGB(1, .73 + .37 * pulse + .8 * snap, .51 + .81 * pulse + 2 * snap));
      lamp.scale.multiplyScalar(.75 + .48 * pulse + .82 * snap);
      lamp.updateMatrix();
      glow.setMatrixAt(i, lamp.matrix);
      lamp.scale.setScalar(on * snap * (.78 + .047 * j));
      lamp.updateMatrix();
      flash.setMatrixAt(i, lamp.matrix);
    }
    glow.instanceMatrix.needsUpdate = flash.instanceMatrix.needsUpdate = true;
    lens.instanceColor.needsUpdate = lens.instanceMatrix.needsUpdate = socket.instanceMatrix.needsUpdate = true;
  };
}

export function createModel() {
  const root = new THREE.Group(), bag = new THREE.Group();
  root.add(bag);
  const grain = pebbleGrain();
  const mat = {
    leather: new THREE.MeshPhysicalMaterial({
      color: 0xb00420, roughness: .39, clearcoat: .19, clearcoatRoughness: .34,
      normalMap: grain, normalScale: new THREE.Vector2(.43, .43),
      clearcoatNormalMap: grain, clearcoatNormalScale: new THREE.Vector2(.25, .25), vertexColors: true,
    }),
    welt: new THREE.MeshStandardMaterial({ color: 0x61051a, roughness: .31 }),
    thread: new THREE.MeshStandardMaterial({ color: 0xe68467, roughness: .59 }),
    tape: new THREE.MeshStandardMaterial({ color: 0x470617, roughness: .67, vertexColors: true }),
    lining: new THREE.MeshPhysicalMaterial({
      vertexColors: true, roughness: .36, metalness: .28, sheen: .48,
      sheenColor: 0xff8742, sheenRoughness: .42,
    }),
    gold: new THREE.MeshStandardMaterial({
      color: 0xffcf75, metalness: .78, roughness: .23, side: THREE.DoubleSide,
      emissive: 0xff9b38, emissiveIntensity: .105,
    }),
    polished: new THREE.MeshStandardMaterial({
      color: 0xffce71, metalness: .87, roughness: .18, emissive: 0xff9224, emissiveIntensity: 0,
    }),
  };
  const { moving, hit } = shell(bag, mat);
  hit.push(handles(bag, mat));
  const lights = theatre(bag, mat);
  const unzip = zipper(bag, mat, moving);
  const unfurl = catwalk(bag, mat);
  function update(t, yaw = 0) {
    const intro = 1 - smooth(t, 0, .93);
    bag.rotation.y = -.52 * intro + .10 * sin(.85 * t);
    bag.position.y = .155 * intro + .009 * sin(1.57 * t);
    bag.scale.setScalar(1 - .14 * intro);
    unzip(t);
    lights(t);
    unfurl(t, yaw + bag.rotation.y);
  }
  update(0);
  return { root, update, hit };
}
