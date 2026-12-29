import * as THREE from 'three';

const { PI, sin, cos, abs, pow } = Math;
const tau = PI * 2;
const ease = THREE.MathUtils.smoothstep;
const lerp = THREE.MathUtils.lerp;
const metal = (color, roughness = .25) =>
  new THREE.MeshStandardMaterial({ color, metalness: .88, roughness, envMapIntensity: .63 });

function add(parent, geometry, material, count) {
  const mesh = count ? new THREE.InstancedMesh(geometry, material, count)
    : new THREE.Mesh(geometry, material);
  parent.add(mesh);
  return mesh;
}

function turned(profile, segments = 64) {
  return new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), segments, PI);
}

function paint(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// Outlined custom type keeps the pack identical on iOS and Android. The ends
// are expanded horizontally to compensate for the curvature of the cylinder.
function label(rand) {
  return paint(1024, g => {
    const ink = g.createLinearGradient(0, 0, 0, 1024);
    ink.addColorStop(0, '#bb2900');
    ink.addColorStop(.22, '#f54500');
    ink.addColorStop(.54, '#f86000');
    ink.addColorStop(.88, '#ff9809');
    ink.addColorStop(1, '#db4600');
    g.fillStyle = ink;
    g.fillRect(0, 0, 1024, 1024);
    // Gold keylines, a sunburst at the foot and three small soda bubbles.
    g.fillStyle = '#ffe49b';
    for (const y of [117, 126, 954, 963]) g.fillRect(0, y, 1024, y % 2 ? 4 : 2);
    g.fillStyle = '#ffcd4645';
    for (let i = -18; i <= 18; i++) {
      const x = i * 30;
      g.beginPath();
      g.moveTo(512 + x * .5, 970);
      g.lineTo(512 + x - 4, 648 + 40 * cos(i * .5));
      g.lineTo(512 + x + 4, 648 + 40 * cos(i * .5));
      g.fill();
    }
    g.fillStyle = '#fff7df';
    const glyph = (x, y, sx, sy, d) => {
      g.save();
      g.translate(x, y);
      g.scale(sx, sy);
      g.fill(new Path2D(d), 'evenodd');
      g.restore();
    };
    const G = 'M50 39H30V21Q30 15 25 15T20 21V79Q20 85 25 85T30 79V61H25V46H50V77Q50 101 25 101T0 77V23Q0 -1 25 -1T50 23Z';
    const Y = 'M0 0H21L28 38L35 0H56L38 59V100H18V59Z';
    const U = 'M0 0H20V79Q20 85 25 85T30 79V0H50V77Q50 101 25 101T0 77Z';
    const L = 'M0 0H20V83H42V100H0Z';
    const B = 'M0 0H26Q49 0 49 21V31Q49 44 38 48Q51 51 51 67V78Q51 100 28 100H0ZM20 16V41H24Q30 41 30 34V23Q30 16 24 16ZM20 56V84H25Q31 84 31 77V63Q31 56 25 56Z';
    const I = 'M0 0H20V100H0Z';
    const T = 'M0 0H50V17H35V100H15V17H0Z';
    for (const [d, x, scale] of [[G, 322, 1.28], [Y, 390, 1], [U, 450, 1],
      [L, 506, .98], [B, 553, 1], [I, 610, 1.12], [T, 638, 1.24]]) {
      glyph(512 + (x - 512) * .82, 286, scale * .82, 1.96, d);
    }
    const J = 'M48 0H70V64Q70 101 35 101Q0 101 0 66H22Q22 82 35 82Q48 82 48 64Z';
    const E = 'M0 0H71V19H22V40H66V58H22V81H71V100H0Z';
    for (const [d, x] of [[J, 449], [E, 482], [J, 515],
      ['M0 0H22V62Q22 82 39 82T56 62V0H78V62Q78 101 39 101T0 62Z', 548]]) {
      glyph(x, 524, .35, .55, d);
    }
    for (const [x, y, r] of [[487, 225, 5], [513, 200, 9], [535, 229, 6]]) {
      g.beginPath();
      g.ellipse(x, y, r, r * 1.46, 0, 0, tau);
      g.fill();
    }
    g.fillRect(383, 550, 51, 4);
    g.fillRect(590, 550, 51, 4);
    glyph(512, 621, .56, .62,
      'M-6 159Q-3 127 -7 109Q-68 97 -81 0Q-10 25 -5 103Q-29 53 -63 23Q-14 82 0 118Q8 20 88 0Q76 91 8 110Q37 50 70 23Q11 64 2 159Z');
    g.save();
    g.translate(512, 783);
    g.scale(1, 1.46);
    g.strokeStyle = '#fff7df';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(0, 0, 58, 0, tau);
    g.stroke();
    for (let i = 0; i < 9; i++) {
      g.rotate(tau / 9);
      glyph(0, 0, 1, 1, 'M9 0Q9 -2 39 -11Q49 -14 49 0T39 11Q9 2 9 0Z');
    }
    g.restore();

    // Stipple the printed aluminium and bake the tiniest beads into the ink.
    for (let i = 0; i < 21000; i++) {
      g.fillStyle = i % 2 ? '#fff5b726' : '#8c21001c';
      g.fillRect(rand() * 1024, rand() * 1024, 1, 1.5);
    }
    for (let i = 0; i < 1750; i++) {
      const x = rand() * 1024, y = rand() * 1024;
      const r = .55 + pow(rand(), 4) * 4.6;
      if (abs(x - 512) < 185 && y > 280 && y < 580 && r > 2) continue;
      g.fillStyle = '#73210065';
      g.beginPath();
      g.ellipse(x, y, r, 1.52 * r, 0, 0, tau);
      g.fill();
      g.fillStyle = '#fff0a1ab';
      g.beginPath();
      g.ellipse(x, y + r * .57, r * .76, r * .8, 0, 0, tau);
      g.fill();
      g.fillStyle = '#fffff7ea';
      g.fillRect(x - .59 * r, y - 1.13 * r, r * .63, r * .83);
    }
  });
}

function canister(parent, rand) {
  const body = turned([
    [.366, -.942], [.403, -.925], [.422, -.916], [.433, -.902],
    [.437, -.88], [.437, .718], [.433, .752], [.421, .783],
    [.389, .835], [.362, .89], [.358, .917], [.362, .945], [.37, .955],
  ], 80);
  const { uv, position } = body.attributes;
  for (let i = 0; i < position.count; i++) uv.setY(i, (position.getY(i) + .942) / 1.897);
  const shell = add(parent, body, new THREE.MeshStandardMaterial({
    map: label(rand), metalness: .29, roughness: .25, envMapIntensity: .65,
  }));
  const satin = metal(0xe4e2dd);
  const bottom = add(parent, turned([
    [0, -.949], [.27, -.96], [.293, -.975], [.307, -.997], [.322, -1],
    [.334, -.997], [.35, -.965], [.37, -.943], [.414, -.922],
    [.426, -.917], [.428, -.909],
  ]), satin);
  const lid = add(parent, turned([
    [.358, .94], [.374, .946], [.383, .957], [.384, .984], [.38, .995],
    [.369, 1], [.355, .997], [.35, .987], [.347, .958], [.34, .945],
    [.328, .94], [.317, .946], [.305, .961], [.294, .966], [0, .966],
  ]), satin);
  const channel = add(parent, new THREE.TorusGeometry(.328, .005, 6, 64), metal(0x555457));
  channel.rotation.x = PI / 2;
  channel.position.y = .943;

  // The scored panel falls into the can, leaving the dark recess exposed.
  const oval = new THREE.CylinderGeometry(.1, .1, .004, 32);
  const opening = add(parent, oval, new THREE.MeshStandardMaterial({ color: 0x251206 }));
  opening.position.set(0, .966, .159);
  opening.scale.z = 1.17;
  const seal = add(parent, oval, metal(0xbfbdb5));
  seal.position.set(0, .969, .159);
  seal.scale.set(.96, 1, 1.13);
  const button = add(parent, turned([[.023, .971], [.023, .996], [.017, 1], [0, 1]], 24), satin);
  button.position.z = -.016;
  const outline = new THREE.Shape();
  outline.moveTo(-.08, 0);
  outline.bezierCurveTo(-.122, .306, .122, .306, .08, 0);
  outline.bezierCurveTo(.07, -.105, -.07, -.105, -.08, 0);
  const hole = new THREE.Path();
  hole.absellipse(0, .126, .052, .066, 0, tau);
  outline.holes.push(hole);
  const ring = new THREE.ExtrudeGeometry(outline, {
    depth: .009, bevelSize: .006, bevelThickness: .004, bevelSegments: 2, curveSegments: 10,
  });
  ring.rotateX(-PI / 2);
  const tab = add(parent, ring, metal(0xa3a9b6, .18));
  tab.position.y = .977;
  const glint = add(tab, new THREE.OctahedronGeometry(1),
    new THREE.MeshBasicMaterial({ color: 0xfffce3, toneMapped: false }));
  glint.position.set(.013, .026, -.22);
  const cross = add(glint, glint.geometry, glint.material);
  cross.scale.set(.11, 1, 7);

  // Domed dew catches reflections even when the pack is viewed edge-on.
  const dew = add(parent, new THREE.SphereGeometry(1, 7, 5), sodaGlass(), 113);
  dew.renderOrder = 1;
  const bead = new THREE.Object3D();
  for (let i = 0; i < dew.count; i++) {
    const a = (rand() - .5) * 4.55, y = rand() * 1.55 - .85;
    const r = (.005 + pow(rand(), 3) * .018) * (abs(a) < 1.1 && y > -.16 && y < .43 ? .44 : 1);
    bead.position.set(.436 * sin(a), y, .436 * cos(a));
    bead.rotation.y = a;
    bead.scale.set(r, r * (1 + rand() * .6), .77 * r);
    bead.updateMatrix();
    dew.setMatrixAt(i, bead.matrix);
    dew.setColorAt(i, new THREE.Color(.09, .2, 1));
  }
  return {
    hit: [shell, bottom, lid, tab],
    animate(t) {
      const lift = ease(t, .70, 1.01);
      tab.rotation.x = 1.11 * lift - .86 * ease(t, 1.04, 1.41);
      seal.scale.z = 1.13 * (1 - ease(t, .94, 1.018));
      seal.position.z = .046 + seal.scale.z * .1;
      seal.visible = t < 1.018;
      const flash = sin(PI * ease(t, .62, 1.04));
      glint.visible = flash > .001;
      glint.scale.set(.164 * flash, .019 * flash, .019 * flash);
      glint.rotation.y = t * 4;
    },
  };
}

// Layers of pulp, juice sacs and pith; the same map supplies the microscopic
// wet relief, with large-scale curvature supplied by the actual cut surfaces.
function flesh(rand) {
  return paint(512, g => {
    g.translate(256, 256);
    g.fillStyle = '#ff9611';
    g.fillRect(-256, -256, 512, 512);
    function disk(radius, color, variation) {
      g.fillStyle = color;
      g.beginPath();
      for (let i = 0; i < 360; i++) {
        const a = i * tau / 360;
        const r = radius + variation * (sin(7 * a) + rand() - .5);
        g.lineTo(r * cos(a), r * sin(a));
      }
      g.closePath();
      g.fill();
    }
    disk(248, '#ffd567', 2);
    disk(244, '#ffebac', 3);
    disk(224, '#ffbc33', 5);
    disk(218, '#ef7302', 4);
    for (let i = 0; i < 3800; i++) {
      const a = rand() * tau, r = 11 + Math.sqrt(rand()) * 226;
      const x = r * cos(a), y = r * sin(a);
      const length = r > 218 ? rand() * 5 : 4 + rand() * 11;
      const width = 1 + rand() * 4;
      const direction = a + rand() * .9 - .45;
      g.fillStyle = r > 218 ? '#fff8c994' :
        ['#ffac1877', '#e84b006f', '#ffc3327c', '#ed610284'][i % 4];
      g.beginPath();
      g.ellipse(x, y, length, width, direction, 0, tau);
      g.fill();
      g.strokeStyle = i % 7 === 0 ? '#fff6bdcc' : '#ffe68866';
      g.lineWidth = rand() * 1.6;
      g.beginPath();
      g.ellipse(x, y, length, width, direction, .18, 1 + rand() * 1.9);
      g.stroke();
    }
    for (let i = 0; i < 10; i++) {
      g.save();
      g.rotate(i * tau / 10 + rand() * .16);
      const kink = rand() * 17 - 8;
      g.fillStyle = '#fff6c4cf';
      g.beginPath();
      g.moveTo(0, -9);
      g.quadraticCurveTo(42, 1, 92, kink - 2);
      g.quadraticCurveTo(190, kink - 5, 227, -3);
      g.quadraticCurveTo(201, kink - 1, 92, kink + 1);
      g.quadraticCurveTo(36, 2, 0, 8);
      g.fill();
      g.restore();
    }
    disk(16, '#ffe99e', 7);
    disk(8, '#f3951d', 4);
  });
}

function peel(rand) {
  return paint(256, g => {
    const skin = g.createLinearGradient(0, 0, 0, 256);
    skin.addColorStop(0, '#c85100');
    skin.addColorStop(.23, '#ff9809');
    skin.addColorStop(.64, '#ff7400');
    skin.addColorStop(1, '#ff9707');
    g.fillStyle = skin;
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5600; i++) {
      const x = rand() * 256, y = rand() * 256, r = rand() * 1.7;
      g.fillStyle = '#b7380070';
      g.fillRect(x, y, r, r);
      g.fillStyle = '#ffd040aa';
      g.fillRect(x, y + r, r, r * .67);
    }
  });
}

