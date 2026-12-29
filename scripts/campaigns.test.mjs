import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { register } from 'node:module';
import { drawQR } from '../assets/virtual-ooh-ar/campaign-qr.js';
import { assertPublicCopy } from './public-copy.js';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const ids = ['tide', 'zest', 'bloom', 'runway', 'woongdee'];

test('public copy excludes rates and phone numbers, not business IDs or email', () => {
  for (const example of ['CAD $1,234', '30만 원', '₩300,000', 'Custom quote', '비용',
    '010-0000-0000', '+82 10 0000 0000', 'tel:1234', '"telephone": "hidden"']) {
    assert.throws(() => assertPublicCopy(example, 'fixture'), /before publication/);
  }
  assertPublicCopy('Registration 123-45-67890 · mailto:contact@epispace.kr', 'fixture');
});

test('all inquiry links open the studio inbox without a contact-page detour', () => {
  for (const file of ['index.html', 'ko/index.html', 'campaigns.html', 'en/campaigns.html',
    'news.html', 'en/news.html', 'virtual-ooh-ar.html', 'en/virtual-ooh-ar.html',
    'proposal-download.html', 'en/proposal-download.html', 'epispace-landing.html', 'sample.html',
    'terms.html', 'privacy.html']) {
    const html = read(file);
    assertPublicCopy(html, file);
    assert.doesNotMatch(html, /href="[^"]*#contact"/, file);
    const links = [...html.matchAll(/(?:href|data-inquiry)="(mailto:[^"]*)"/g)];
    assert.ok(links.length, file);
    for (const [, href] of links) assert.equal(new URL(href).pathname, 'contact@epispace.kr', file);
  }
});

