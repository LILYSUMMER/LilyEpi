import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { drawQR } from '../assets/virtual-ooh-ar/campaign-qr.js';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const ids = ['tide', 'zest', 'bloom'];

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

test('all ten campaign/language pairs produce distinct QR matrices with a quiet zone', () => {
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
  assert.equal(seen.size, 10);
});
