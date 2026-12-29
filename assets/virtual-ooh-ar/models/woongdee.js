import * as THREE from 'three';

const { sin, cos, exp, PI } = Math;
const TAU = 2 * PI;
const { smoothstep, clamp } = THREE.MathUtils;
const color = hex => new THREE.Color(hex);
const point = (x, y, z) => new THREE.Vector3(x, y, z);
const curve = knots => new THREE.CatmullRomCurve3(knots.map(p => point(...p)));
const bell = x => exp(-x * x);

function mesh(parent, geometry, material) {
  const object = new THREE.Mesh(geometry, material);
  parent.add(object);
  return object;
}

// Sweep a closed contour around a profile. Duplicate the UV seam, but share
// its lighting normals so even the polished water has no visible join.
function sweep(around, rows, sample, turns = 1, courses = 1) {
  const positions = [], uvs = [], colors = [], faces = [];
  const stride = around + 1;
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= around; i++) {
      const u = i / around, v = j / rows;
      const [x, y, z, c, alpha = 1] = sample((u - .5) * TAU, v);
      positions.push(x, y, z);
      uvs.push(u * turns, v * courses);
      colors.push(c.r, c.g, c.b, alpha);
      const k = j * stride + i;
      if (j && i) faces.push(k - stride - 1, k - stride, k, k - stride - 1, k, k - 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(faces);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  geo.computeVertexNormals();
  const normals = geo.attributes.normal;
  for (let i = 0; i < normals.count; i += stride) {
    const n = point().fromBufferAttribute(normals, i)
      .add(point().fromBufferAttribute(normals, i + around)).normalize();
    normals.setXYZ(i, n.x, n.y, n.z);
    normals.setXYZ(i + around, n.x, n.y, n.z);
  }
  return geo;
}

// Close-up nap: a small tile of brushed fibres, plus actual tapered hairs
// for the silhouette. Both are generated once, never updated per-frame.
function nap(random) {
  const size = 256;
  const noise = Float32Array.from({ length: size * size }, random);
  const pixels = new Uint8Array(noise.length * 4);
  for (let i = 0; i < noise.length; i++) {
    let value = 0;
    for (let j = 0; j < 7; j++) value += noise[(i + j * size) % noise.length];
    const light = clamp(211 + 45 * (value - 3.5), 120, 255);
    pixels.set([light, light, light, 255], i * 4);
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  return new THREE.MeshPhysicalMaterial({
    vertexColors: true, map: texture, bumpMap: texture, bumpScale: .0016,
    roughness: .88, sheen: .8, sheenColor: 0xb1eaff, sheenRoughness: .62,
  });
}

function fluff(base, count, random, length) {
  const { index, attributes: { position, normal, color, uv } } = base.geometry;
  const p = point(), n = point(), delta = point(), width = point(), temp = point();
  const pos = [], normals = [], shades = [], coords = [];
  for (let i = 0; i < count; i++) {
    const tri = 3 * Math.floor(random() * index.count / 3);
    const a = index.getX(tri), b = index.getX(tri + 1), c = index.getX(tri + 2);
    const f = Math.sqrt(random()), g = random() * f;
    p.fromBufferAttribute(position, a).multiplyScalar(1 - f)
      .addScaledVector(temp.fromBufferAttribute(position, b), f - g)
      .addScaledVector(temp.fromBufferAttribute(position, c), g);
    n.fromBufferAttribute(normal, a);
    delta.set(random() - .5 + p.x * .65, -.5 - random() * .55, random() - .5);
    delta.addScaledVector(n, .7 - delta.dot(n)).normalize();
    width.crossVectors(delta, n).normalize().multiplyScalar(.001 + .0013 * random());
    p.addScaledVector(n, -.0015);
    delta.multiplyScalar(length * (.42 + .7 * random()));
    for (const k of [-1, 1, 0]) {
      temp.copy(p).addScaledVector(width, k);
      if (!k) temp.add(delta);
      const gain = k ? .88 : 1.34;
      pos.push(temp.x, temp.y, temp.z);
      normals.push(n.x, n.y, n.z);
      shades.push(gain * color.getX(a), gain * color.getY(a), gain * color.getZ(a));
      coords.push(uv.getX(a), uv.getY(a));
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(coords, 2));
  mesh(base, geo, base.material);
}

function sculpt(parent, fur, random) {
  // Radius, elevation, depth. The chin fold is only on the front; the
  // shoulders flow into the back without a neck seam.
  const profile = curve([
    [.001, -.96, .001], [.53, -.945, .49], [.66, -.91, .6], [.713, -.83, .652],
    [.755, -.61, .683], [.74, -.44, .683], [.688, -.27, .664],
    [.71, -.09, .695], [.71, .057, .681], [.67, .232, .633],
    [.578, .398, .55], [.43, .538, .414], [.245, .627, .239], [.001, .663, .001],
  ]);
  const body = mesh(parent, sweep(88, 52, (a, v) => {
    const r = profile.getPoint(v);
    const x = r.x * sin(a), y = r.y;
    const fold = bell((y + .268 - .115 * x * x) / .071) * Math.max(0, cos(a)) ** 3;
    const socket = cos(a) > 0 ? bell((Math.abs(x) - .294) / .174) * bell((y - .076) / .17) : 0;
    const shoulder = bell((Math.abs(a) - .94) / .39) * bell((y + .409) / .209);
    const z = r.z * cos(a) - .033 * fold - .044 * socket;
    const c = color(0x449ac4).lerp(color(0x94dbf8), smoothstep(y, -1, .55))
      .lerp(color(0xc2f1ff), .46 * bell(x / .58) * bell((y + .03) / .36) * Math.max(0, cos(a)));
    return [x, y, z, c.multiplyScalar(1 - .15 * fold - .47 * socket - .31 * shoulder)];
  }, 7, 3), fur);
  fluff(body, 9600, random, .024);

  const sleeve = curve([
    [.008, -.12, 0], [.117, -.055, 0], [.15, .105, 0], [.148, .28, 0],
    [.135, .429, 0], [.112, .512, 0], [.068, .557, 0], [.001, .576, 0],
  ]);
  const arms = [-1, 1].map(side => {
    const arm = mesh(parent, sweep(28, 20, (a, v) => {
      const r = sleeve.getPoint(v);
      return [sin(a) * r.x + side * .066 * sin(v * PI), r.y, cos(a) * r.x,
        color(0x539fc4).lerp(color(0x9ae1fa), smoothstep(v, .04, .83))];
    }, 2, 1), fur);
    arm.position.set(.5 * side, -.385, side < 0 ? .375 : .313);
    fluff(arm, 1150, random, .02);
    return arm;
  });
  return { body, arms };
}

// Small curved, tapered strokes for the brows, closed lid and parted lips.
function stroke(width, height, arch, mouth = false) {
  return sweep(10, 18, (a, v) => {
    const x = -cos(v * PI), r = height * sin(v * PI);
    const c = mouth ? color(0x200f1c).lerp(color(0xd98280), smoothstep(-cos(a), .45, 1)) : color(0x133346);
    return [width * x, r * cos(a) + arch * (1 - x * x), r * sin(a) + .009 * (1 - x * x), c];
  });
}

// One five-point catchlight and a little constellation, fitted to the
// cornea rather than facing the camera. Coordinates are local to the iris.
function starlight() {
  const pos = [], faces = [], shades = [];
  for (const [x, y, w, h, star] of [
    [.032, .019, .031, .032, true], [-.037, .047, .014, .022],
    [-.055, .011, .006, .006], [-.022, -.01, .009, .011, true],
    [.059, -.021, .005, .005], [-.026, -.058, .012, .013], [.015, -.046, .005, .005],
  ]) {
    const start = pos.length / 3;
    for (let i = -1; i < 10; i++) {
      const a = i * TAU / 10;
      const r = i < 0 ? 0 : star && i % 2 ? .48 : 1;
      const px = x + r * (w * sin(a) + .005 * cos(a)), py = y + r * h * cos(a);
      pos.push(px, py, .043 - 2.4 * (px * px + py * py));
      shades.push(1.7, 1.52, star ? .94 : 1.5);
      if (i >= 0) faces.push(start, start + 1 + (i + 1) % 10, start + 1 + i);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(faces);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
  return geo;
}

function expression(parent) {
  const ink = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .67 });
  const enamel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .36, envMapIntensity: .46 });
  const gloss = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .17, envMapIntensity: .48 });
  const stars = new THREE.MeshBasicMaterial({ vertexColors: true });
  const mouth = mesh(parent, stroke(.056, .018, -.007, true), ink);
  mouth.position.set(0, -.065, .699);
  const eyes = [-1, 1].map(side => {
    const socket = mesh(parent, sweep(40, 12, (a, v) => {
      const upper = .5 + .5 * cos(a);
      const lid = smoothstep(v, .93 - .12 * upper, .995 - .085 * upper);
      const c = color(0xfff3db).lerp(color(0xb99281), v * v * (.4 + .55 * upper))
        .lerp(color(0x100e1a), lid);
      return [.136 * v * sin(a), .142 * v * cos(a), .045 - .056 * v * v, c];
    }), enamel);
    socket.position.set(.294 * side, .076, .598);
    socket.rotation.set(-.115, .431 * side, 0, 'YXZ');
    const iris = mesh(socket, sweep(36, 12, (a, v) => {
      const x = .101 * v * sin(a), y = .108 * v * cos(a);
      const light = bell((y + .065) / .038) * bell(x / .068);
      const c = color(0x061023).lerp(color(0x38819a), .68 * smoothstep(-y, -.055, .09))
        .lerp(color(0xffdfaf), light ** 2).lerp(color(0x081321), smoothstep(v, .82, 1));
      return [x, y, .036 - .023 * v * v, c];
    }), gloss);
    mesh(iris, starlight(), stars);
    const brow = mesh(parent, stroke(.069, .009, .015), ink);
    brow.position.set(side * .29, .297, .547);
    brow.rotation.set(-.48, side * .46, -side * .16, 'YXZ');
    const wink = mesh(parent, stroke(.108, .012, .033), ink);
    wink.position.copy(socket.position);
    wink.rotation.copy(socket.rotation);
    wink.translateZ(-.013);
    return { socket, iris, brow, wink, side };
  });
  return { mouth, eyes };
}