function foliage() {
  const geometry = new THREE.PlaneGeometry(1, 1, 10, 16);
  const p = geometry.attributes.position;
  const color = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * 2, y = p.getY(i) + .5;
    const arch = pow(sin(PI * y), .84);
    p.setXYZ(i, x * .21 * arch + y * y * .11, y,
      .15 * arch + (.09 * x * x + .12 * x * (y - .4)) * arch);
    const tint = new THREE.Color(x === 0 ? 0xb9d653 : x < 0 ? 0x50760a : 0x284b05);
    tint.multiplyScalar(.68 + .32 * y + .19 * cos(PI * i));
    color.push(tint.r, tint.g, tint.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function orchard(parent, rand) {
  const map = flesh(rand), skin = peel(rand);
  const rind = new THREE.MeshStandardMaterial({
    map: skin, bumpMap: skin, bumpScale: .018, roughness: .34, envMapIntensity: .68,
  });
  const discs = turned([
    [0, -.207], [.32, -.196], [.81, -.192], [.965, -.198],
    [.965, .198], [.81, .192], [.32, .196], [0, .207],
  ], 48);
  const { uv, position } = discs.attributes;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, .5 + position.getX(i) * .507, .5 + position.getZ(i) * .507);
  }
  const faces = add(parent, discs, new THREE.MeshStandardMaterial({
    map, bumpMap: map, bumpScale: .015, roughness: .2, envMapIntensity: .61,
    emissiveMap: map, emissive: 0xffc968, emissiveIntensity: .26,
  }), 3);
  const skins = add(parent, turned([
    [.962, -.198], [.985, -.191], [1, -.163], [1.01, -.037],
    [1.005, .129], [.99, .181], [.962, .198],
  ], 48), rind, 3);
  const mandarin = new THREE.SphereGeometry(1, 30, 19);
  const p = mandarin.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    p.setY(i, y * (.94 - .125 * pow(y, 24)));
  }
  mandarin.computeVertexNormals();
  const fruit = add(parent, mandarin, rind, 2);
  const leaves = add(parent, foliage(), new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .41, side: THREE.DoubleSide,
  }), 6);
  const item = new THREE.Object3D();
  const sets = [faces, skins, fruit, leaves];
  for (const mesh of sets) mesh.frustumCulled = false;

  // Angles are the tilt, turn and spin of the cut, not the camera.
  const poses = [
    [faces, 0, -.82, -.295, .59, .286, 1.79, -.29, -.51],
    [faces, 1, .87, .382, .31, .256, 1.17, .5, .39],
    [fruit, 0, -.705, .61, -.075, .195, .31, .16, -.42, -2.1],
    [fruit, 1, .675, -.68, .19, .154, -.4, -.14, .36, 3],
    [leaves, 0, -.643, .742, -.018, .285, .4, .24, .97, -2.1],
    [leaves, 1, .633, -.571, .213, .255, .14, -.27, -1.36, 3],
    [leaves, 2, -.84, .015, .35, .33, .15, -.41, .66],
    [leaves, 3, .63, .671, -.14, .34, .21, -.52, -.9],
    [leaves, 4, 1.095, -.29, -.16, .267, .85, .05, -.43],
    [leaves, 5, -.73, -.745, -.025, .28, -.68, .6, 1.93],
  ];
  return t => {
    for (const [mesh, i, x, y, z, r, tilt, turn, spin, phase = x * 3 + i] of poses) {
      const s = Math.max(0, Math.min(1, (t - 1.1 - i * .07) / 2.46));
      const flight = 1 - (1 - s) ** 3;
      const arc = 4 * s * (1 - s);
      const drift = sin(t * 1.27 + phase);
      const bob = pulse(t - .18 + x * .25) * flight;
      item.position.set(x * (flight + .14 * arc + .055 * bob),
        lerp(.59, y, flight) + arc * .43 + drift * .052 + bob * .072,
        lerp(.26, z, flight) + arc * (.2 * sin(phase)) + .092 * drift);
      item.scale.setScalar(r * ease(s, 0, .25));
      item.rotation.set(tilt + (1 - flight) * 4 + .18 * drift, turn + .22 * cos(t + phase),
        spin + (1 - flight) * phase + .19 * drift + .31 * bob * x, 'ZXY');
      item.updateMatrix();
      mesh.setMatrixAt(i, item.matrix);
      if (mesh === faces) skins.setMatrixAt(i, item.matrix);
    }

    // Keep the near wheel on a glancing arc rather than intersecting the
    // camera plane. Ease it away for visitors watching from a side angle.
    const s = THREE.MathUtils.clamp((t - 1) / 1.92, 0, 1);
    faces.count = skins.count = s > 0 && s < 1 ? 3 : 2;
    item.position.set(.09 - .82 * s + 4.65 * s ** 3, .8 + 1.22 * s - 4.55 * s ** 2,
      .73 + 1.55 * ease(s, .04, .93));
    item.rotation.set(.49 + 2.7 * s, -.37 * cos(s * PI), 3.4 * s, 'ZXY');
    item.scale.setScalar(ease(s, 0, .28) * (.216 + .47 * s ** 2) * (1 - ease(s, .79, 1)));
    item.updateMatrix();
    faces.setMatrixAt(2, item.matrix);
    skins.setMatrixAt(2, item.matrix);
    for (const mesh of sets) mesh.instanceMatrix.needsUpdate = true;
  };
}