for (const lang of ['ko', 'en']) {
  const prefix = lang === 'en' ? '/en/' : '/';
  const home = lang === 'en' ? '/' : '/ko/';
  const page = `${prefix}campaigns.html`;
  const viewer = `${prefix}virtual-ooh-ar.html`;
  test(`${lang}: the mixed portfolio and AI streets work without loading WebGL on home`, () => {
    const {film, selection, visuals, nav} = JSON.parse(read(`content/${lang}.json`));
    const index = read(`${home.slice(1)}index.html`);
    assert.doesNotMatch(index, /three\.module\.js|campaigns\/stage\.js|<iframe[^>]+src=/);
    assert.match(index, /data-watch href="https:\/\/youtu\.be\/29B5qxngLf8"/);
    assert.match(index, /<dialog class="screening"/);
    const pieces = [...index.matchAll(/data-piece="([^"]+)"/g)].map(match => match[1]);
    const archive = existsSync('assets/selected');
    assert.deepEqual(pieces, archive ? selection.items.map(({id}) => id) : ['short']);
    assert.equal(pieces.filter(id => id === 'short').length, 1);
    assert.deepEqual(selection.items.map(item => item.id), ['softwake', 'sixty', 'short', 'drawing', 'mirror', 'hotel', 'flora', 'glass', 'grass']);
    assert.deepEqual(selection.items.filter(item => item.clip).map(item => item.id), ['softwake', 'sixty', 'short', 'drawing', 'hotel']);
    assert.equal((index.match(/<video muted loop playsinline preload="none"/g) || []).length, archive ? 5 : 0);
    if (!archive) assert.doesNotMatch(index, /assets\/selected|data-filter="visual"/);
    assert.doesNotMatch(index, /SIXTY 제품|Red Claret|After the Shift|돌심/);
    for (const item of selection.items) {
      assert.ok(item.group in selection.filters);
      if (!pieces.includes(item.id)) continue;
      assert.ok(index.includes(`<h2>${item.title}</h2>`));
      if (!archive) {
        assert.ok(index.includes('src="/assets/films/woongdee-still-01.jpg"'));
        continue;
      }
      const src = `/assets/selected/${item.id}`;
      assert.ok(index.includes(`src="${src}.webp"`));
      assert.equal(readFileSync(`.${src}.webp`).toString('ascii',8,12),'WEBP');
      if (!item.clip) continue;
      assert.ok(index.includes(`href="${src}.mp4"`));
      const clip = readFileSync(`.${src}.mp4`);
      assert.equal(clip.toString('ascii',4,8),'ftyp');
      assert.ok(clip.includes('avc1') && clip.includes('moov') && clip.indexOf('moov') < clip.indexOf('mdat'));
      assert.ok(clip.length < 5_000_000);
      if (item.play) {
        assert.ok(index.includes(`data-play="${src}-play.mp4"`));
        const full = readFileSync(`.${src}-play.mp4`);
        assert.ok(full.includes('avc1') && full.includes('mp4a') && full.indexOf('moov') < full.indexOf('mdat'));
        assert.ok(full.length < 8_000_000);
      }
    }
    assert.equal((index.match(/data-art="still"/g) || []).length, archive ? 11 : 7);
    assert.equal((index.match(/data-art="city"/g) || []).length, 5);
    assert.deepEqual(visuals.scenes.map(({id}) => id).sort(), [...ids].sort());
    for (const {href} of nav) assert.ok(index.includes(`id="${href.slice(1)}"`));
    for (const {file,alt} of film.frames) {
      assert.ok(index.includes(`src="/assets/films/${file}" alt="${alt}"`));
      assert.ok(readFileSync('assets/films/' + file).length > 0);
    }
    for (const {file, video, alt} of film.scenes) {
      if (!archive) {
        assert.doesNotMatch(index, new RegExp(file.replace('.', '\\.')));
        continue;
      }
      assert.ok(index.includes(`src="/assets/films/${file}" alt="${alt}"`));
      assert.ok(index.includes(`data-video="/assets/films/${video}"`));
      assert.equal(readFileSync('assets/films/' + file).toString('ascii',8,12),'WEBP');
      const clip = readFileSync('assets/films/' + video);
      assert.ok(clip.includes('avc1') && clip.indexOf('moov') < clip.indexOf('mdat'));
      assert.ok(clip.length < 5_000_000);
    }
    assert.ok(readFileSync('assets/films/woongdee-poster.webp').length > 0);
    const poster = archive ? 'selected/softwake.webp' : 'films/woongdee-still-01.jpg';
    assert.ok(index.includes(`property="og:image" content="https://epispace.kr/assets/${poster}"`));
    assert.ok(read(page.slice(1)).includes('property="og:image" content="https://epispace.kr/assets/campaigns/tide.webp"'));
  });
  test(`${lang}: every concept has artwork, brief, localized camera handoff and contact`, () => {
    const {showcase} = JSON.parse(read(`content/${lang}.json`));
    assert.deepEqual(showcase.items.map(item => item.id), ids);
    const index = read(`${home.slice(1)}index.html`);
    const brief = read(page.slice(1));
    const ar = read(viewer.slice(1));
    assert.ok(read('sitemap.xml').includes(`<loc>https://epispace.kr${page}</loc>`));
    assert.equal(ar.match(/href="mailto:contact@epispace\.kr"/g)?.length, 2);
    const portfolio = 'https://lilysummer.github.io/Page/';
    const localized = portfolio + home.slice(1);
    assert.ok(read(prefix.slice(1) + 'news.html').includes(`href="${localized}work_epispace.html"`));
    assert.ok(brief.includes(`aria-haspopup="dialog" aria-label="${showcase.cinema}"`));
    assert.ok(brief.includes(`data-close aria-label="${showcase.close}"`));
    for (const html of [index, brief]) {
      const studio = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
      assert.equal(studio.founder['@id'], portfolio + '#artist');
      assert.equal(studio.founder.url, localized);
      assert.ok(html.includes(`href="${localized}"`));
      for (const source of ['header', 'menu', 'demo', 'contact', 'footer']) {
        assert.match(html, new RegExp(`<a [^>]*href="mailto:[^>]*data-source="${source}"`));
      }
    }
    for (const {id, name, metric} of showcase.items) {
      assert.ok(index.includes(`href="${page}#${id}"`));
      assert.ok(index.includes(`href="${viewer}?campaign=${id}"`));
      assert.ok(brief.includes(`href="${viewer}?campaign=${id}"`));
      const inquiry = `mailto:contact@epispace.kr?subject=${encodeURIComponent(name + ' — ' + showcase.request)}`;
      assert.ok(brief.includes(`href="${inquiry}"`));
      assert.ok(brief.includes(`data-select="${id}" data-inquiry="${inquiry}"`));
      assert.ok(index.includes(`href="/assets/campaigns/${id}-street.webp" data-art="city"`));
      assert.ok(brief.includes(metric));
      assert.ok(ar.includes(`data-ad-kind="${id}"`));
      assert.ok(ar.includes('id="btn-surface"'));
      const thumb = `/assets/campaigns/${id}-thumb.webp`;
      assert.ok(brief.includes(thumb));
      assert.ok(read('assets/virtual-ooh-ar/ooh-ar.css').includes(thumb));
      for (const layer of ['', '-street', '-thumb']) {
        const bytes = readFileSync(`assets/campaigns/${id}${layer}.webp`);
        assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
        if (layer === '-thumb') assert.ok(bytes.length < 32000);
      }
    }
  });
}

