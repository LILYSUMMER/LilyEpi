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

// One deformation for the animal and its slipstream. The latter samples the
// flipper and fluke tips in the past, rather than moving in lockstep with them.
const swimGLSL = `
  uniform float swim;
  vec3 stroke(vec3 p, float t) {
    float tail = smoothstep(-.92, 2.8, p.x);
    float beat = t * 2.14 - p.x * 1.46;
    float fan = smoothstep(.53, 1.25, abs(p.z));
    p.y += tail * (.59 * sin(beat) + p.z * (.42 + .105 * sin(beat)));
    p.y += fan * .17 * cos(t * 1.4 - .73 * p.x + .42 * p.z);
    p.z += .32 * tail * sin(beat * .5);
    return p;
  }
`;

// One packed texture: caustic network, mottled skin and plankton highlights.
// Sample in rest space so the pattern sticks to the body as the tail beats.
function skin(texture, clock) {
  const mat = new THREE.MeshStandardMaterial({roughness: .33, metalness: .48, envMapIntensity: .32});
  mat.onBeforeCompile = shader => {
    shader.uniforms.ocean = { value: texture };
    shader.uniforms.swim = clock;
    const common = 'varying vec3 vSkin; varying vec2 vPigment;\n';
    shader.vertexShader = common + swimGLSL + 'attribute vec2 pigment;\n' + shader.vertexShader
      .replace('#include <beginnormal_vertex>', `
        #include <beginnormal_vertex>
        // Inverse transpose of the bend. Move specular highlights with the
        // flukes, including when a viewer walks behind the whale.
        vec3 bent = stroke(position, swim);
        vec3 dx = (stroke(position + vec3(.005,0.,0.), swim) - bent) * 200.;
        float dz = (stroke(position + vec3(0.,0.,.005), swim).y - bent.y) * 200.;
        objectNormal.z -= dz * objectNormal.y;
        objectNormal.x -= dot(dx.yz, objectNormal.yz);
      `)
      .replace('#include <begin_vertex>', `
        vSkin = position;
        vPigment = pigment;
        vec3 transformed = bent;
      `);
    shader.fragmentShader = common + 'uniform float swim; uniform sampler2D ocean;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `
        vec2 seaUV = vec2(vSkin.x * .205 + vSkin.z * .06, vSkin.y * .54 + vSkin.z * .29);
        vec3 detail = texture2D(ocean, seaUV).rgb;
        vec3 wave = texture2D(ocean, seaUV * 1.37 + vec2(-swim * .026, swim * .043)).rgb;
        float pearl = vPigment.x;
        float light = pow(clamp(detail.g * .72 + wave.g * .49, 0., 1.), 3.);
        diffuseColor.rgb = mix(vec3(.002,.012,.056),vec3(.014,.16,.32),light);
        diffuseColor.rgb += pearl * vec3(.115,.31,.44);
        diffuseColor.rgb *= 1. + min(0.,vPigment.y);
      `)
      .replace('#include <opaque_fragment>', `
        float rim = pow(1. - clamp(dot(normal, normalize(vViewPosition)),0.,1.), 2.5);
        vec2 pool = vec2(vSkin.x, vSkin.z * .75 + vSkin.y * .68) * vec2(.25,.49);
        pool += vec2(.028 * swim, .025 * wave.g + .016 * swim);
        float sun = texture2D(ocean, pool).r * (.16 + .84 * smoothstep(-.24, .48, vSkin.y));
        float vein = detail.r * (.48 + 1.3 * wave.r) + .25 * wave.r;
        float glow = .87 * rim + .34 * pearl + light * (.33 + 1.84 * vein) + max(0.,vPigment.y) * .53;
        outgoingLight = outgoingLight / (1. + 1.25 * outgoingLight);
        outgoingLight += vec3(.005,.42,1.32) * glow;
        outgoingLight += vec3(.18,1.12,1.36) * sun * (.27 + .94 * light);
        outgoingLight += vec3(.22,.48,.51) * rim * rim;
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

// A sardine with a spindle-shaped body, narrow wrist and forked tail. Even
// edge-on, a shoal should resolve into slivers of silver, not a row of cards.
function sardine() {
  const position = [], index = [];
  const sections = [
    [-.49, .008, .006], [-.36, .082, .049], [-.19, .106, .061],
    [.065, .074, .042], [.3, .018, .012],
  ];
  for (const [x, h, w] of sections) {
    const start = position.length / 3;
    for (let j = 0; j < 8; j++) {
      const a = j * PI / 4;
      position.push(x, h * cos(a), w * sin(a));
      if (!start) continue;
      const l = start + j, r = start + (j + 1) % 8;
      index.push(l - 8, r - 8, r, l - 8, r, l);
    }
  }
  function fin(...points) {
    const first = position.length / 3;
    position.push(...points);
    for (let j = 2; j < points.length / 3; j++) index.push(first, first + j - 1, first + j);
  }
  for (const s of [-1, 1]) {
    fin(.26, 0, 0, .35, .056 * s, 0, .51, .126 * s, 0, .399, 0, 0);
    fin(-.27, -.01, .05 * s, -.17, -.02, .055 * s, -.06, -.085, .105 * s);
  }
  fin(-.18, .092, 0, -.034, .154, 0, .016, .073, 0);
  const g = new THREE.BufferGeometry();
  g.setIndex(index);
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.computeVertexNormals();
  return g;
}

function shoal(body, random, clock) {
  // A close stream sweeps across the fins, the second crests over the
  // shoulders, and the smallest fish break away behind the tail.
  const fish = [];
  function current(count, length, duration, spread, path) {
    const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)));
    for (let i = 0; i < count; i++) {
      const angle = random() * 2 * PI, radius = Math.sqrt(random()) * spread;
      const u = (i + random()) / count;
      fish.push({
        curve, y: radius * cos(angle), z: 1.66 * radius * sin(angle),
        length: length * (.66 + .63 * random()), duration, angle,
        phase: u + .049 * sin(4 * PI * u + 1.2) + .011 * sin(10 * PI * u),
      });
    }
  }
  current(76, .161, 10.8, .22, [
    [2.27,-.12,1.88], [1.43,-.38,1.66], [.62,-.82,1.74], [-.14,-1.03,1.78],
    [-.91,-1.08,1.56], [-1.69,-.89,1.13], [-2.28,-.58,.42], [-2.49,-.48,-.55], [-1.68,-.61,-1.6],
  ]);
  current(81, .135, 12.5, .23, [
    [1.56,.04,-1.56], [1.46,.82,-1.15], [.91,1.15,-.48], [.26,1.17,.21],
    [-.54,1.03,.45], [-1.28,.91,.32], [-1.99,.86,-.25], [-2.42,.74,-1.03], [-2.32,.22,-1.71],
  ]);
  current(45, .105, 7.6, .16, [
    [-.23,-.52,-1.75], [.75,-.88,-1.55], [1.62,-.92,-1.14], [2.42,-.73,-1.55], [2.98,-.14,-1.83],
  ]);
  const geometry = sardine();
  geometry.setAttribute('phase', new THREE.InstancedBufferAttribute(new Float32Array(fish.map(f => f.angle)), 1));
  const school = new THREE.InstancedMesh(geometry, new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {swim: clock},
    vertexShader: `
      uniform float swim;
      attribute float phase;
      varying vec3 vBody, vSilver;
      void main() {
        vBody = position;
        vec3 p = position;
        float kick = swim * (11. + phase) + phase * 7. - p.x * 5.;
        float bend = smoothstep(-.24,.54,p.x);
        p.z += .125 * bend * sin(kick);
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        vec3 n = normal;
        n.x -= .36 * bend * sin(kick) * n.z;
        n = normalize(normalMatrix * mat3(instanceMatrix) * n);
        float flash = pow(abs(dot(n, normalize(vec3(.28,.38,1.)))), 12.);
        float blue = .5 + .5 * cos(phase + 3. * n.y);
        vec3 flank = mix(vec3(.17,.58,.88),vec3(.57,.92,.86),blue);
        float depth = smoothstep(-1.7,1.5,instanceMatrix[3].z);
        vSilver = (flank + vec3(.83,.98,1.) * flash) * (.34 + .66 * depth);
      }
    `,
    fragmentShader: `
      varying vec3 vBody, vSilver;
      void main() {
        float back = smoothstep(.01,.097,vBody.y);
        vec3 color = mix(vSilver,vec3(.006,.063,.19),back);
        color *= 1. - .44 * smoothstep(.28,.39,vBody.x);
        color += vec3(.25,.48,.65) * (1. - smoothstep(.003,.025,abs(vBody.y-.011)));
        float eye = length(vBody.xy - vec2(-.373,.025));
        color *= smoothstep(.017,.029,eye);
        gl_FragColor = vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }), fish.length);
  school.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  school.frustumCulled = false;
  body.add(school);

  const p = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3();
  const m = new THREE.Matrix4(), size = new THREE.Vector3();
  return t => {
    for (let i = 0; i < fish.length; i++) {
      const f = fish[i];
      const time = f.phase + (t - 6) / f.duration;
      const u = time - Math.floor(time);
      // Taper to nothing at both ends of each stream, including in WebXR.
      const s = f.length * smooth(u, 0, .1) * (1 - smooth(u, .89, 1));
      const eddy = u * 12 - t * 1.31;
      const bank = .45 * sin(eddy) + .29 * cos(f.angle * 2 + t * 1.76);
      f.curve.getPoint(u, p);
      f.curve.getPoint(Math.min(1, u + .003), x);
      x.subVectors(p, x).normalize();
      x.y += .11 * cos(eddy + f.angle);
      x.normalize();
      z.crossVectors(x, y.set(0, cos(bank), sin(bank))).normalize();
      y.crossVectors(z, x);
      p.y += f.y + .058 * sin(eddy + f.angle);
      p.z += f.z + .079 * cos(eddy);
      m.makeBasis(x, y, z).scale(size.setScalar(s)).setPosition(p);
      school.setMatrixAt(i, m);
    }
    school.instanceMatrix.needsUpdate = true;
  };
}

// Thin, twisting sheets shed from the trailing edges. Their broad translucent
// folds and finer threads of refracted light are drawn together in one pass.
function slipstream(body, texture, clock) {
  const position = [], flow = [], uv = [], index = [];
  function veil(x, y, z, reach, rise, width, phase) {
    const start = position.length / 3;
    for (let i = 0; i <= 42; i++) {
      for (let j = 0; j < 4; j++) {
        position.push(x, y, z);
        uv.push(i / 42, j / 3 * 2 - 1);
        flow.push(reach, rise, width, phase);
        if (i && j) {
          const k = start + i * 4 + j;
          index.push(k - 5, k - 1, k, k - 5, k, k - 4);
        }
      }
    }
  }
  for (const s of [-1, 1]) {
    veil(.325, -1.12, 1.16 * s, 2.49, .54, .21, 1.6 * s);
    veil(.315, -1.11, 1.16 * s, 1.93, .23, .093, 3.9 * s);
    veil(2.60, .08, 1.25 * s, .89, -.14, .14, 2.4 * s);
    veil(2.43, .06, .88 * s, 1.15, -.08, .11, 5.5 * s);
    veil(-.59, .47, .384 * s, 2.98, .18, .155, .43 * s);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 4));
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending,
    transparent: true, depthWrite: false,
    uniforms: {swim: clock, ocean: {value: texture}},
    vertexShader: swimGLSL + `
      attribute vec4 flow;
      varying vec3 vFlow;
      void main() {
        vFlow = vec3(uv,flow.w);
        float lag = uv.x * flow.x;
        vec3 p = stroke(position,swim - lag * .74);
        float curl = 4.8 * lag - swim * 1.83 + flow.w;
        float roll = flow.w + sin(curl * .67) + uv.y * .57;
        float width = flow.z * (.25 + 1.45 * sqrt(uv.x));
        p.x += lag;
        p.y += uv.x * (flow.y + .156 * sin(curl)) + width * uv.y * cos(roll);
        p.z += uv.x * (.28 * sign(position.z) + .17 * cos(curl)) + width * uv.y * sin(roll);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
      }
    `,
    fragmentShader: `
      uniform sampler2D ocean;
      uniform float swim;
      varying vec3 vFlow;
      void main() {
        float u = vFlow.x;
        vec2 st = vec2(u * .63 - swim * .21, vFlow.y * .29 + vFlow.z);
        vec2 water = texture2D(ocean, st).rg;
        float fold = abs(vFlow.y + (water.y - .5) * .32 + .23 * sin(st.x * 24. + vFlow.z));
        float thread = 1. - smoothstep(.0,.19,fold);
        float fade = smoothstep(0.,.082,u) * (1. - smoothstep(.21,1.,u));
        fade *= 1. - smoothstep(.46,1.,abs(vFlow.y));
        float alpha = fade * (.028 + .16 * water.y + .32 * water.x + .3 * thread * water.y);
        gl_FragColor = vec4(mix(vec3(.006,.27,1.),vec3(.13,.82,1.),thread),alpha);
        #include <colorspace_fragment>
      }
    `,
  }));
  mesh.frustumCulled = false;
  body.add(mesh);
}

function wake(root, random, clock) {
  const count = 950;
  const g = new THREE.BufferGeometry();
  const coords = new Float32Array(count * 3);
  for (let i = 0; i < coords.length; i++) coords[i] = random();
  g.setAttribute('position', new THREE.BufferAttribute(coords, 3));
  const mat = new THREE.PointsMaterial({color: 0x95efff, blending: THREE.AdditiveBlending,
    size: 1, sizeAttenuation: false, transparent: true, depthWrite: false});
  mat.onBeforeCompile = shader => {
    shader.uniforms.seconds = clock;
    shader.vertexShader = 'uniform float seconds; varying float opacityWave;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', `
        float age = fract(position.z + seconds * (.22 + .24 * position.y));
        float ring = position.x * 6.283185;
        float surge = smoothstep(.64, 1.34, seconds) * (1. - smoothstep(1.6, 3.56, seconds));
        float radius = (.55 + .92 * age + surge * .62) * (.8 + .37 * position.y);
        vec3 transformed = vec3(-1.42 + age * 4.7, .67 * radius * sin(ring) - .85 * age * age, radius * cos(ring));
        transformed.y += .35 * sin(age * 4.7 - seconds * 1.7);
        transformed.x += .34 * sin(position.y * 12.);
        opacityWave = (.49 + .29 * sin(seconds * 4. + position.z * 782.)) * sin(age * 3.14159);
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
}

export function createModel({load, random}) {
  const texture = load('ocean');
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const clock = {value: 0};
  wake(body, random, clock);
  slipstream(body, texture, clock);
  const drift = shoal(body, random, clock);
  const mat = skin(texture, clock);
  const hit = [torso(), appendage(1, true), appendage(-1, true), appendage(1, false), appendage(-1, false)]
    .map(g => new THREE.Mesh(g, mat));
  body.add(...hit);
  face(body);
  return { root, hit, update(t) {
    clock.value = t;
    drift(t);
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