// Vertex/instance channels encode optical depth, the rolled meniscus and
// clear water content. Keep the studio reflections even on very thin film;
// no framebuffer sampling or transmission pass (including in WebXR).
function sodaGlass(sheet = false) {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: sheet, roughness: .105, envMapIntensity: 1.5,
    transparent: true, depthWrite: false, forceSinglePass: true,
    side: sheet ? THREE.DoubleSide : THREE.FrontSide,
  });
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <color_fragment>', `
        float density = vColor.r;
        float bead = vColor.g;
        float water = vColor.b;
        diffuseColor.rgb = mix(vec3(1.,.39,.017), vec3(.82,.081,.001), density);
        diffuseColor.rgb *= 1. - .93 * water;
      `)
      .replace('#include <opaque_fragment>', `
        vec3 eyeDir = normalize(vViewPosition);
        float grazing = 1. - abs(dot(normal, eyeDir));
        float rim = grazing * grazing;
        vec3 ray = reflect(-eyeDir, normal);
        float caustic = smoothstep(.63, .99, -ray.y) * (.6 + .4 * bead);
        float sparkle = smoothstep(.92, .997, dot(ray, vec3(-.52,.72,.46)));
        vec3 glints = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
        outgoingLight = .42 * outgoingLight + glints * (1.22 + 1.8 * rim);
        outgoingLight += diffuseColor.rgb * (.25 + .21 * bead);
        outgoingLight += vec3(1.,.54,.14) * (caustic + .19 * bead + .31 * rim) * (1. - water);
        outgoingLight += vec3(1.,.97,.87) * (sparkle * 2. + .67 * rim * rim + water * caustic);
        diffuseColor.a = min(.99, .38 + .45 * density + .14 * bead + .36 * rim
          + .48 * sparkle + .29 * caustic + max(glints.r,glints.b));
        #include <opaque_fragment>
      `);
  };
  return mat;
}

const pulse = t => (.5 + .5 * cos((t - 6) * tau / 3.75)) ** 4;

// A radial sheet flung out of the can. Independent crests travel along its
// circumference; the film thins, tears and curls back into a rounded lip.
function splash(parent, rand) {
  const columns = 232, film = 18, stride = film + 7;
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(columns * stride * 3), 3);
  position.setUsage(THREE.DynamicDrawUsage);
  const colors = [], indices = [], columnsData = [], apertures = [];
  const holes = [[18, 12, 2], [24, 15, 1], [31, 9, 1], [40, 14, 2], [52, 13, 1],
    [67, 15, 2], [88, 11, 1], [142, 14, 2], [157, 12, 1], [172, 15, 2],
    [184, 10, 1], [191, 13, 3], [199, 15, 1], [202, 10, 2], [214, 14, 2]];
  for (let i = 0; i < columns; i++) {
    const a = tau * (i / columns - .5);
    columnsData.push({ a, wobble: rand() - .5 });
    for (let j = 0; j < stride; j++) {
      const q = Math.min(j / film, 1);
      const thin = .14 * sin(18 * a - q * 4) + .08 * cos(41 * a + q * 9);
      const rim = j >= film ? 1 : .08 * rand();
      colors.push(THREE.MathUtils.clamp(.91 - .69 * q + thin + .17 * rim, .07, 1), rim, 0);
      if (j === stride - 1) continue;
      // Remove cells, not fragments: the sky and fruit are visible through
      // actual openings in the stretched, backlit part of the wave.
      if (holes.some(([x, y, r]) => abs(i + .5 - x) < r && abs(j + .5 - y) < 1)) continue;
      const k = i * stride + j, next = ((i + 1) % columns) * stride + j;
      indices.push(k, k + 1, next, next, k + 1, next + 1);
    }
  }
  // Pull the perimeter of each opening into an oval and collect a bead
  // on the rim. The rest of the surface still shares its grid vertices.
  for (const [x, y, r] of holes) {
    for (let u = -r; u <= r; u++) {
      for (let v = -1; v <= 1; v++) {
        if (!v && abs(u) < r) continue;
        const k = (x + u) * stride + y + v;
        apertures.push({ k, center: x * stride + y, scale: .96 / Math.hypot(u / r, v) });
        colors[k * 3 + 1] = .83;
      }
    }
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position', position);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const wave = add(parent, geometry, sodaGlass(true));
  wave.frustumCulled = false;
  wave.renderOrder = 2;

  function pose(object, t) {
    const rise = ease(t, 1, 1.62), fall = ease(t, 1.18, 2.07);
    const surge = pulse(t), blast = sin(PI * rise);
    object.position.set(.09 * (1 - rise), .78 * (1 - fall) + .28 * blast, .68 * (1 - rise));
    object.scale.setScalar(rise * (.94 + .06 * surge + .18 * (1 - fall)));
    object.rotation.y = -.98 * (1 - fall) + .14 * sin(1.39 * t);
    object.updateMatrix();
  }

  // Detached drops sample just the lip at their own launch time. This
  // keeps their flight ballistic without caching a previous frame.
  const launch = new THREE.Object3D();
  const profile = Array.from({ length: film + 1 }, (_, j) => {
    const q = j / film;
    return { q, bend: sin(PI * q), lift: q ** 1.52, taper: q ** 6 };
  });
  function column(t, i, target) {
    const { a, wobble } = columnsData[i];
    const side = ease(abs(a), .45, 1.66);
    const swell = pulse(t + .28 * sin(a));
    const curl = a + .16 * sin(t * 1.8);
    const high = (.5 + .5 * cos(curl - 2.13)) ** 9;
    const low = (.5 + .5 * cos(curl + 1.99)) ** 7;
    const crest = (1.13 * high + .81 * low) * (.66 + .34 * swell);
    const flow = sin(a * 7 - t * 3.1 + .9 * sin(4 * a + t));
    const lip = .5 + .5 * cos(21 * a + 1.64 * sin(8 * a - t * 1.68) + .91 * cos(5 * a + t));
    const jet = lip ** 6 * (.71 + .29 * cos(a * 11 + 3 * t));
    const kick = (.26 + .74 * side) * (.52 + .48 * swell);
    const level = -.69 + .145 * sin(a + .54) + .05 * sin(3 * a - t * 2);
    const reach = .45 + .1 * side + .07 * flow + .055 * cos(5 * a + t * 1.57);
    const height = crest + kick * (.18 * flow + .11 * sin(13 * a + t * 2.4));
    const twist = .22 * sin(t * 1.84 + a * 3) + .18;
    const base = i * stride;
    let x, y, z, angle;
    for (let j = target ? film : 0; j <= film; j++) {
      const { q, bend, lift, taper } = profile[j];
      const ripple = sin(25 * a + 8 * q - 3.6 * t + 1.7 * flow);
      const wake = sin(12 * a - 14 * q + 4.2 * t);
      const tip = taper * jet * kick;
      angle = a + twist * q + .032 * wake;
      const radius = .46 + reach * q + .13 * crest * bend
        + .027 * ripple + .015 * wake + .18 * tip;
      x = radius * sin(angle) - .13 * (1 - q);
      y = level + height * lift + .39 * tip
        + .082 * sin(PI * q * 1.74 + a * 3 + t * 1.93) * (.54 + .46 * side)
        + .024 * ripple + .019 * wake + .025 * wobble * q * q - .12 * (1 - side) * q;
      z = radius * cos(angle) * .87;
      if (target) {
        pose(launch, t);
        target.set(x, y, z).applyMatrix4(launch.matrix);
        return launch.scale.x;
      }
      position.setXYZ(base + j, x, y, z);
    }
    // The last six rows roll around the crest to catch fine highlights
    // even when the film itself is nearly edge-on to the lens.
    const edge = .011 + .006 * lip + .005 * sin(16 * a - t * 2.6);
    for (let j = 1; j <= 6; j++) {
      const b = j * tau / 6;
      const r = edge * (1 - cos(b));
      position.setXYZ(base + film + j, x + sin(angle) * r, y + edge * sin(b), z + cos(angle) * r);
    }
  }

  const centerPoint = new THREE.Vector3(), point = new THREE.Vector3();
  function update(t) {
    wave.visible = t > 1;
    if (!wave.visible) return;
    pose(wave, t);
    for (let i = 0; i < columns; i++) column(t, i);
    for (const { k, center, scale } of apertures) {
      centerPoint.fromBufferAttribute(position, center);
      point.fromBufferAttribute(position, k).lerp(centerPoint, 1 - scale);
      position.setXYZ(k, point.x, point.y, point.z);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
  }
  return { columns, column, update };
}

function soda(parent, rand) {
  const sheet = splash(parent, rand);
  const drops = add(parent, new THREE.SphereGeometry(1, 7, 5), sodaGlass(), 142);
  const mist = add(parent, new THREE.IcosahedronGeometry(1), drops.material, 322);
  const bead = new THREE.Object3D();
  const specs = [];
  for (const mesh of [drops, mist]) {
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    for (let i = 0; i < mesh.count; i++) {
      const fine = mesh === mist;
      const angle = tau * rand();
      const clear = fine && i % 3 === 0;
      mesh.setColorAt(i, new THREE.Color(.17 + rand() * .63, .7 + .3 * rand(), clear ? .82 : 0));
      specs.push({
        mesh, i, clear, phase: rand(), angle, speed: .46 + rand() * .53,
        radius: fine ? .003 + rand() ** 2 * .009 : .009 + rand() ** 2 * .024,
        reach: .07 + rand() * .42, height: .11 + .58 * rand(),
        tip: Math.floor(rand() * sheet.columns),
      });
    }
  }
  return t => {
    sheet.update(t);
    drops.visible = mist.visible = t > .98;
    if (!drops.visible) return;
    const blast = 1 - ease(t, 1.13, 2.42);
    const surge = pulse(t - .21);
    for (const { mesh, i, clear, phase, angle, speed, radius, reach, height, tip } of specs) {
      let size, stretch;
      if (i % 3 === 0 && t < 2.6) {
        const s = THREE.MathUtils.clamp((t - .98 - phase * .2) / (.92 + height * .68), 0, 1);
        const distance = (.78 + reach * 2) * s;
        bead.position.set(.09 + cos(angle) * distance, .78 + (1.4 + height * 3.6) * s - 5 * s * s,
          .68 + sin(angle) * distance);
        size = radius * sin(s * PI) * (1 + .62 * blast);
        stretch = 1 + 2.4 * (1 - s) ** 3;
        bead.rotation.z = -cos(angle) * s * PI;
      } else {
        const s = (t * speed + phase) % 1;
        const scale = sheet.column(t - s / speed, tip, bead.position);
        const out = THREE.MathUtils.clamp(bead.position.x * 3, -1, 1);
        const power = (.63 + .59 * surge) * (.46 + .54 * ease(abs(bead.position.x), .2, .8));
        bead.position.x += out * reach * s * power + .05 * sin(t * 3 + angle) * s;
        bead.position.y += clear ? s * (height + .76) : height * power * s * (3.6 - 4 * s);
        bead.position.z += reach * s * cos(angle);
        size = radius * scale * sin(PI * s) ** .49 * (.86 + .36 * surge);
        if (i % 3 === 0) size *= ease(t, 2.6, 3.22);
        stretch = clear ? 1 : 1 + phase * 1.25 * abs(1 - 2 * s);
        bead.rotation.z = -out * Math.atan2(reach, height * (3.6 - 8 * s));
      }
      bead.scale.set(size, size * stretch, size);
      bead.updateMatrix();
      mesh.setMatrixAt(i, bead.matrix);
    }
    drops.instanceMatrix.needsUpdate = mist.instanceMatrix.needsUpdate = true;
  };
}

export function createModel() {
  // Seed only at construction: scrubbing, replay and the still frame all
  // evaluate the same independent trajectories, without a simulation clock.
  let seed = 313;
  const rand = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
  const root = new THREE.Group();
  const pack = new THREE.Group();
  root.add(pack);
  const { hit, animate } = canister(pack, rand);
  const fruit = new THREE.Group(), spray = new THREE.Group();
  root.add(fruit, spray);
  const citrus = orchard(fruit, rand);
  const fizz = soda(spray, rand);
  function update(t, yaw = 0) {
    // The user grips the can, not the airborne juice. Each layer keeps its
    // own arc, with a little swirl imparted by the turning pack.
    fruit.rotation.y = -yaw + .38 * sin(yaw) + .13 * sin(t * 1.06);
    spray.rotation.y = -yaw + .16 * sin(yaw) + .09 * sin(t * 1.87);
    const enter = ease(t, 0, .74);
    const lift = ease(t, .14, .87);
    const recoil = ease(t, .98, 1.17);
    const settle = ease(t, 1.17, 3.61);
    pack.scale.setScalar(.56 + .44 * enter);
    const kick = settle * (pulse(t + .19) - pulse(t - .45));
    pack.position.y = -.31 * (1 - enter) - .13 * (recoil - settle) + .023 * sin(1.46 * t) + .055 * kick;
    pack.rotation.set(
      -.18 + .78 * lift - .95 * recoil + .24 * settle + .035 * sin(t),
      -1.19 * (1 - enter) + .078 * sin(1.09 * t) + .12 * kick,
      .33 * (1 - enter) - .11 * lift - .32 * recoil + .16 * settle + .05 * cos(1.2 * t) - .085 * kick,
      'ZXY',
    );
    animate(t);
    citrus(t);
    fizz(t);
  }
  update(0);
  return { root, update, hit };
}
