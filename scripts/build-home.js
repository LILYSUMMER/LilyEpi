#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const { assertPublicCopy } = require('./public-copy');

const root = path.join(__dirname, '..');
const template = fs.readFileSync(path.join(root, 'templates/home.html'), 'utf8');

function readJson(name) {
  const source = fs.readFileSync(path.join(root, 'content', name), 'utf8');
  assertPublicCopy(source, name);
  return JSON.parse(source);
}

function keyPaths(value, prefix) {
  if (Array.isArray(value)) {
    if (!value.length || typeof value[0] !== 'object' || value[0] === null) return [prefix + '[]'];
    return keyPaths(value[0], prefix + '[]');
  }
  if (value && typeof value === 'object') {
    return Object.keys(value).sort().flatMap((key) => {
      const next = prefix ? prefix + '.' + key : key;
      const child = keyPaths(value[key], next);
      return child.length ? child : [next];
    });
  }
  return [];
}

function assertSameKeys(a, b) {
  const left = keyPaths(a, '').join('\n');
  const right = keyPaths(b, '').join('\n');
  if (left !== right) {
    const A = new Set(left.split('\n'));
    const B = new Set(right.split('\n'));
    const onlyA = [...A].filter((k) => !B.has(k));
    const onlyB = [...B].filter((k) => !A.has(k));
    throw new Error('content key mismatch\nen only: ' + onlyA.join(', ') + '\nko only: ' + onlyB.join(', '));
  }
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function get(obj, dotted) {
  return dotted.split('.').reduce((cur, key) => (cur == null ? undefined : cur[key]), obj);
}

function requireAsset(src, label) {
  if (!src || !src.startsWith('/')) throw new Error('Missing ' + label);
  const file = path.join(root, src.slice(1));
  if (!fs.existsSync(file)) throw new Error('Missing ' + label + ': ' + src);
}

function youtubeId(url) {
  const match = String(url).match(/(?:youtu\.be\/|v=|embed\/)([\w-]{11})/);
  if (!match) throw new Error('Bad YouTube URL: ' + url);
  return match[1];
}

function studio(data) {
  requireAsset(data.hero.video, 'hero.video');
  requireAsset(data.hero.poster, 'hero.poster');

  const commercialsHtml = data.commercials.items.map((item) => {
    requireAsset(item.poster, item.id + '.poster');
    requireAsset(item.loop, item.id + '.loop');
    requireAsset(item.play, item.id + '.play');
    return `<article class="spot" data-commercial="${escapeHtml(item.id)}" data-play="${escapeHtml(item.play)}">
      <button type="button" class="spot-stage" aria-label="${escapeHtml(item.title)}">
        <img src="${escapeHtml(item.poster)}" alt="${escapeHtml(item.alt)}">
        <video class="spot-loop" muted loop playsinline preload="none" poster="${escapeHtml(item.poster)}" data-loop="${escapeHtml(item.loop)}"></video>
      </button>
      <video class="spot-full" muted playsinline controls preload="none" poster="${escapeHtml(item.poster)}" hidden></video>
      <div class="spot-label">
        <h3>${escapeHtml(item.title)}</h3>
        <p>${escapeHtml(item.tag)}</p>
      </div>
    </article>`;
  }).join('\n');

  const feature = data.films.feature;
  const excerpt = data.films.excerpt;
  requireAsset(feature.poster, 'films.feature.poster');
  requireAsset(feature.background, 'films.feature.background');
  requireAsset(excerpt.poster, 'films.excerpt.poster');
  requireAsset(excerpt.loop, 'films.excerpt.loop');
  const filmId = youtubeId(feature.youtube);
  const filmHtml = `<article class="feature-film" data-film data-youtube="${escapeHtml(feature.youtube)}" data-youtube-id="${escapeHtml(filmId)}">
      <button type="button" class="film-stage-open" aria-label="${escapeHtml(feature.title)}">
        <img src="${escapeHtml(feature.poster)}" alt="${escapeHtml(feature.alt)}">
      </button>
      <div class="film-player" hidden></div>
      <noscript><a href="${escapeHtml(feature.youtube)}">${escapeHtml(feature.title)}</a></noscript>
    </article>`;
  const awardsHtml = feature.awards.map((line) => `<li>${escapeHtml(line)}</li>`).join('\n');
  const loopsHtml = feature.loops.map((item, index) => {
    requireAsset(item.src, 'films.feature.loops[' + index + '].src');
    requireAsset(item.poster, 'films.feature.loops[' + index + '].poster');
    return `<figure class="scene-loop">
        <img src="${escapeHtml(item.poster)}" alt="${escapeHtml(item.alt)}">
        <video muted loop playsinline preload="none" poster="${escapeHtml(item.poster)}" data-loop="${escapeHtml(item.src)}" data-hover-loop></video>
      </figure>`;
  }).join('\n');
  const stillsHtml = feature.stills.map((item, index) => {
    requireAsset(item.src, 'films.feature.stills[' + index + '].src');
    return `<img src="${escapeHtml(item.src)}" alt="${escapeHtml(item.alt)}" loading="lazy">`;
  }).join('\n');
  const puddlesHtml = feature.ar.images.map((item, index) => {
    requireAsset(item.src, 'films.feature.ar.images[' + index + '].src');
    return `<figure>
        <img src="${escapeHtml(item.src)}" alt="${escapeHtml(item.alt)}" loading="lazy">
      </figure>`;
  }).join('\n');
  const excerptHtml = `<article class="excerpt-film" data-excerpt="${escapeHtml(excerpt.id)}">
      <div class="excerpt-stage">
        <img src="${escapeHtml(excerpt.poster)}" alt="${escapeHtml(excerpt.alt)}">
        <video muted loop playsinline preload="none" poster="${escapeHtml(excerpt.poster)}" data-loop="${escapeHtml(excerpt.loop)}"></video>
      </div>
      <div class="spot-label">
        <h3>${escapeHtml(excerpt.title)}</h3>
        <p>${escapeHtml(excerpt.tag)}</p>
      </div>
    </article>`;
  const streetFeature = data.street.feature;
  requireAsset(streetFeature.arVideo, 'street.feature.arVideo');
  requireAsset(streetFeature.arPoster, 'street.feature.arPoster');
  requireAsset(streetFeature.filmVideo, 'street.feature.filmVideo');
  requireAsset(streetFeature.filmPoster, 'street.feature.filmPoster');
  const streetFeatureHtml = `<article class="street-feature" data-street-feature>
      <div class="street-pair">
        <figure>
          <video muted playsinline controls preload="none" poster="${escapeHtml(streetFeature.arPoster)}" data-src="${escapeHtml(streetFeature.arVideo)}" aria-label="${escapeHtml(streetFeature.arAlt)}"></video>
        </figure>
        <figure>
          <video muted playsinline controls preload="none" poster="${escapeHtml(streetFeature.filmPoster)}" data-src="${escapeHtml(streetFeature.filmVideo)}" aria-label="${escapeHtml(streetFeature.filmAlt)}"></video>
        </figure>
      </div>
      <div class="spot-label">
        <h3>${escapeHtml(streetFeature.title)}</h3>
        <p>${escapeHtml(streetFeature.tag)}</p>
        <p>${escapeHtml(streetFeature.body)}</p>
      </div>
    </article>`;
  const practiceHtml = data.practice.lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('\n');

  const oohItems = data.ooh.items || [];
  const visibleOoh = oohItems.filter((item) => item.video);
  const oohHtml = !oohItems.length || !visibleOoh.length ? '' : `<div class="ooh-slots">${visibleOoh.map((item, index) => {
    requireAsset(item.video, 'ooh.items[' + index + '].video');
    if (!item.poster) throw new Error('Missing ooh poster for ' + item.title);
    requireAsset(item.poster, 'ooh.items[' + index + '].poster');
    return `<article class="ooh-card" data-ooh="${escapeHtml(item.title)}">
        <button type="button" class="ooh-stage" aria-label="${escapeHtml(item.title)}">
          <img src="${escapeHtml(item.poster)}" alt="">
          <video muted playsinline preload="none" poster="${escapeHtml(item.poster)}" data-src="${escapeHtml(item.video)}"></video>
          <span class="ooh-badge">${escapeHtml(data.ooh.label)}</span>
        </button>
        <div class="spot-label">
          <h3>${escapeHtml(item.title)}</h3>
          <p>${escapeHtml(item.place)}</p>
          ${item.note ? `<p>${escapeHtml(item.note)}</p>` : ''}
        </div>
      </article>`;
  }).join('\n')}</div>`;

  const casesHtml = data.street.cases.map((item) => {
    requireAsset(item.image, item.title);
    return `<li class="work-tile">
  <a href="${escapeHtml(item.href)}">
    <div class="work-visual">
      <img class="frame" src="${escapeHtml(item.image)}" alt="${escapeHtml(item.alt)}" width="1200" height="900" loading="lazy">
    </div>
    <div class="work-meta">
      <span class="work-tag">${escapeHtml(item.tag)}</span>
      <span class="work-title">${escapeHtml(item.title)}</span>
      <span class="work-body">${escapeHtml(item.body)}</span>
    </div>
  </a>
</li>`;
  }).join('\n');

  const exhibitionsHtml = data.exhibitions.items.map((item) => {
    requireAsset(item.poster, item.id + '.poster');
    if (item.loop) requireAsset(item.loop, item.id + '.loop');
    return `<article class="exhibit" data-exhibit="${escapeHtml(item.id)}">
      <div class="exhibit-stage">
        <img src="${escapeHtml(item.poster)}" alt="${escapeHtml(item.alt)}">
        ${item.loop ? `<video muted loop playsinline preload="none" poster="${escapeHtml(item.poster)}" data-loop="${escapeHtml(item.loop)}"></video>` : ''}
      </div>
      <div class="spot-label">
        <h3>${escapeHtml(item.title)}</h3>
        <p>${escapeHtml(item.tag)}</p>
      </div>
    </article>`;
  }).join('\n');

  return { commercialsHtml, filmHtml, excerptHtml, oohHtml, casesHtml, exhibitionsHtml, awardsHtml, loopsHtml, stillsHtml, puddlesHtml, streetFeatureHtml, practiceHtml };
}

function showcase(data) {
  const s = data.showcase;
  const fragments = { stageHtml: '', reelHtml: '', galleryHtml: '', briefHtml: '<section class="wrap brief" id="brief">' };
  s.items.forEach((item, index) => {
    const { id, name, location, category, hook, alt, idea, action, metric } =
      Object.fromEntries(Object.entries(item).map(([k, v]) => [k, escapeHtml(v)]));
    const number = String(index + 1).padStart(2, '0');
    const page = `${s.url}#${id}`;
    const src = `/assets/campaigns/${id}.webp`;
    const inquiry = `${data.emailMailto}?subject=${encodeURIComponent(item.name + ' — ' + s.request)}`;
    const visibility = `data-scene="${id}"${index ? ' hidden' : ''}`;
    fragments.stageHtml += `
      <div ${visibility}>
        <p class="eyebrow">${escapeHtml(s.name)} / ${escapeHtml(s.concept)} ${number} &nbsp;·&nbsp; ${location}</p>
        <h1>${name}</h1>
        <p class="stage-lede">${hook}</p>
        <div class="stage-links">
          <a class="stage-cta" href="${s.ar}?campaign=${id}" data-event="ar">${escapeHtml(s.try)} <span>↗</span></a>
          <a href="#brief">${escapeHtml(s.more)} ↓</a>
        </div>
      </div>`;
    fragments.reelHtml += `
      <a href="#${id}" data-select="${id}" data-inquiry="${inquiry}" aria-label="${name} · ${location}" aria-current="${!index}">
        <img src="/assets/campaigns/${id}-thumb.webp" alt="${alt}"><span>${number}</span>
      </a>`;
    fragments.galleryHtml += `
      <a href="${page}" data-gallery="${id}">
        <img src="${src}" alt="${alt}" loading="lazy">
        <span>${category} / ${location}</span>
        <h3>${name} <span aria-hidden="true">↗</span></h3>
      </a>`;
    fragments.briefHtml += `
        <article ${visibility}>
          <p class="section-label">${category} / ${location}</p>
          <h2>${name} · ${category}</h2>
          <dl>${[['idea', idea], ['action', action], ['metric', metric]].map(([key, text]) =>
            `<div><dt>${escapeHtml(s[key])}</dt><dd>${text}</dd></div>`).join('')}</dl>
          <p class="brief-note">${escapeHtml(s.note)}</p>
          <a class="cta" data-event="inquiry" data-source="brief" href="${inquiry}">${escapeHtml(s.request)} ↗</a>
        </article>`;
  });
  fragments.briefHtml += '</section>';
  return fragments;
}

function prepare(data, detail) {
  const meta = { ...data.meta, width: 1920, height: 1080 };
  const view = { ...data, meta, ...(detail ? showcase(data) : studio(data)),
    entry: detail ? '/assets/campaigns/stage.js' : '/assets/films/studio.js',
    email: data.emailMailto.slice('mailto:'.length),
    portfolioUrl: 'https://lilysummer.github.io/Page/' + (data.lang === 'ko' ? 'ko/' : ''),
    projectMailto: `${data.emailMailto}?subject=${encodeURIComponent(data.header.cta)}`,
    pageClass: detail ? 'showcase' : 'home',
    enUrl: detail ? '/en/campaigns.html' : '/',
    koUrl: detail ? '/campaigns.html' : '/ko/',
  };
  if (detail) {
    meta.ogImage = '/assets/campaigns/tide.webp';
    meta.ogImageAlt = data.showcase.items[0].alt;
    meta.width = 1280;
    meta.height = 720;
    meta.title = data.showcase.title;
    meta.description = data.showcase.description;
    view.canonical = 'https://epispace.kr' + data.showcase.url;
  } else if (!fs.existsSync(path.join(root, meta.ogImage.slice(1)))) {
    meta.ogImage = data.hero.poster;
    meta.ogImageAlt = data.commercials.items[0].alt;
    meta.width = 788;
    meta.height = 1400;
  } else if (meta.ogImage.endsWith('softwake.webp')) {
    meta.width = 788;
    meta.height = 1400;
  }
  view.metaDescriptionJson = JSON.stringify(detail ? data.showcase.description : data.meta.description);
  view.navHtml = data.nav.map((item) => {
    const href = detail && item.href.startsWith('#') ? data.header.logoHref + item.href : item.href;
    return `<a href="${escapeHtml(href)}">${escapeHtml(item.label)}</a>`;
  }).join('\n');
  view.menuHtml = view.navHtml;
  view.langHtml = data.langs.map((item) => {
    const current = item.current ? ' aria-current="page"' : '';
    return `<a href="${item.hreflang === 'ko' ? view.koUrl : view.enUrl}" hreflang="${escapeHtml(item.hreflang)}"${current}>${escapeHtml(item.code)}</a>`;
  }).join('\n<span aria-hidden="true">|</span>\n');
  view.firmHtml = data.firm.map((item) => `
<article class="firm-pillar">
  <div class="firm-copy">
    <span class="firm-idx">${escapeHtml(item.idx)}</span>
    <h3>${escapeHtml(item.title)}</h3>
    <p>${escapeHtml(item.body)}</p>
    <p class="firm-from">${escapeHtml(item.from)}</p>
  </div>
</article>`).join('\n');
  view.bundlesHtml = data.bundles.map((item) => `
<article class="bundle ${escapeHtml(item.className)}">
  <div>
    <h3>${escapeHtml(item.title)}</h3>
    <ul>${item.includes.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>
  </div>
</article>`).join('\n');
  view.proofHtml = data.proof.map((line) => `<li>${escapeHtml(line)}</li>`).join('\n');
  return view;
}

function render(tpl, data) {
  return tpl
    .replace(/\{\{\{([\w.]+)\}\}\}/g, (_, key) => {
      const value = get(data, key);
      if (value == null) throw new Error('missing raw ' + key);
      return String(value);
    })
    .replace(/\{\{([\w.]+)\}\}/g, (_, key) => {
      const value = get(data, key);
      if (value == null) throw new Error('missing ' + key);
      return escapeHtml(value);
    });
}

function assertCopy(html, file) {
  const banned = html.match(/유미|yumi|Yuni|윤슬|Yunseul/i);
  if (banned) throw new Error(file + ' contains banned name: ' + banned[0]);
  assertPublicCopy(html, file);
}

function main() {
  const en = readJson('en.json');
  const ko = readJson('ko.json');
  assertSameKeys(en, ko);
  for (const file of ['news.html', 'en/news.html', 'epispace-landing.html', 'ar.html',
    'proposal-download.html', 'en/proposal-download.html', 'assets/epispace-business-proposal.pdf']) {
    assertPublicCopy(fs.readFileSync(path.join(root, file), 'utf8'), file);
  }
  const pages = [
    ['index.html', en],
    ['ko/index.html', ko],
    ['campaigns.html', ko, true],
    ['en/campaigns.html', en, true]
  ];
  pages.forEach(([file, data, detail]) => {
    const layout = template.replace(/<!-- (home|campaign):start -->([\s\S]*?)<!-- \1:end -->/g,
      (_, section, body) => (section === 'campaign') === Boolean(detail) ? body : '');
    const html = render(layout, prepare(data, detail)).replace(/[ \t]+$/gm, '');
    if (/\{\{/.test(html)) throw new Error(file + ' still has template markers');
    assertCopy(html, file);
    fs.writeFileSync(path.join(root, file), html);
    console.log('wrote ' + file);
  });
}

main();
