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
    ink.addColorStop(0, '#d65304');
    ink.addColorStop(.12, '#ff8b0b');
    ink.addColorStop(.51, '#f56900');
    ink.addColorStop(.92, '#f77b03');
    ink.addColorStop(1, '#ca4501');
    g.fillStyle = ink;
    g.fillRect(0, 0, 1024, 1024);
    g.fillStyle = '#fff6db';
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
    glyph(512, 667, .81, 1.21,
      'M-6 159Q-3 127 -7 109Q-68 97 -81 0Q-10 25 -5 103Q-29 53 -63 23Q-14 82 0 118Q8 20 88 0Q76 91 8 110Q37 50 70 23Q11 64 2 159Z');

    // Stipple the printed aluminium and bake the tiniest beads into the ink.
    for (let i = 0; i < 21000; i++) {
      g.fillStyle = i % 2 ? '#fff5b726' : '#8c21001c';
      g.fillRect(rand() * 1024, rand() * 1024, 1, 1.5);
    }
    for (let i = 0; i < 1750; i++) {
      const x = rand() * 1024, y = rand() * 1024;
      const r = .5 + pow(rand(), 4) * 3.8;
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
    map: label(rand), metalness: .27, roughness: .31, envMapIntensity: .58,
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
  const dew = add(parent, new THREE.SphereGeometry(1, 7, 5), new THREE.MeshStandardMaterial({
    color: 0xffebe0, roughness: .09, metalness: .53, transparent: true,
    opacity: .52, depthWrite: false, envMapIntensity: 1.05,
  }), 113);
  const bead = new THREE.Object3D();
  for (let i = 0; i < dew.count; i++) {
    const a = (rand() - .5) * 4.55, y = rand() * 1.55 - .85;
    const r = (.004 + pow(rand(), 3) * .016) * (abs(a) < 1.1 && y > -.13 && y < .43 ? .51 : 1);
    bead.position.set(.436 * sin(a), y, .436 * cos(a));
    bead.rotation.y = a;
    bead.scale.set(r, r * (1 + rand() * .6), .77 * r);
    bead.updateMatrix();
    dew.setMatrixAt(i, bead.matrix);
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
    g.fillStyle = '#ff7801';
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
    map: skin, bumpMap: skin, bumpScale: .015, roughness: .41, envMapIntensity: .47,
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
    map, bumpMap: map, bumpScale: .009, roughness: .28, envMapIntensity: .51,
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
    [faces, 0, -.86, -.31, .35, .275, 1.98, -.29, -.28],
    [faces, 1, .905, .365, .175, .238, 1.32, .5, .39],
    [fruit, 0, -.705, .61, -.075, .195, .31, .16, -.42],
    [fruit, 1, .675, -.68, .19, .154, -.4, -.14, .36],
    [leaves, 0, -.643, .742, -.018, .285, .4, .24, .97],
    [leaves, 1, .633, -.571, .213, .255, .14, -.27, -1.36],
    [leaves, 2, -.84, .015, .35, .33, .15, -.41, .66],
    [leaves, 3, .63, .671, -.14, .34, .21, -.52, -.9],
    [leaves, 4, 1.095, -.29, -.16, .267, .85, .05, -.43],
    [leaves, 5, -.73, -.745, -.025, .28, -.68, .6, 1.93],
  ];
  return t => {
    for (const [mesh, i, x, y, z, r, tilt, turn, spin] of poses) {
      const phase = x * 3 + i;
      const s = Math.max(0, Math.min(1, (t - 1.1 - i * .07) / 2.46));
      const flight = 1 - (1 - s) ** 3;
      const arc = 4 * s * (1 - s);
      const drift = sin(t * 1.27 + phase);
      item.position.set(x * (flight + .14 * arc), lerp(.59, y, flight) + arc * .43 + drift * .029,
        lerp(.26, z, flight) + arc * (.2 * sin(phase)));
      item.scale.setScalar(r * ease(s, 0, .25));
      item.rotation.set(tilt + (1 - flight) * 4 + .08 * drift, turn + .14 * cos(t + phase),
        spin + (1 - flight) * phase + .07 * drift, 'ZXY');
      item.updateMatrix();
      mesh.setMatrixAt(i, item.matrix);
      if (mesh === faces) skins.setMatrixAt(i, item.matrix);
    }

    // The leading wheel tumbles out through the lens. Its final arc clears
    // even a long-lens view; remove it from the batch after the fly-by.
    const s = THREE.MathUtils.clamp((t - 1) / 1.65, 0, 1);
    faces.count = skins.count = s > 0 && s < 1 ? 3 : 2;
    item.position.set(.09 - .95 * s + 4.7 * s ** 3, .8 + 1.64 * s - 4.75 * s ** 2,
      .73 + 3.9 * s ** 1.5);
    item.rotation.set(.49 + 2.7 * s, -.37 * cos(s * PI), 3.4 * s, 'ZXY');
    item.scale.setScalar(ease(s, 0, .23) * (.225 + .67 * s ** 2));
    item.updateMatrix();
    faces.setMatrixAt(2, item.matrix);
    skins.setMatrixAt(2, item.matrix);
    for (const mesh of sets) mesh.instanceMatrix.needsUpdate = true;
  };
}

