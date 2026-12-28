import * as THREE from 'three';

// Humpback in local metres, from the rostrum (-X) to the flukes (+X).
// Cross sections are [x, spine height, vertical radius, horizontal radius].
const sections = [
  [-2.48, .12, .008, .012], [-2.46, .12, .095, .15], [-2.39, .105, .187, .262],
  [-2.27, .092, .244, .345], [-2, .06, .33, .42], [-1.69, .057, .41, .49],
  [-1.39, .058, .485, .52], [-1.12, .054, .542, .55], [-.72, .05, .582, .574],
  [-.23, .06, .575, .562], [.23, .073, .531, .499], [.65, .084, .435, .404],
  [1.02, .064, .31, .281], [1.34, .027, .219, .174], [1.67, -.021, .152, .108],
  [1.96, -.04, .132, .155], [2.14, -.033, .096, .247], [2.26, -.017, .004, .12],
];
const { sin, cos, PI, pow, abs } = Math;
const { smoothstep: smooth } = THREE.MathUtils;

function profile(t) {
  const u = t * (sections.length - 1);
  const i = Math.min(Math.floor(u), sections.length - 2);
  const k = u - i;
  const a = sections[Math.max(0, i - 1)], b = sections[i], c = sections[i + 1];
  const d = sections[Math.min(i + 2, sections.length - 1)];
  return b.map((v, j) => {
    const m = (c[j] - a[j]) / 2, n = (d[j] - v) / 2;
    return v + k * (m + k * (3 * (c[j] - v) - 2 * m - n + k * (2 * (v - c[j]) + m + n)));
  });
}

// Rings share vertices even at the seam, so specular light travels continuously.
function loft(rows, sides, point) {
  const position = [], pigment = [], index = [];
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j < sides; j++) {
      const [x, y, z, pearl, edge] = point(i / rows, j / sides * 2 * PI);
      position.push(x, y, z);
      pigment.push(pearl, edge);
      if (!i) continue;
      const l = (i - 1) * sides + j, r = (i - 1) * sides + (j + 1) % sides;
      index.push(l, r, r + sides, l, r + sides, l + sides);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(index);
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('pigment', new THREE.Float32BufferAttribute(pigment, 2));
  g.computeVertexNormals();
  return g;
}

function torso() {
  return loft(88, 100, (t, a) => {
    const [x, spine, ry, rz] = profile(t);
    const jaw = .21 - .47 * smooth(x, -2.47, -1.31);
    const delta = cos(a) - jaw;
    const line = (1 - smooth(abs(delta), .015, .076)) * (1 - smooth(x, -1.48, -1.24));
    const bib = (1 - smooth(delta, -.17, -.08)) * (1 - smooth(x, -.74, .6));
    const fold = .5 + .5 * cos(42 * a);
    const k = 1 - line * .067 - bib * .043 * fold;
    // A swept dorsal hook is integral to the back, not a separate cone.
    const hook = smooth(x, .37, .92) * (1 - smooth(x, .9, 1)) * pow(Math.max(0,cos(a)), 110);
    return [x + .127 * hook, spine + ry * cos(a) * k + hook * .154, rz * sin(a) * k,
      bib * (.21 + .74 * (1 - fold)), -line + .47 * hook];
  });
}

