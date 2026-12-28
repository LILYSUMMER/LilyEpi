import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { drawQR } from '../assets/virtual-ooh-ar/campaign-qr.js';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const ids = ['tide', 'zest', 'bloom', 'runway', 'woongdee'];

for (const lang of ['ko', 'en']) {
  const prefix = lang === 'en' ? '/en/' : '/';
  const home = lang === 'en' ? '/' : '/ko/';
  const page = `${prefix}campaigns.html`;
  const viewer = `${prefix}virtual-ooh-ar.html`;
  test(`${lang}: every concept has artwork, brief, localized camera handoff and contact`, () => {
    const {showcase} = JSON.parse(read(`content/${lang}.json`));
    assert.deepEqual(showcase.items.map(item => item.id), ids);
    const index = read(`${home.slice(1)}index.html`);
    const brief = read(page.slice(1));
    const ar = read(viewer.slice(1));
    assert.ok(read('sitemap.xml').includes(`<loc>https://epispace.kr${page}</loc>`));
    assert.ok(ar.includes(`href="${home}#contact"`));
    for (const {id, name, metric} of showcase.items) {
      assert.ok(index.includes(`href="${page}#${id}"`));
      assert.ok(index.includes(`href="${viewer}?campaign=${id}"`));
      assert.ok(brief.includes(`href="${viewer}?campaign=${id}"`));
      assert.ok(brief.includes(encodeURIComponent(name)));
      assert.ok(brief.includes(metric));
      assert.ok(ar.includes(`data-ad-kind="${id}"`));
      for (const layer of ['', '-street', '-subject']) {
        const bytes = readFileSync(`assets/campaigns/${id}${layer}.webp`);
        assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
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
const {buildCampaign} = await import('../assets/virtual-ooh-ar/campaign-scene.js');

for (const id of ids) {
  test(`${id}: the web and camera share repeatable choreography after artwork loads`, t => {
    const pending = [];
    t.mock.method(THREE.TextureLoader.prototype, 'load', (src, done) => {
      assert.equal(readFileSync('.' + src).toString('ascii', 8, 12), 'WEBP');
      pending.push(done);
      return new THREE.Texture();
    });
    // Only drawing commands are stubbed; evaluate the actual Three.js transforms.
    const brush = new Proxy({}, {get: () => () => brush});
    global.document = {createElement: () => ({getContext: () => brush})};
    t.after(() => { delete global.document; });
    const poses = [];
    for (const grow of [false, true]) {
      const camera = grow ? new THREE.PerspectiveCamera(48, .6) : new THREE.OrthographicCamera(-600, 600, 360, -360);
      if (!grow) camera.aspect = 1200 / 720;
      camera.position.set(0, 0, 26);
      const scene = buildCampaign(id, {camera, grow, height:0, onError:assert.fail});
      scene.show(0);
      const pose = time => {
        scene.update(time, camera.position);
        const state = [];
        scene.root.children[0].traverse(obj => {
          if (obj === scene.root.children[0]) return; // framing is device-dependent
          state.push(...obj.position, ...obj.scale, ...obj.quaternion, obj.material?.opacity ?? 1);
        });
        assert.ok(state.every(Number.isFinite));
        return state;
      };
      pose(3);
      assert.equal(scene.root.visible, false);
      pending.splice(0).forEach(done => done());
      const first = pose(3.5);
      const last = pose(9);
      assert.equal(scene.ready(), true);
      assert.notDeepEqual(first, last);
      scene.show(12);
      assert.deepEqual(pose(12.5), first);
      poses.push([first, last]);
    }
    assert.deepEqual(poses[0], poses[1]);
  });
}