// A closed sweep, not a transparent billboard: fold the cross-section back
// around the bottom lip, with a scalloped, thinning edge and pinched fingers.
function splash(rand) {
  const n = 180, sides = 14;
  const vertices = [], colors = [], index = [], tips = [];
  const juice = new THREE.Color(0xe05200), edge = new THREE.Color(0xffc53b);
  for (let i = 0; i <= n; i++) {
    const u = i / n, a = lerp(-2.56, 2.46, u);
    const wing = ease(abs(a), .42, 1.64);
    const ridge = pow(.5 + .5 * sin(19 * a + 1.37 * cos(9 * a)), 5);
    const finger = ridge * wing;
    const width = (.04 + wing * (.076 + .047 * sin(a * 8)) + rand() ** 3 * .041) * pow(sin(PI * u), .47);
    const r = .659 + .13 * wing + .017 * sin(11 * a) + .06 * sin(4 * a);
    const y = -.764 + .195 * a * a + .037 * sin(6 * a) + wing * (.142 + .13 * sin(5 * a));
    for (let j = 0; j < sides; j++) {
      const b = tau * j / sides;
      const h = cos(b), lip = pow(.5 + .5 * h, 3);
      const fold = .026 * sin(b) * (1.25 + .48 * cos(23 * a)) + .026 * h * h;
      const radius = r + fold + wing * (.071 * h + .266 * lip * finger) + .018 * sin(33 * a + h * 5);
      const x = radius * sin(a), z = radius * cos(a);
      const height = y + h * width + rand() * .019 + (.06 + .26 * finger) * lip * wing;
      vertices.push(x, height, z);
      if (j === 0 && i % 2 === 0) tips.push([x, height, z]);
      const tint = juice.clone().lerp(edge, .04 + lip * .59 + .31 * rand());
      colors.push(tint.r, tint.g, tint.b);
      if (i < n) {
        const v = i * sides + j, next = i * sides + (j + 1) % sides;
        index.push(v, v + sides, next, next, v + sides, next + sides);
      }
    }
  }

  for (let j = 1; j < sides - 1; j++) {
    const end = n * sides;
    index.push(0, j, j + 1, end, end + j + 1, end + j);
  }
  // Tapering jets on both sides split away from the sheet into hanging
  // droplets. Append all rings to the same indexed batch as the splash.
  for (const side of [-1, 1]) {
    for (let k = 0; k < 10; k++) {
      const tip = tips[side < 0 ? 3 + k * 3 : 87 - k * 3];
      const base = vertices.length / 3;
      const height = .12 + rand() * .35;
      const span = .05 + rand() * .32;
      const bend = rand() * .32 - .16;
      for (let step = 0; step <= 13; step++) {
        const f = step / 13;
        const x = tip[0] + side * (span * f + bend * .55 * sin(f * PI));
        const y = tip[1] + height * f * (1.55 - f * .55) + .017 * sin(4 * f + k);
        const z = tip[2] + bend * f;
        const thick = (.005 + .03 * (1 - f) ** 4 + .012 * (step === 12 ? 1 : 0)) * (step === 13 ? 0 : 1);
        for (let j = 0; j < 6; j++) {
          const angle = tau * j / 6;
          vertices.push(x + thick * sin(angle), y - side * thick * sin(angle) * .37, z + thick * cos(angle));
          const tint = juice.clone().lerp(edge, rand() * .42 + .45 * f);
          colors.push(tint.r, tint.g, tint.b);
          if (step < 13) {
            const v = base + 6 * step + j, next = base + 6 * step + (j + 1) % 6;
            index.push(v, next, v + 6, next, next + 6, v + 6);
          }
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return { geometry, tips };
}

function soda(parent, rand) {
  const { geometry, tips } = splash(rand);
  const liquid = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .12, metalness: .23, envMapIntensity: .7,
    emissive: 0x611900, emissiveIntensity: .6, side: THREE.DoubleSide,
  });
  const wave = add(parent, geometry, liquid);
  const drop = new THREE.Object3D();
  const spray = add(wave, new THREE.IcosahedronGeometry(1), new THREE.MeshStandardMaterial({
    color: 0xffbc49, roughness: .155, metalness: .25, envMapIntensity: .82,
  }), 165);
  for (let i = 0; i < spray.count; i++) {
    const j = Math.floor(34 * rand());
    const tip = tips[i % 2 ? j : tips.length - 1 - j];
    drop.position.set(tip[0] + (rand() - .5) * .33, tip[1] + rand() * .43, tip[2] + .36 * rand());
    drop.scale.setScalar(.003 + rand() ** 2 * .012);
    drop.updateMatrix();
    spray.setMatrixAt(i, drop.matrix);
  }
  const specs = Array.from({ length: 184 }, (_, i) => ({
    tip: tips[Math.floor(rand() * tips.length)], burst: i < 56, phase: rand(),
    speed: .22 + rand() * .25, radius: .004 + rand() ** 2 * .024,
    reach: rand() * .36, height: .12 + .72 * rand(), angle: rand() * tau,
  }));
  const bubbles = add(parent, new THREE.SphereGeometry(1, 6, 4),
    new THREE.MeshStandardMaterial({ roughness: .12, metalness: .21, envMapIntensity: .82 }), specs.length);
  bubbles.frustumCulled = false;
  specs.forEach((_, i) => bubbles.setColorAt(i, new THREE.Color().setHSL(.035 + .06 * rand(), 1, .4 + .18 * rand())));
  return t => {
    const rise = ease(t, 1.04, 1.84);
    const settle = 1 - ease(t, 1.84, 3.67);
    const scale = rise * (1 + .09 * settle + .012 * sin(1.83 * t));
    wave.visible = rise > 0;
    wave.position.y = .67 * (1 - rise) + .02 * sin(1.66 * t);
    wave.rotation.y = -.53 * settle + .045 * sin(.93 * t);
    wave.scale.set(scale, rise * (1 + .13 * settle + .022 * cos(1.71 * t)), scale);
    wave.updateMatrix();
    for (let i = 0; i < specs.length; i++) {
      const { tip, burst, phase, speed, radius, reach, height, angle } = specs[i];
      let size;
      if (burst) {
        const s = THREE.MathUtils.clamp((t - .975 - phase * .15) / (1 + height), 0, 1);
        const distance = (reach + .77) * s * 1.47;
        drop.position.set(.09 + cos(angle) * distance, .8 + (1.85 + height * 3) * s - 5.5 * s * s,
          .73 + sin(angle) * distance);
        size = radius * sin(s * PI);
        drop.rotation.z = angle + t;
      } else {
        const s = (t * speed + phase) % 1;
        drop.position.set(...tip).applyMatrix4(wave.matrix);
        const out = Math.sign(tip[0]);
        drop.position.x += out * reach * s;
        drop.position.y += height * s * (1.6 - s) * (.45 + abs(tip[0]));
        drop.position.z += reach * s * cos(angle);
        size = scale * radius * sin(PI * s);
        drop.rotation.z = -out * (.1 + reach * 2);
      }
      drop.scale.set(size, size * (1 + .79 * phase), size);
      drop.updateMatrix();
      bubbles.setMatrixAt(i, drop.matrix);
    }
    bubbles.instanceMatrix.needsUpdate = true;
    bubbles.visible = t > .975;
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
    pack.position.y = -.31 * (1 - enter) - .13 * (recoil - settle) + .023 * sin(1.46 * t);
    pack.rotation.set(
      -.18 + .78 * lift - .95 * recoil + .24 * settle + .035 * sin(t),
      -1.19 * (1 - enter) + .078 * sin(1.09 * t),
      .33 * (1 - enter) - .11 * lift - .32 * recoil + .16 * settle + .035 * cos(1.2 * t),
      'ZXY',
    );
    animate(t);
    citrus(t);
    fizz(t);
  }
  update(0);
  return { root, update, hit };
}