function water(color, opacity) {
  return new THREE.MeshStandardMaterial({
    color, metalness: .33, roughness: .095, transparent: true, opacity,
    depthWrite: false, envMapIntensity: 1.85, side: THREE.DoubleSide, forceSinglePass: true,
  });
}

// A continuous ruffled sheet of water. Each crest has a different angular
// width, height, radial throw and curl; the large one hooks over to the left.
function splashCrown(parent) {
  const crown = new THREE.Group();
  parent.add(crown);
  crown.position.y = .455;
  const tips = [
    [-2.54, .264, .093, .06], [-1.83, .518, .146, .127], [-1.12, .316, .119, .084],
    [-.58, .309, .105, -.011], [.014, .239, .1, .023], [.63, .308, .1, .034],
    [1.26, .308, .16, .209], [1.91, .34, .134, .051], [2.77, .271, .116, .083],
  ];
  function surface(a, v) {
    let h = .18 + .016 * sin(a * 4), reach = 0;
    for (const [center, height, width, out] of tips) {
      const d = 2 * sin((a - center) / 2) / width;
      const shape = 1 / (1 + d * d);
      h += (height - .18) * shape;
      reach += out * shape;
    }
    const r = .506 - .053 * sin(v * PI * .77) + reach * v ** 3 + .012 * sin(a * 6 + v * 4);
    const y = -.052 + h * v + .018 * cos(3 * a) - .024 * cos(a) - reach * v ** 6 * .33;
    return [sin(a) * r, y, cos(a) * r * .94];
  }
  const glass = water(0xe0fbff, .67);
  glass.vertexColors = true;
  const shell = mesh(crown, sweep(144, 16, (a, t) => {
    const b = TAU * t, v = .5 - .5 * cos(b);
    const [x, y, z] = surface(a, v);
    const wall = .032 * sin(b);
    const edge = v ** 12 + .45 * bell((v - .24) / .1);
    const c = color(0x61bddd).lerp(color(0xfff5db), .23 + .76 * edge);
    return [x + wall * sin(a), y, z + wall * cos(a), c, .42 + .55 * edge];
  }), glass);
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), water(0xc5eeff, .58), tips.length);
  const bead = new THREE.Object3D();
  tips.forEach(([a, h, , reach], i) => {
    const size = .031 + .042 * h;
    bead.position.set(...surface(a, 1));
    bead.scale.set(size * (1 + 3.5 * reach), size, size);
    bead.rotation.z = -.27 * sin(a);
    bead.updateMatrix();
    beads.setMatrixAt(i, bead.matrix);
  });
  crown.add(beads);
  return { crown, shell };
}