function appendage(side, fin) {
  return loft(52, 18, (u, a) => {
    const width = pow(Math.max(0, sin(PI * u)), .55);
    const f = cos(a), g = sin(a) * side * (fin ? -1 : 1);
    if (fin) {
      const knuckle = (.5 + .5 * cos(u * 64)) ** 2 * .041 * (1 - smooth(f, -.87, -.46));
      const chord = .28 * (1 - .45 * u) * width + .052 * (1 - u);
      return [-1.035 + .49 * u + .87 * u ** 2 + chord * f - knuckle * width,
        -.14 - 1.24 * u + .26 * u ** 4 + chord * f * .46 + .058 * g * width,
        side * (.41 + 1.13 * u - .38 * u ** 4 + chord * f * .5 - .081 * g * width),
        .19 + .56 * smooth(u, .25, .91), .7 * f ** 6];
    }
    const chord = (.285 * width + .22 * (1 - u)) * (1 - u ** 4);
    return [1.99 + .32 * u + .29 * u ** 4 + f * chord + .044 * sin(PI * 2 * u),
      -.034 + .114 * u ** 3 + .23 * chord * g + chord * f * .17,
      side * (1.25 * u + .012 * sin(38 * u) * Math.max(0, f)), .11, .4 * f ** 6];
  });
}

