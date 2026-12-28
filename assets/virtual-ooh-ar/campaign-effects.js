import * as THREE from 'three';

// Seconds since reveal, in the same local coordinates as the hero. These effects
// stay attached to the placement, never to the screen or the camera feed.
const { sin, cos, PI, abs } = Math;
const add = THREE.AdditiveBlending;
export const ramp = (t, from, duration) => THREE.MathUtils.clamp((t - from) / duration, 0, 1);
const out = x => 1 - (1 - x) ** 3;
const smooth = (t, from, duration) => THREE.MathUtils.smoothstep(t, from, from + duration);

function paint(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function gradient(ctx, colors, endX, endY) {
  const fill = ctx.createLinearGradient(0, 0, endX, endY);
  colors.forEach((color, i) => fill.addColorStop(i / (colors.length - 1), color));
  return fill;
}

function breach({ sprite, rand, glow }) {
  const glass = sprite(paint(768, 768, ctx => {
    ctx.translate(384, 384);
    ctx.shadowColor = '#26caff';
    ctx.shadowBlur = 6;
    for (let i = 0; i < 23; i++) {
      ctx.rotate(.18 + rand() * .19);
      ctx.lineWidth = .6 + rand() * 2;
      ctx.strokeStyle = `rgba(182,242,255,${.25 + rand() * .7})`;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let j = 1; j <= 5; j++) {
        const x = (25 + rand() * 40) * j, y = (rand() - .5) * 44;
        ctx.lineTo(x, y);
        ctx.lineTo(x + 40, y - 50 * rand());
        ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
  }), 2, add);
  const shard = paint(112, 165, ctx => {
    ctx.fillStyle = gradient(ctx, ['#fff', '#b9f3ff36', '#53dfff9e', '#00417d66', '#ebfdff'], 95, 54);
    ctx.strokeStyle = '#d3fdff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(5, 4);
    ctx.lineTo(103, 61);
    ctx.lineTo(42, 160);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });
  const shards = Array.from({length: 42}, (_, i) => ({
    mesh: sprite(shard, i % 4 ? 3 : -1), a: rand() * PI * 2, size: 16 + rand() ** 2 * 99,
    velocity: 260 + rand() * 490, spin: rand() * 9 - 4, lag: rand() * .3,
  }));
  const falls = Array.from({length: 30}, () => ({
    mesh: sprite(glow, -1, add), x: rand() * 480 - 185, lag: rand(), speed: .5 + rand() * .6,
  }));
  const flash = sprite(glow, 3, add);
  return (t, subject) => {
    const swimming = out(ramp(t, .53, 2.4));
    const kick = sin(PI * ramp(t, .53, 1.6));
    subject.scale.setScalar(.24 + .76 * swimming + .14 * kick);
    subject.position.x += 205 * (1 - swimming);
    subject.position.y += 53 * kick - 32 * (1 - swimming);
    subject.rotation.y -= (1 - swimming) * 1.07;
    glass.position.x = flash.position.x = 195;
    glass.scale.setScalar(670 * out(ramp(t, 0, .65)));
    glass.material.opacity = 1 - smooth(t, .58, .45);
    flash.scale.setScalar(400 + 470 * kick);
    flash.material.opacity = sin(PI * ramp(t, .35, .64));
    for (const {mesh, a, size, velocity, spin, lag} of shards) {
      const p = ramp(t, .54 + lag, 1.85);
      mesh.visible = p > 0 && p < 1;
      if (!mesh.visible) continue;
      const r = velocity * (1 - (1 - p) ** 2);
      mesh.position.set(195 + r * cos(a), r * .8 * sin(a) - 440 * p * p, 160 * p);
      mesh.scale.set(size * (.08 + abs(cos(a + p * 11))), size * 1.3, 1);
      mesh.material.rotation = a + spin * p;
      mesh.material.opacity = 1 - smooth(p, .35, .6);
    }
    for (const {mesh, x, lag, speed} of falls) {
      const p = (lag + t * speed) % 1;
      mesh.position.set(x + 9 * sin(t + x), -30 - 400 * p * p, -12);
      mesh.scale.set(4 + 17 * lag, 120 + 220 * p, 1);
      mesh.material.opacity = swimming * sin(p * PI) * (.11 + .6 * (1 - smooth(t, 2, 2)));
    }
    return smooth(t, .24, .55);
  };
}

function pop({ sprite, load, subject, glow }) {
  const juice = sprite(load('splash'), -1, undefined, subject);
  const slice = load('citrus');
  const fruit = Array.from({length: 8}, (_, i) => sprite(slice, i % 3 ? 2 : -1));
  const fizz = sprite(glow, 3, add, subject);
  fizz.position.set(48, 185, 0);
  return t => {
    const rise = out(ramp(t, 0, .96));
    const burst = out(ramp(t, .92, .74));
    const recoil = sin(PI * ramp(t, .92, .64));
    subject.position.y -= 290 * (1 - rise) + 25 * recoil;
    subject.rotation.z += .42 * (1 - burst) - .15 * recoil;
    subject.position.x += sin(t * 51) * 5 * (1 - burst);
    subject.scale.setScalar(.56 + .44 * rise + .09 * recoil);
    fizz.scale.set(420, 275, 1);
    fizz.material.opacity = sin(PI * ramp(t, .84, .68));
    juice.scale.set(1024 * burst, 576 * burst, 1);
    juice.position.set(-19, -53 + 178 * (1 - burst), -1);
    fruit.forEach((mesh, i) => {
      const side = i % 2 ? -1 : 1;
      const p = ramp(t, .92 + i * .055, 1.75 + .09 * i);
      const s = (55 + i * 11) * out(p);
      mesh.visible = p > 0 && p < 1;
      mesh.position.set(side * (95 + i * 69) * out(p), 174 + 580 * p - 1210 * p ** 2, 98 * p);
      mesh.scale.set(s, s * (.14 + .8 * abs(cos(i + p * 7))), 1);
      mesh.material.rotation = side * p * 7;
      mesh.material.opacity = 1 - smooth(p, .7, .3);
    });
    return rise;
  };
}

function flower({ sprite, load, glow, rand }) {
  const peony = load('peony');
  const flowers = Array.from({length: 16}, (_, i) => ({
    mesh: sprite(peony, -1), side: i % 2 ? 1 : -1, size: 90 + rand() * 160,
    x: 188 + (i % 4 < 2 ? 0 : 130) + rand() * 110, y: 145 - Math.floor(i / 2) * 49 + rand() * 66,
  }));
  const mist = Array.from({length: 16}, () => sprite(glow, 2, add));
  return (t, subject) => {
    const rise = out(ramp(t, 0, 1.1));
    subject.position.y -= 170 * (1 - rise) + 12 * sin(PI * ramp(t, .77, .36));
    subject.rotation.y += 1.22 * (1 - rise);
    mist.forEach((puff, i) => {
      const p = ramp(t, .87 + i * .028, 1.32);
      puff.position.set((i % 2 ? -1 : 1) * (30 + 480 * p), 147 + 87 * sin(i * 4) * p, 25);
      puff.scale.set(325 * p, 38 + 220 * p, 1);
      puff.material.opacity = sin(p * PI) * .48;
    });
    flowers.forEach(({mesh, side, size, x, y}, i) => {
      const p = out(ramp(t, 1.16 + i * .097, .97));
      const s = size * p * (1 + .04 * sin(i + t));
      mesh.position.set(x * side, y + 9 * cos(t + i), -52);
      mesh.scale.set(s, s, 1);
      mesh.material.rotation = i * 2.3 + p * 1.5 + .08 * sin(t * .8);
    });
    return rise;
  };
}

function catwalk({ sprite, subject, glow }) {
  const carpet = sprite(paint(896, 512, ctx => {
    ctx.fillStyle = gradient(ctx, ['#5d0004','#cf0718','#ff4651','#aa0012','#630007'], 896, 0);
    ctx.strokeStyle = '#ffcf6f';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(405, 0);
    ctx.lineTo(491, 0);
    ctx.lineTo(892, 512);
    ctx.lineTo(4, 512);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.clip();
    ctx.fillStyle = gradient(ctx, ['#fff8ca', '#ffa74433', '#ff571200'], 0, 290);
    ctx.fillRect(0, 0, 896, 512);
    for (let y = 0; y < 512; y += 3) {
      ctx.fillStyle = y % 2 ? '#2c00000e' : '#ffc79518';
      ctx.fillRect(0, y, 896, 1);
    }
  }), 2, undefined, subject);
  const seam = sprite(paint(192, 512, ctx => {
    ctx.fillStyle = gradient(ctx, ['#914011','#ffd376','#fff','#fffce3','#ffd376','#914011'], 192, 0);
    ctx.beginPath();
    ctx.moveTo(96, 0);
    ctx.lineTo(191, 512);
    ctx.lineTo(1, 512);
    ctx.fill();
  }), 1, undefined, subject);
  const pull = sprite(glow, 3, add, subject);
  const lights = Array.from({length: 22}, () => sprite(glow, 4, add, subject));
  return t => {
    const rise = out(ramp(t, 0, 1));
    const unzip = smooth(t, .87, 1.11);
    const roll = out(ramp(t, 1.88, 1.74));
    subject.position.y += 180 * (1 - rise) + 37 * roll;
    subject.rotation.y += 1.2 * (1 - rise);
    const length = 264 * unzip;
    seam.position.set(0, 65 - length / 2, 32);
    seam.scale.set(unzip * 78, length, 1);
    pull.position.set(0, 65 - length, 34);
    pull.scale.setScalar(150 + 210 * sin(PI * roll));
    pull.material.opacity = .5 + .5 * unzip;
    carpet.scale.set(80 + 710 * roll, 416 * roll, 1);
    carpet.position.set(0, -197 - 208 * roll, 32);
    lights.forEach((bulb, i) => {
      const p = Math.floor(i / 2) / 11;
      bulb.visible = roll > p;
      bulb.position.set((i % 2 ? -1 : 1) * (39 + p * 350), -201 - 416 * p, 37);
      bulb.scale.setScalar(25 + p * 82);
      bulb.material.opacity = .58 + .42 * cos(6 * t - p * 14);
    });
    return rise;
  };
}

function puddle({ sprite, map, subject, glow }) {
  const water = paint(896, 200, ctx => {
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.strokeStyle = i % 2 ? '#72ceff66' : '#ffedcb99';
      ctx.lineWidth = i % 2 ? 1 : 3;
      ctx.ellipse(448, 100, 439 - 8 * i, 96 - 2 * i, 0, 0, PI * 2);
      ctx.stroke();
    }
  });
  const rings = Array.from({length: 4}, () => sprite(water, 1, add));
  const mirror = sprite(map, -1);
  mirror.material.opacity = .39;
  mirror.material.color.set('#8fbed9');
  const sparkle = sprite(glow, 2, add, subject);
  sparkle.position.set(-33, 11, 44);
  sparkle.scale.setScalar(55);
  return t => {
    const peek = out(ramp(t, .44, .86));
    const grow = smooth(t, 1.44, 1.32);
    const lean = smooth(t, 2.62, .86);
    const scale = .27 * peek + .73 * grow + .06 * sin(PI * ramp(t, 2.33, .71));
    subject.scale.setScalar(scale);
    subject.rotation.set(0, 0, .19 * (1 - lean) + .012 * sin(t * 1.7));
    subject.position.set(-43 * (1 - lean), -190 + 190 * scale + 3 * sin(t * 2), 0);
    mirror.position.set(subject.position.x - 33 * scale, -190 - 99 * scale, -5);
    mirror.scale.set(1024 * scale, -510 * scale, 1);
    mirror.material.rotation = -subject.rotation.z;
    sparkle.material.opacity = .98 * Math.max(0, sin(t * 2.84 - 1)) ** 10;
    rings.forEach((ring, i) => {
      const p = (i * .25 + t * .44) % 1;
      const w = (355 + 460 * scale) * out(p);
      ring.scale.set(w, w * .19, 1);
      ring.position.y = -188;
      ring.material.opacity = (1 - p) * ramp(t, 0, .28);
    });
    return peek;
  };
}

export const effects = { tide: breach, zest: pop, bloom: flower, runway: catwalk, woongdee: puddle };