// Trace the reflection directly on the wet pavement. Four ellipsoids follow
// the real pose, so a change of viewpoint moves the reflection in perspective
// without rendering the fur, glass and lights a second time.
function wetPavement(parent, hero, arms, eyes) {
  const cameraLocal = point(), inverse = new THREE.Matrix4();
  const paws = [point(), point()], lids = new THREE.Vector2();
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: {
      eye: { value: cameraLocal }, toBody: { value: inverse }, hand: { value: paws },
      blink: { value: lids }, time: { value: 0 }, rise: { value: 0 }, open: { value: 0 },
    },
    vertexShader: `
      varying vec2 street;
      void main() {
        street = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 street;
      uniform vec3 eye, hand[2];
      uniform mat4 toBody;
      uniform vec2 blink;
      uniform float time, rise, open;

      float hit(vec3 p, vec3 d, vec3 center, vec3 size) {
        vec3 o = (p - center) / size;
        vec3 v = d / size;
        float a = dot(v, v), b = dot(o, v);
        float h = b*b - a * (dot(o, o) - 1.);
        return h < 0. ? 10. : (-b - sqrt(h)) / a;
      }

      void main() {
        float r = length(street);
        float fade = 1. - smoothstep(1.25 * open, 1.88 * open + .001, r);
        if (fade < .001 || eye.y <= 0.) discard;
        float swell = sin(18. * r - 2.9 * time + 1.4 * street.x);
        float ripple = sin(73. * r - 3.8 * time + 2.4 * swell + sin(16. * street.x));
        float chop = sin(156. * r + 2. * ripple + time + 4. * street.x);
        float crest = smoothstep(.59, 1., ripple) * smoothstep(-.45, .97, swell + .48 * chop);

        // Compress the virtual image vertically like a shallow, broken sheen.
        vec2 q = street + vec2(.026 * ripple + .016 * chop, .007 * ripple + .006 * chop);
        vec3 p = (toBody * vec4(q.x, -.944, q.y, 1.)).xyz;
        vec3 d = mat3(toBody) * vec3(q.x - eye.x, eye.y / .37, q.y - eye.z);
        // Soften foreshortening at grazing angles; otherwise the nearest paw
        // hides the left catchlight in the compressed image.
        p.z = .29 + (p.z - .29) / .53;
        d.z /= .53;
        d = normalize(d);
        float head = hit(p, d, vec3(0., .014, 0.), vec3(.71, .65, .68));
        float body = hit(p, d, vec3(0., -.55, 0.), vec3(.752, .77, .68));
        float paw = min(hit(p, d, hand[0], vec3(.143)), hit(p, d, hand[1], vec3(.143)));
        float dist = min(min(head, body), paw);
        vec3 h = p + dist * d;
        float edge = 1. - smoothstep(.17, .54, h.y);
        edge *= 1. - smoothstep(.52, .77, abs(h.x)) * (dist == paw ? .25 : .84);
        float mirror = dist < 5. ? rise * edge * (.63 + .1 * swell - .16 * chop) : 0.;
        vec3 tint = mix(vec3(.028, .118, .194), vec3(.18, .5, .64), smoothstep(-.88, .18, h.y));
        if (dist == paw) tint *= 1.26;
        if (dist == head && h.z > .28) {
          float lid = h.x < 0. ? blink.x : blink.y;
          vec2 uv = vec2(abs(h.x) - .294, (h.y - .076) / max(.09, lid));
          float pupil = length(uv / vec2(.128, .144));
          vec3 glass = mix(vec3(.005, .014, .035), vec3(.84, .73, .55), smoothstep(.67, .85, pupil));
          glass += vec3(1.7, 1.48, .96) * (1. - smoothstep(.012, .058, length(uv + vec2(.021, .029))));
          tint = mix(tint, glass, 1. - smoothstep(.89, 1.07, pupil));
          tint *= .32 + .68 * smoothstep(.6, 1.1, length((h.xy + vec2(0., .07)) / vec2(.064, .026)));
        }
        float seam = 1. - smoothstep(.65, .97, r);
        float arc = smoothstep(.56, .8, r) * (1. - smoothstep(.85, 1.52, r));
        float glint = arc * crest * (.48 + .22 * chop);
        vec3 rgb = mix(vec3(.012, .043, .072), tint, smoothstep(0., .33, mirror));
        rgb = mix(rgb, vec3(.7, .9, 1.), glint);
        float alpha = max(mirror, seam * .49) + glint;
        gl_FragColor = vec4(rgb, min(.89, alpha) * fade);
        #include <colorspace_fragment>
      }`,
  });
  const floor = mesh(parent, new THREE.CircleGeometry(1.9, 48).rotateX(-PI / 2), material);
  floor.position.y = -.944;
  floor.renderOrder = -4;
  floor.onBeforeRender = (_, scene, camera) => floor.worldToLocal(camera.getWorldPosition(cameraLocal));
  return (time, rise, open) => {
    hero.updateMatrix();
    inverse.copy(hero.matrix).invert();
    arms.forEach((arm, i) => {
      arm.updateMatrix();
      paws[i].set(0, .402, 0).applyMatrix4(arm.matrix);
      paws[i].z -= .045;
      lids.setComponent(i, eyes[i].socket.scale.y);
    });
    material.uniforms.time.value = time;
    material.uniforms.rise.value = rise;
    material.uniforms.open.value = open;
  };
}