// One packed texture: caustic network, mottled skin and plankton highlights.
// Sample in rest space so the pattern sticks to the body as the tail beats.
function skin(texture, clock) {
  const mat = new THREE.MeshStandardMaterial({roughness: .33, metalness: .48, envMapIntensity: .32});
  mat.onBeforeCompile = shader => {
    shader.uniforms.ocean = { value: texture };
    shader.uniforms.swim = clock;
    const common = 'uniform float swim; varying vec3 vSkin; varying vec2 vPigment;\n';
    shader.vertexShader = common + 'attribute vec2 pigment;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      vSkin = position;
      vPigment = pigment;
      float tail = smoothstep(-.92, 2.8, position.x);
      float beat = swim * 2.14 - position.x * 1.46;
      vec3 transformed = position;
      transformed.y += .59 * tail * sin(beat);
      transformed.y += .51 * tail * position.z * (.83 + .17 * sin(beat));
      transformed.z += .32 * tail * sin(beat * .5);
      transformed.y += .13 * smoothstep(.51, 1.25, abs(position.z)) * cos(swim * 1.4);
    `);
    shader.fragmentShader = common + 'uniform sampler2D ocean;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `
        vec2 seaUV = vec2(vSkin.x * .205 + vSkin.z * .06, vSkin.y * .54 + vSkin.z * .29);
        vec3 detail = texture2D(ocean, seaUV).rgb;
        vec3 wave = texture2D(ocean, seaUV * 1.37 + vec2(-swim * .026, swim * .043)).rgb;
        float pearl = vPigment.x;
        float light = pow(clamp(detail.g * .72 + wave.g * .49, 0., 1.), 3.);
        diffuseColor.rgb = mix(vec3(.002,.012,.056),vec3(.014,.16,.32),light);
        diffuseColor.rgb += pearl * vec3(.038,.22,.41);
        diffuseColor.rgb *= 1. + min(0.,vPigment.y);
      `)
      .replace('#include <opaque_fragment>', `
        float rim = pow(1. - clamp(dot(normal, normalize(vViewPosition)),0.,1.), 2.5);
        float vein = detail.r * (.42 + 1.3 * wave.r) + .16 * wave.r;
        float glow = .86 * rim + .44 * pearl + light * (.32 + 1.84 * vein) + max(0.,vPigment.y) * .53;
        outgoingLight = outgoingLight / (1. + 1.25 * outgoingLight);
        outgoingLight += vec3(.005,.42,1.32) * glow;
        outgoingLight += vec3(.68,1.35,2.) * detail.b * (.88 + .58 * sin(swim * 2. + vSkin.x * 22.));
        #include <opaque_fragment>
      `);
  };
  return mat;
}

function face(body) {
  const bead = new THREE.SphereGeometry(1, 16, 10);
  const iris = new THREE.MeshStandardMaterial({color: 0x02131c, metalness: .4, roughness: .075});
  const pearl = new THREE.MeshStandardMaterial({color: 0x227aae, emissive: 0x00658b, metalness: .5});
  const glint = new THREE.MeshBasicMaterial({color: 0xedffff});
  function dot(mat, x, y, z, r) {
    const mesh = new THREE.Mesh(bead, mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(r, r * .86, r * .8);
    body.add(mesh);
  }
  for (const side of [-1, 1]) {
    dot(iris, -1.328, -.046, .517 * side, .037);
    dot(glint, -1.336, -.037, .543 * side, .008);
  }
  const bumps = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 5), pearl, 36);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 36; i++) {
    const [x, y, ry, rz] = profile(.092 + (i % 12) * .019);
    const a = (Math.floor(i / 12) - 1) * (1.02 + .026 * (i % 12));
    const r = .017 + .008 * sin(i * 2.3);
    bumps.setMatrixAt(i, m.makeScale(1.45 * r, r, r).setPosition(x, y + ry * cos(a), rz * sin(a)));
  }
  body.add(bumps);
}

function wake(root, random) {
  const count = 1800;
  const g = new THREE.BufferGeometry();
  const coords = new Float32Array(count * 3);
  for (let i = 0; i < coords.length; i++) coords[i] = random();
  g.setAttribute('position', new THREE.BufferAttribute(coords, 3));
  const mat = new THREE.PointsMaterial({color: 0x95efff, blending: THREE.AdditiveBlending,
    size: 1, sizeAttenuation: false, transparent: true, depthWrite: false});
  const time = {value:0};
  mat.onBeforeCompile = shader => {
    shader.uniforms.seconds = time;
    shader.vertexShader = 'uniform float seconds; varying float opacityWave;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', `
        float age = fract(position.z + seconds * (.22 + .24 * position.y));
        float ring = position.x * 6.283185;
        float surge = smoothstep(.64, 1.34, seconds) * (1. - smoothstep(1.6, 3.56, seconds));
        float radius = (.55 + .92 * age + surge * .62) * (.8 + .37 * position.y);
        vec3 transformed = vec3(-1.42 + age * 4.7, .67 * radius * sin(ring) - .85 * age * age, radius * cos(ring));
        transformed.y += .35 * sin(age * 4.7 - seconds * 1.7);
        transformed.x += .34 * sin(position.y * 12.);
        opacityWave = (.65 + .33 * sin(seconds * 4. + position.z * 782.)) * sin(age * 3.14159);
        opacityWave *= smoothstep(.1, 1., seconds);
      `).replace('gl_PointSize = size;', 'gl_PointSize = size * (1. + 3.8 * pow(position.y, 6.)) * (.64 + surge * .74);');
    shader.fragmentShader = 'varying float opacityWave;\n' + shader.fragmentShader
      .replace('#include <opaque_fragment>', `
        diffuseColor.a *= opacityWave * (1. - smoothstep(.08, .5, length(gl_PointCoord - .5)));
        #include <opaque_fragment>
      `);
  };
  const spray = new THREE.Points(g, mat);
  spray.frustumCulled = false;
  root.add(spray);
  return time;
}

export function createModel({load, random}) {
  const texture = load('ocean');
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const clock = wake(body, random);
  const mat = skin(texture, clock);
  const hit = [torso(), appendage(1, true), appendage(-1, true), appendage(1, false), appendage(-1, false)]
    .map(g => new THREE.Mesh(g, mat));
  body.add(...hit);
  face(body);
  return { root, hit, update(t) {
    clock.value = t;
    const approach = smooth(t, 0, 2.75);
    const arc = sin(PI * smooth(t, .05, 3.92));
    body.position.set(1.53 * (1 - approach) - .087 * sin(.68 * t),
      -.92 * (1 - approach) + .155 * arc + .079 * sin(t * 1.17), -5 * (1 - approach) + .44 * arc);
    body.rotation.set(-.09 - .31 * arc + .14 * sin(t * .88),
      1.27 * (1 - approach) + .29 + .17 * cos(t * .89),
      -.22 - .18 * arc + .065 * sin(1.34 * t), 'YXZ');
    body.scale.setScalar(.37 + .63 * approach);
  }};
}