test('all fourteen campaign/language pairs produce distinct QR matrices with a quiet zone', () => {
  const seen = new Set();
  for (const lang of ['ko', 'en']) {
    for (const id of [...ids, 'sign', 'product']) {
      const pixels = [];
      const canvas = { getContext: () => ({ fillRect: (...args) => pixels.push(args) }) };
      drawQR(canvas, lang, id);
      assert.equal(canvas.width, canvas.height);
      assert.deepEqual(pixels.shift(), [0, 0, canvas.width, canvas.height]);
      assert.ok(pixels.length > 400);
      for (const [x, y, w, h] of pixels) {
        assert.ok(x >= 4*w && y >= 4*h && x+5*w <= canvas.width && y+5*h <= canvas.height);
      }
      seen.add(JSON.stringify(pixels));
    }
  }
  assert.equal(seen.size, 14);
});

register('./three-loader.mjs', import.meta.url);
const THREE = await import('three');
const {buildCampaign, lightStudio} = await import('../assets/virtual-ooh-ar/campaign-scene.js');
const {measureLight} = await import('../assets/virtual-ooh-ar/lighting.js');

test('camera light meter adapts within bounds and falls back without changing the camera', () => {
  const dark = measureLight([0,0,0,255]);
  const glare = measureLight([255,255,255,255]);
  assert.equal(dark.tint, 0);
  assert.ok(dark.gain >= .6 && glare.gain <= 1.25);
  assert.ok(measureLight([170,140,120,255]).tint > 0);
  assert.ok(measureLight([120,140,170,255]).tint < 0);
  const scene = new THREE.Scene();
  const studio = lightStudio(scene);
  studio.cue('tide', 1.65);
  const key = scene.children[0];
  assert.ok(key.color.b > key.color.r);
  studio.cue('bloom', 1.65);
  assert.ok(key.color.r > key.color.b);
  studio.dispose();
  assert.equal(scene.children.length, 0);
  assert.equal(scene.environment, null);
});