function puddle(parent, hero, arms, eyes) {
  const reflect = wetPavement(parent, hero, arms, eyes);
  const pool = new THREE.Group();
  parent.add(pool);
  pool.position.y = -.944;
  const material = water(0xd4f5ff, .57);
  material.vertexColors = true;
  // Only the curled meniscus stands above the street, with transparent ends.
  const surface = mesh(pool, sweep(120, 12, (a, t) => {
    const r = .953 - .363 * t + .012 * sin(a * 5) + .016 * sin(a * 9);
    const splash = bell((r - .73) / .049);
    const peak = (.5 + .5 * sin(13 * a + 2 * sin(6 * a))) ** 5;
    const y = splash * (.039 + .095 * peak) + .005 * sin(75 * r + 2 * sin(4 * a));
    const light = .28 + .54 * splash + .16 * cos(83 * r);
    const alpha = (.16 + .66 * splash) * sin(PI * t) ** 2;
    return [sin(a) * r, y, .92 * cos(a) * r, color(0x29688b).lerp(color(0xecfcff), light), alpha];
  }), material);
  surface.renderOrder = -2;
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 6), water(0xbbebff, .64), 18);
  drops.frustumCulled = false;
  pool.add(drops);
  const drop = new THREE.Object3D();
  return (t, rise) => {
    const open = smoothstep(t, 0, .88);
    reflect(t, rise, open);
    pool.scale.set(.03 + .97 * open, .13 + .87 * rise + .56 * bell((t - 1) / .24), .03 + .97 * open);
    surface.rotation.y = .034 * sin(t * 1.87);
    for (let i = 0; i < drops.count; i++) {
      const a = i * 2.4;
      const u = clamp((t - .51 - (i % 5) * .09) / (1.19 + .24 * sin(i)), 0, 1);
      const r = .58 + .59 * u, y = (1.2 + .67 * cos(i * 17)) * 4 * u * (1 - u);
      const size = (.021 + .013 * sin(i * 7)) * sin(PI * u);
      drop.position.set(sin(a) * r, y, cos(a) * r);
      drop.scale.set(size, size * (1 + 3 * Math.abs(u - .5)), size);
      drop.rotation.z = -.37 * sin(a) * cos(PI * u);
      drop.updateMatrix();
      drops.setMatrixAt(i, drop.matrix);
    }
    drops.visible = t > .51 && t < 2.31;
    drops.instanceMatrix.needsUpdate = true;
  };
}

