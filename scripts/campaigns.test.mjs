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
    assert.doesNotMatch(html, /href="[^"]*contact\.html"/, file);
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
    const data = JSON.parse(read(`content/${lang}.json`));
    const {hero, services, process, loop, series, contact, commercials, films, street, exhibitions, nav, ooh} = data;
    const index = read(`${home.slice(1)}index.html`);
    const sections = [...index.matchAll(/<section[^>]*\sid="([^"]+)"/g)].map(match => match[1]);
    assert.deepEqual(sections, ['reel', 'services', 'process', 'how', 'works', 'firm', 'faq', 'contact', 'film', 'exhibitions', 'the98']);
    assert.doesNotMatch(index, /three\.module\.js|campaigns\/stage\.js|<iframe[^>]+src=/);
    assert.match(index, new RegExp(`<img class="hero-poster" src="${hero.poster.replaceAll('/', '\\/')}" alt="">`));
    assert.match(index, new RegExp(`<source data-src="${hero.video.replaceAll('/', '\\/')}" type="video/mp4">`));
    assert.match(index, /<video class="hero-reel" data-hero muted loop playsinline poster="[^"]+" preload="none">/);
    assert.ok(index.includes(`>${hero.title}<`));
    assert.ok(index.includes(`>${hero.sub}<`));
    assert.ok(index.includes(`href="#reel">${hero.watch}<`));
    assert.ok(index.includes(`data-source="hero">${hero.contact}<`));
    assert.equal(services.items.length, 3);
    for (const item of services.items) {
      assert.ok(index.includes(`>${item.title}<`));
      assert.equal(item.includes.length, 5);
      for (const line of item.includes) assert.ok(index.includes(`<li>${line}</li>`));
      assert.match(index, new RegExp(`data-source="service-${item.idx}">${services.quote}`));
    }
    assert.equal(process.steps.length, 5);
    for (const step of process.steps) assert.ok(index.includes(`>${step.title}<`));
    assert.equal(loop.nodes.length, 4);
    for (const node of loop.nodes) assert.ok(index.includes(`>${node.title}<`));
    assert.ok(index.includes(loop.report));
    assert.deepEqual(series.items.map(item => item.id), ['raincouver', 'raincouver-ko', 'didyouknow', 'vancouver30']);
    for (const item of series.items) {
      const film = readFileSync('.' + item.play);
      assert.ok(film.includes('moov') && film.indexOf('moov') < film.indexOf('mdat') && film.length <= 5_000_000);
    }
    assert.equal(contact.asks.length, 4);
    for (const ask of contact.asks) assert.ok(index.includes(`<li>${ask}</li>`));
    assert.deepEqual(commercials.items.map(item => item.id), ['softwake', 'sixty', 'redclaret', 'shinemuscat']);
    assert.deepEqual([...index.matchAll(/data-commercial="([^"]+)"/g)].map(match => match[1]), ['softwake', 'sixty', 'redclaret', 'shinemuscat', 'raincouver', 'raincouver-ko', 'didyouknow', 'vancouver30']);
    assert.equal(commercials.items[2].tag, lang === 'ko'
      ? 'AI 애니메이션 · 농장 브랜드 콘텐츠 · 34초'
      : 'AI animation · Farm brand content · 34s');
    for (const item of commercials.items) {
      assert.ok(index.includes(`data-play="${item.play}"`));
      assert.ok(index.includes(`data-loop="${item.loop}"`));
      for (const src of [item.poster, item.loop, item.play]) {
        const bytes = readFileSync('.' + src);
        if (src.endsWith('.webp')) assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
        else if (src.endsWith('.jpg')) assert.equal(bytes[0], 0xff) && assert.equal(bytes[1], 0xd8);
        else {
          assert.equal(bytes.toString('ascii', 4, 8), 'ftyp');
          assert.ok(bytes.includes('avc1') && bytes.includes('moov') && bytes.indexOf('moov') < bytes.indexOf('mdat'));
        }
      }
      const full = readFileSync('.' + item.play);
      if (item.id === 'redclaret') {
        assert.ok(full.includes('avc1') && full.length <= 4_000_000);
      } else {
        assert.ok(full.includes('mp4a') && full.length < 8_000_000);
      }
      assert.ok(readFileSync('.' + item.loop).length < 5_000_000);
    }
    assert.match(index, /data-youtube="https:\/\/youtu\.be\/29B5qxngLf8"/);
    assert.ok(index.includes(films.feature.line));
    assert.deepEqual(films.feature.awards, lang === 'ko'
      ? [
        { name: 'ANIMA-KECH 2026', status: '공식 선정' },
        { name: 'The AI in Anime', status: '공식 선정' },
        { name: 'Video Hackers Film Festival 2026', status: '공식 선정' },
        { name: 'Cine Prague', status: 'Honorable Mention' }
      ]
      : [
        { name: 'ANIMA-KECH 2026', status: 'Official Selection' },
        { name: 'The AI in Anime', status: 'Official Selection' },
        { name: 'Video Hackers Film Festival 2026', status: 'Official Selection' },
        { name: 'Cine Prague', status: 'Honorable Mention' }
      ]);
    for (const award of films.feature.awards) {
      assert.ok(index.includes(`>${award.name}<`));
      assert.ok(index.includes(`>${award.status}<`));
    }
    assert.equal(films.feature.loops.length, 5);
    assert.equal(films.feature.stills.length, 4);
    assert.deepEqual(films.feature.stills.map((item) => item.src), [
      '/assets/selected/woongdee-still-02.jpg',
      '/assets/selected/woongdee-still-04.jpg',
      '/assets/selected/woongdee-still-05.jpg',
      '/assets/selected/woongdee-still-06.jpg'
    ]);
    assert.doesNotMatch(index, /still-grid[\s\S]*woongdee-still-01\.jpg/);
    assert.doesNotMatch(index, /still-grid[\s\S]*woongdee-still-03\.jpg/);
    assert.equal(films.feature.ar.src, '/assets/selected/unreflected-ar.jpg');
    assert.equal(films.feature.ar.line, lang === 'ko'
      ? '웅덩이를 비추면 웅디의 세계가 보이는 WebAR을 준비하고 있습니다.'
      : "We are preparing a WebAR in which a puddle shows Woongdee's world.");
    assert.ok(index.includes(films.feature.ar.line));
    assert.ok(index.includes(`>${films.feature.ar.label}<`));
    assert.ok(index.includes(films.feature.ar.src));
    assert.doesNotMatch(index, /unreflected-sim|unreflected-puddles|drawing\.(mp4|webp)|내그림네그림|My Drawing/);
    assert.equal(films.excerpt, undefined);
    assert.ok(index.includes(street.feature.title));
    assert.ok(index.includes(street.feature.tag));
    assert.ok(index.includes(street.feature.body));
    assert.ok(index.includes(`data-loop="${street.feature.video}"`));
    assert.ok(index.includes(`poster="${street.feature.poster}"`));
    assert.ok(index.includes(`data-loop="${street.cases[1].video}"`));
    assert.doesNotMatch(index, /data-street-feature[\s\S]*?\bcontrols\b/);
    assert.equal(ooh.items.length, 1);
    assert.deepEqual(ooh.items.map(item => item.title), lang === 'ko'
      ? ['굴러 내려오는 귤']
      : ['Rolling tangerine']);
    assert.equal(ooh.items[0].place, lang === 'ko' ? '서귀포' : 'Seogwipo');
    assert.equal(ooh.items[0].note, lang === 'ko' ? '콘셉트 영상 · AI 생성' : 'Concept film · AI-generated');
    assert.equal(ooh.items[0].video, '/assets/selected/tangerine.mp4');
    assert.equal(ooh.items[0].poster, '/assets/selected/tangerine.jpg');
    assert.match(index, /data-ooh=/);
    assert.ok(index.includes(ooh.items[0].note));
    assert.doesNotMatch(index, /크루아상|croissant/i);
    const reel = readFileSync('.' + hero.video);
    assert.equal(reel.toString('ascii', 4, 8), 'ftyp');
    assert.ok(reel.includes('avc1') && reel.includes('moov') && reel.indexOf('moov') < reel.indexOf('mdat'));
    assert.ok(!reel.includes('mp4a') && reel.length <= 2_000_000);
    const tangerine = readFileSync('.' + ooh.items[0].video);
    assert.ok(tangerine.includes('avc1') && tangerine.includes('moov') && tangerine.indexOf('moov') < tangerine.indexOf('mdat'));
    assert.ok(tangerine.length <= 3_000_000);
    assert.doesNotMatch(index, /street-flow/);
    for (const video of index.matchAll(/<video\b[^>]*>/g)) {
      assert.match(video[0], /preload="none"/);
      assert.match(video[0], /\bmuted\b/);
      assert.match(video[0], /\bplaysinline\b/);
      assert.match(video[0], /\bposter="/);
    }
    assert.deepEqual(street.cases.map(item => item.title), lang === 'ko'
      ? ['벚꽃 터널', '이중섭 미술관', '서귀포의 환상']
      : ['Cherry blossom tunnel', 'Lee Jung-seob Museum', 'Fantasy of Seogwipo']);
    for (const item of street.cases) assert.ok(index.includes(`>${item.title}<`));
    assert.deepEqual(exhibitions.items.map(item => item.id), ['mirror', 'hotel']);
    assert.ok(index.includes('Find your wave') && index.includes('Hotel Meta'));
    assert.ok(index.includes(data.studioLine));
    assert.doesNotMatch(index, /돌심|After the Shift|캐릭터 시트/);
    assert.deepEqual(nav.map(item => item.href), ['#services', '#process', '#works', '#firm', 'https://lilysummer.github.io/the98/', '#contact']);
    for (const {href} of nav) {
      if (href.startsWith('#')) assert.ok(index.includes(`id="${href.slice(1)}"`));
    }
    assert.equal(data.the98.href, 'https://lilysummer.github.io/the98/');
    assert.equal(data.the98.nav, 'The 98');
    assert.equal(data.the98.title, 'The 98, by Epispace');
    assert.equal(data.the98.kicker, lang === 'ko' ? '매거진 · 영어' : 'Magazine');
    assert.equal(data.the98.line, lang === 'ko'
      ? 'AI 영상 이야기를 골라서 정리해요. 직접 만들어 보고 싶다면 여기서부터 시작해 볼까요?'
      : 'AI video, picked and sorted. If you want to make it yourself, start here.');
    assert.equal(data.the98.note, lang === 'ko'
      ? '전자책 · 워크시트 · 이슈 · 함께 만드는 라운지'
      : 'Ebooks · Worksheets · Issues · A lounge to make together');
    assert.equal(data.the98.button, lang === 'ko' ? 'The 98 보러 가기' : 'Visit The 98');
    assert.match(index, /id="the98"/);
    assert.ok(index.includes(`>${data.the98.kicker}<`));
    assert.ok(index.includes(`>${data.the98.title}<`));
    assert.ok(index.includes(`>${data.the98.line}<`));
    assert.ok(index.includes(`>${data.the98.note}<`));
    assert.ok(index.includes(`>${data.the98.button}<`));
    assert.equal((index.match(/href="https:\/\/lilysummer\.github\.io\/the98\/" target="_blank" rel="noopener"/g) || []).length, 4);
    assert.doesNotMatch(index, /챌린지|challenge|가격|price|₩|\$\d/i);
    assert.doesNotMatch(index, /도시의 빛|City light studies|data-filter=|data-piece=|꽃과 향|Floral study|유리 파편|Glass fragments|잡초|>Weed</);
    assert.doesNotMatch(index, /3D 콘셉트|3D concept|AR로 체험하기|Try in AR|광고 콘셉트 보기|View concepts|광장 10분 대면 데모|Book a 10-min plaza demo/);
    assert.doesNotMatch(index, /assets\/selected\/(?:flora|glass|grass)|campaigns\.html|virtual-ooh-ar\.html/);
    assert.equal((index.match(/id="contact"/g) || []).length, 1);
    assert.match(index, /data-source="contact">contact@epispace\.kr</);
    assert.ok(index.includes(`property="og:image" content="https://epispace.kr/assets/selected/og-home.jpg"`));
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
    }
    for (const source of ['header', 'menu', 'hero', 'service-01', 'contact', 'footer']) {
      assert.match(index, new RegExp(`<a [^>]*href="mailto:[^>]*data-source="${source}"`));
    }
    for (const source of ['header', 'menu', 'demo', 'contact', 'footer']) {
      assert.match(brief, new RegExp(`<a [^>]*href="mailto:[^>]*data-source="${source}"`));
    }
    for (const {id, name, metric} of showcase.items) {
      assert.ok(brief.includes(`href="${viewer}?campaign=${id}"`));
      const inquiry = `mailto:contact@epispace.kr?subject=${encodeURIComponent(name + ' — ' + showcase.request)}`;
      assert.ok(brief.includes(`href="${inquiry}"`));
      assert.ok(brief.includes(`data-select="${id}" data-inquiry="${inquiry}"`));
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

const servicePages = [
  ['ko/ai-ad-video.html', 'https://epispace.kr/ko/ai-ad-video.html', 'AI 광고 영상 제작'],
  ['ai-ad-video.html', 'https://epispace.kr/ai-ad-video.html', 'AI commercial production'],
  ['ko/virtual-ooh.html', 'https://epispace.kr/ko/virtual-ooh.html', '가상옥외광고(FOOH) 제작'],
  ['virtual-ooh.html', 'https://epispace.kr/virtual-ooh.html', 'Fake out-of-home (FOOH) ad production'],
  ['ko/webar.html', 'https://epispace.kr/ko/webar.html', '축제·팝업 WebAR 제작'],
  ['webar.html', 'https://epispace.kr/webar.html', 'WebAR for festivals and pop-ups'],
];

test('service pages have one h1, their own canonical, and no banned copy', () => {
  for (const [file, canonical, h1] of servicePages) {
    const html = read(file);
    assert.equal((html.match(/<h1\b/g) || []).length, 1, file);
    assert.ok(html.includes(`<h1 id="service-title">${h1}</h1>`), file);
    assert.ok(html.includes(`<link rel="canonical" href="${canonical}">`), file);
    assertPublicCopy(html, file);
    assert.doesNotMatch(html, /가격|비용|견적|price|quote/i, file);
    assert.doesNotMatch(html, /campaigns\.html|virtual-ooh-ar\.html/, file);
    assert.doesNotMatch(html, /챌린지|challenge/i, file);
  }
});

test('homepage sections stay readable if the reveal script lags or never runs', () => {
  const css = read('assets/films/studio.css');
  const js = read('assets/films/studio.js');
  assert.match(css, /\.home main > section:not\(\.hero\) \{\s*opacity: 1;\s*transform: none;/);
  assert.match(css, /\.home\.reveal-ready main > section:not\(\.hero\):not\(\.is-in\) \{\s*opacity: 1;/);
  assert.match(css, /\.home\.reveal-ready main > section:not\(\.hero\)\.is-instant/);
  assert.match(js, /revealVisibleSections\(\);\s*home\?\.classList\.add\('reveal-ready'\)/);
  assert.match(js, /setTimeout\(\(\) => sections\.forEach\(\(section\) => showSection\(section, true\)\), 1000\)/);
});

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