for (const id of ids) {
  test(`${id}: replay, volumetric geometry, mobile budget and physical placement`, async t => {
    t.mock.method(THREE.TextureLoader.prototype, 'load', (src, done) => {
      assert.equal(readFileSync('.' + src).toString('ascii', 8, 12), 'WEBP');
      queueMicrotask(done);
      return new THREE.Texture();
    });
    // Only drawing commands are stubbed; evaluate the actual Three.js transforms.
    const brush = new Proxy({}, {get: () => () => brush});
    global.document = {createElement: () => ({getContext: () => brush})};
    global.Path2D = class {};
    t.after(() => { delete global.document; delete global.Path2D; });
    const poses = [];
    let triangles = 0, calls = 0;
    for (const mode of ['web','manual','physical']) {
      const camera = new THREE.PerspectiveCamera(48, mode === 'web' ? 1.6 : .6);
      camera.position.set(0, 0, 26);
      let scene;
      const load = new Promise((resolve, reject) => {
        scene = buildCampaign(id, {camera, grow:mode === 'manual', physical:mode === 'physical',
          onError:(_,e) => reject(e), onLoad:resolve});
      });
      scene.show(0);
      const pose = time => {
        scene.update(time, camera.position);
        const state = [];
        // The plate and camera have different street receivers. Only the
        // animated subject and its turntable must match across all modes.
        const turntable = scene.root.children[0].children[0];
        turntable.traverseVisible(obj => {
          state.push(...obj.position, ...obj.scale, ...obj.quaternion, obj.material?.opacity ?? 1);
          if (obj.morphTargetInfluences) state.push(...obj.morphTargetInfluences);
        });
        assert.ok(state.every(Number.isFinite));
        return state;
      };
      pose(0);
      assert.equal(scene.root.visible, false);
      await load;
      const first = pose(.5);
      for (const time of [1, 1.7, 2.5, 3.2, 4.5, 5.4, 6, 6.45, 7, 9.1, 14.5]) {
        pose(time);
        let faces = 0, draws = 0;
        scene.root.traverseVisible(obj => {
          if (!obj.geometry) return;
          if (obj.isInstancedMesh) {
            assert.ok(obj.instanceMatrix.array.every(Number.isFinite), 'instance transformations stay finite');
            if (obj.material.isShaderMaterial) {
              assert.match(obj.material.vertexShader, /\binstanceMatrix\b/, 'custom shaders must transform each instance');
            }
          }
          if (obj.isMesh) {
            faces += (obj.geometry.index?.count ?? obj.geometry.attributes.position.count)
              * (obj.isInstancedMesh ? obj.count : 1) / 3;
          }
          draws++;
        });
        calls = Math.max(calls, draws);
        triangles = Math.max(triangles, faces);
      }
      const last = pose(6);
      assert.equal(scene.ready(), true);
      if (mode === 'manual') {
        scene.view(.65, 1.15);
        assert.notDeepEqual(pose(6), last);
        if (id === 'runway') {
          scene.view(Math.PI / 2);
          assert.equal(pose(6).length, last.length, 'the runway and figure remain visible in profile');
        }
        scene.view(Math.PI);
        const back = pose(6);
        assert.notDeepEqual(back, last);
        if (id === 'runway') assert.ok(back.length < last.length, 'catwalk rolls up behind the bag');
        scene.view(0);
        assert.deepEqual(pose(6), last, 'turning back restores the original composition');
      }
      assert.ok(scene.hit.some(obj => {
        obj.geometry.computeBoundingBox();
        return Math.min(...obj.geometry.boundingBox.getSize(new THREE.Vector3())) > .1;
      }), 'hit target must have depth on all three axes');
      if (mode === 'physical') {
        const before = scene.root.children[0].matrixWorld.clone();
        camera.position.set(1,1,-3);
        pose(6);
        scene.root.updateMatrixWorld();
        assert.ok(before.equals(scene.root.children[0].matrixWorld), 'WebXR object must not turn to face the viewer');
      }
      assert.notDeepEqual(first, last);
      scene.show(12);
      assert.deepEqual(pose(12.5), first);
      poses.push([first, last]);
      scene.dispose();
    }
    assert.deepEqual(poses[0], poses[1]);
    assert.deepEqual(poses[0], poses[2]);
    t.diagnostic(`${id}: peak ${triangles} triangles, ${calls} visible render objects`);
    assert.ok(triangles < 55000 && calls < 48);
  });
}