// A drop rises from the puddle into the outstretched paw. Woongdee balances
// it for a beat, then flicks it into a shower and follows it with both eyes.
function rainTrick(parent, hero, arm, random) {
  const film = new THREE.ShaderMaterial({
    transparent:true, depthWrite:false,
    vertexShader: `
      varying vec3 n, eye;
      void main() {
        n = normalMatrix * normal;
        vec4 p = vec4(position, 1.);
        // The burst shares this film with the hero bubble. Its beads are
        // uniformly scaled and translated, so normals need no extra rotation.
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        p = modelViewMatrix * p;
        eye = -p.xyz;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec3 n, eye;
      void main() {
        vec3 normal = normalize(n);
        float facing = clamp(dot(normal,normalize(eye)),0.,1.);
        vec3 v = reflect(-normalize(eye), normal);
        float fringe = 1.-facing;
        vec3 tint = .56+.42*cos(vec3(1.2,3.1,5.2)+facing*12.+normal.y*2.);
        vec3 glass = mix(vec3(.10,.56,.96), tint, .69);
        float sky = smoothstep(.11,.61,v.y);
        float window = smoothstep(.7,.81,-v.x)*smoothstep(-.12,.17,v.y);
        float sun = pow(max(0., dot(v,normalize(vec3(-.52,.65,.6)))),36.);
        float reflected = pow(max(0.,dot(v,normalize(vec3(.63,-.71,-.34)))),14.);
        float gleam = .72*sun + .28*window + .37*reflected;
        glass += .12*sky + vec3(1.65,1.5,1.15)*gleam + .38*pow(fringe,5.);
        gl_FragColor = vec4(glass,min(.92,.04 + .79*fringe*fringe + .055*sky + gleam));
        #include <colorspace_fragment>
      }`,
  });
  const globe = mesh(parent, new THREE.SphereGeometry(1, 52, 32), film);
  globe.renderOrder = 4;
  const shower = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), film, 38);
  shower.frustumCulled = false;
  shower.renderOrder = 4;
  parent.add(shower);
  const samples = Array.from({length:shower.count}, () =>
    ({angle:random()*TAU, speed:.35+random()*.61, size:.025+random()**2*.078, depth:random()-.5}));
  const drop = new THREE.Object3D();
  const palm = point();
  return phase => {
    const lift = smoothstep(phase, .3, 1.53);
    const throwUp = smoothstep(phase, 2.53, 3.32);
    const pop = smoothstep(phase, 3.32, 3.41);
    hero.updateMatrix();
    arm.updateMatrix();
    palm.set(0,.506,0).applyMatrix4(arm.matrix).applyMatrix4(hero.matrix);
    globe.position.set(palm.x - .094, -.88 + lift*(palm.y + 1.22), palm.z);
    globe.position.x += (-.91-globe.position.x) * throwUp;
    globe.position.y += (.89-globe.position.y) * throwUp + .022 * sin(phase*5);
    globe.position.z += (.87-globe.position.z) * throwUp;
    globe.visible = lift > 0 && pop < 1;
    globe.scale.setScalar(.245 * lift * (1 - pop) * (1 + .04*sin(phase*6)));
    shower.visible = phase > 3.3 && phase < 4.98;
    if (!shower.visible) return;
    samples.forEach(({angle, speed, size, depth}, i) => {
      const age = clamp((phase - 3.3)/(1.06 + .54*speed), 0, 1);
      const radius = .19 + speed*age;
      drop.position.set(-.91+radius*cos(angle), .89+radius*sin(angle)+.54*age-2.26*age*age,
        .87+depth*age*1.73);
      drop.scale.setScalar(size * sin(PI*age)**.65);
      drop.updateMatrix();
      shower.setMatrixAt(i, drop.matrix);
    });
    shower.instanceMatrix.needsUpdate = true;
  };
}

export function createModel() {
  const root = new THREE.Group(), hero = new THREE.Group();
  root.add(hero);
  let seed = 713;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  const { body, arms } = sculpt(hero, nap(random), random);
  const { mouth, eyes } = expression(hero);
  const { crown, shell } = splashCrown(hero);
  const ripple = puddle(root, hero, arms, eyes);
  const bubbles = rainTrick(root, hero, arms[0], random);

  function update(t) {
    const phase = Math.max(0,t-3.1) % 7.6;
    const balance = smoothstep(phase,.48,1.58) - smoothstep(phase,3.15,4.05);
    const toss = bell((phase-2.77)/.23);
    const lookUp = smoothstep(phase,2.35,3.24) - smoothstep(phase,3.65,4.63);
    const rise = smoothstep(t, .33, 1.35), stretch = bell((t - 1.28) / .21);
    const peek = smoothstep(t, .95, 1.62) - smoothstep(t, 1.84, 2.55);
    const reach = bell((t - 2.88) / .54), hello = smoothstep(t, 1.78, 2.78);
    const wave = sin((t - 2.35) * 9) * bell((t - 2.95) / .76) +
      sin(phase*9) * bell((phase-5.95)/.7);
    const breath = sin(t * 1.8);
    const height = .01 + .99 * rise + .108 * stretch - .064 * bell((t - 1.64) / .19) + .01 * breath * rise;
    const width = .17 + .83 * smoothstep(t, .27, 1.04) - .044 * stretch;
    hero.visible = t > .33;
    hero.scale.set(width, height, width);
    hero.position.set(0, -.944 * (1 - height), .084 * reach);
    hero.rotation.set(-.06 - .127 * peek + .1 * reach - .18*lookUp, -.095 * peek + .028 * sin(t * .82) - .16*balance,
      -.092 * hello - .093 * reach + .018 * breath);
    arms[0].rotation.set(1.97 - .55 * hello - .17 * reach, -.19 + .74 * hello - .47 * reach, .34 - .54 * hello, 'YXZ');
    arms[0].rotation.y -= 1.14*balance;
    arms[0].rotation.x -= .33*toss;
    arms[0].scale.y = 1 + .17 * hello + .06 * reach;
    arms[1].rotation.set(2.08 - 1.67 * hello + .15 * reach, .14, -.51 - .12 * hello - .33 * wave + .036 * breath, 'YXZ');
    crown.scale.y = .22 + .78 * smoothstep(t, .75, 1.49) + .15 * bell((t - 1.53) / .17) + .032 * sin(t * 2.6);
    crown.rotation.z = .026 * sin(t * 2.35) + .084 * wave;
    mouth.scale.y = 1 + .67 * peek - .36 * reach + .052 * breath + .92*lookUp;
    const blink = bell(((t + .21) % 5.24 - 4.89) / .083);
    for (const { socket, iris, wink, brow, side } of eyes) {
      const close = side === 1 ? bell((t - 2.92) / .19) + bell((phase-5.91)/.15) : 0;
      const openness = 1 - Math.max(close, blink);
      socket.scale.y = Math.max(.025, openness);
      socket.visible = openness > .22;
      wink.visible = !socket.visible;
      iris.position.set(-side * .014 - .009 * peek + .003 * sin(t) - .02*balance,
        .004 + .017 * peek + .021*lookUp - .01*balance, .014);
      iris.rotation.set(-5.8 * iris.position.y, 5.8 * iris.position.x, 0);
      brow.rotation.z = -side * (.17 + .122 * peek - .11 * close);
      brow.position.y = .297 + .016 * peek - .029 * close + .003 * breath;
      brow.position.z = .547 - .01 * peek + .012 * close;
    }
    ripple(t, rise);
    bubbles(phase);
  }
  update(0);
  return { root, update, hit: [body, ...arms, shell] };
}
