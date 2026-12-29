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

function media(item, eager, extraClass) {
  if (!item.image) return '';
  const src = item.image.startsWith('/') ? item.image : '/assets/images/' + item.image;
  const file = path.join(root, src.slice(1));
  const fit = item.fit === 'contain' ? ' is-contain' : '';
  const klass = ['frame', item.frame, extraClass, fit].filter(Boolean).join(' ');
  if (!fs.existsSync(file)) {
    return `<div class="${klass} slot"><span>${escapeHtml(item.image)} · ${escapeHtml(item.ratioNote || '')}</span></div>`;
  }
  const loading = eager ? 'eager' : 'lazy';
  const priority = eager ? ' fetchpriority="high"' : '';
  return `<img class="${klass}" src="${escapeHtml(src)}" alt="${escapeHtml(item.alt)}" width="1200" height="900" loading="${loading}"${priority}>`;
}

function showcase(data, detail) {
  const s = data.showcase;
  const fragments = { stageHtml: '', reelHtml: '', galleryHtml: '', briefHtml: '' };
  if (detail) fragments.briefHtml = '<section class="wrap brief" id="brief">';
  s.items.forEach((item, index) => {
    const { id, name, location, category, hook, alt, idea, action, metric } =
      Object.fromEntries(Object.entries(item).map(([k, v]) => [k, escapeHtml(v)]));
    const number = String(index + 1).padStart(2, '0');
    const page = `${s.url}#${id}`;
    const src = `/assets/campaigns/${id}.webp`;
    const inquiry = `${data.emailMailto}?subject=${encodeURIComponent(item.name + ' — ' + s.request)}`;
    const visibility = `data-scene="${id}"${index ? ' hidden' : ''}`;
    const destination = detail ? `${s.ar}?campaign=${id}` : page;
    fragments.stageHtml += `
      <div ${visibility}>
        <p class="eyebrow">${escapeHtml(s.name)} / ${escapeHtml(s.concept)} ${number} &nbsp;·&nbsp; ${location}${detail ? '' : ' · ' + name}</p>
        <h1>${detail ? name : hook}</h1>
        <p class="stage-lede">${detail ? hook : escapeHtml(data.hero.sub)}</p>
        <div class="stage-links">
          <a class="stage-cta" href="${destination}" data-event="${detail ? 'ar' : 'explore'}">${escapeHtml(detail ? s.try : data.hero.primaryCta)} <span>↗</span></a>
          ${detail ? `<a href="#brief">${escapeHtml(s.more)} ↓</a>` :
            `<a href="${s.ar}?campaign=${id}" data-event="ar">${escapeHtml(s.try)} ↗</a>`}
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
    if (detail) {
      fragments.briefHtml += `
        <article ${visibility}>
          <p class="section-label">${category} / ${location}</p>
          <h2>${name} · ${category}</h2>
          <dl>${[['idea', idea], ['action', action], ['metric', metric]].map(([key, text]) =>
            `<div><dt>${escapeHtml(s[key])}</dt><dd>${text}</dd></div>`).join('')}</dl>
          <p class="brief-note">${escapeHtml(s.note)}</p>
          <a class="cta" data-event="inquiry" data-source="brief" href="${inquiry}">${escapeHtml(s.request)} ↗</a>
        </article>`;
    }
  });
  if (detail) fragments.briefHtml += '</section>';
  return fragments;
}

function prepare(data, detail) {
  const meta = { ...data.meta };
  const view = { ...data, meta, ...showcase(data, detail),
    email: data.emailMailto.slice('mailto:'.length),
    portfolioUrl: 'https://lilysummer.github.io/Page/' + (data.lang === 'ko' ? 'ko/' : ''),
    projectMailto: `${data.emailMailto}?subject=${encodeURIComponent(data.header.cta)}`,
    pageClass: detail ? 'showcase' : 'home',
    enUrl: detail ? '/en/campaigns.html' : '/',
    koUrl: detail ? '/campaigns.html' : '/ko/',
  };
  if (detail) {
    meta.title = data.showcase.title;
    meta.description = data.showcase.description;
    view.canonical = 'https://epispace.kr' + data.showcase.url;
  }
  view.metaDescriptionJson = JSON.stringify(data.meta.description);
  view.navHtml = data.nav.map((item) => {
    const href = detail && item.href.startsWith('#') ? data.header.logoHref + item.href : item.href;
    return `<a href="${escapeHtml(href)}">${escapeHtml(item.label)}</a>`;
  }).join('\n');
  view.menuHtml = view.navHtml;
  view.langHtml = data.langs.map((item) => {
    const current = item.current ? ' aria-current="page"' : '';
    return `<a href="${item.hreflang === 'ko' ? view.koUrl : view.enUrl}" hreflang="${escapeHtml(item.hreflang)}"${current}>${escapeHtml(item.code)}</a>`;
  }).join('\n<span aria-hidden="true">|</span>\n');
  view.workHtml = data.work.map((item) => `
<li class="work-tile">
  <a href="${escapeHtml(item.href)}">
    <div class="work-visual">
      ${item.image ? media(item, false) : `<div class="swatch ${escapeHtml(item.swatch || '')}"></div>`}
    </div>
    <div class="work-meta">
      <span class="work-tag">${escapeHtml(item.tag)}</span>
      <span class="work-title">${escapeHtml(item.title)}</span>
      <span class="work-body">${escapeHtml(item.body)}</span>
    </div>
  </a>
</li>`).join('\n');
  view.firmHtml = data.firm.map((item) => `
<article class="firm-pillar">
  <div class="firm-copy">
    <span class="firm-idx">${escapeHtml(item.idx)}</span>
    <h3>${escapeHtml(item.title)}</h3>
    <p>${escapeHtml(item.body)}</p>
    <p class="firm-from">${escapeHtml(item.from)}</p>
  </div>
  ${media(item, false)}
</article>`).join('\n');
  view.bundlesHtml = data.bundles.map((item) => `
<article class="bundle ${escapeHtml(item.className)}" id="${escapeHtml(item.id)}">
  <div>
    <h3${item.id === 'starter' ? ' id="starter-title"' : ''}>${escapeHtml(item.title)}</h3>
    <ul>${item.includes.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>
  </div>
</article>`).join('\n');
  view.proofHtml = data.proof.map((line) => `<li>${escapeHtml(line)}</li>`).join('\n');
  view.processHtml = data.process.map((item, index) => `
<li>
  <span class="num">${String(index + 1).padStart(2, '0')}</span>
  <div>
    <h3>${escapeHtml(item.title)}</h3>
    <p>${escapeHtml(item.body)}</p>
  </div>
</li>`).join('\n');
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
    const layout = detail ? template.replace(/<!-- home:start -->[\s\S]*?<!-- home:end -->/, '') : template;
    const html = render(layout, prepare(data, detail)).replace(/[ \t]+$/gm, '');
    if (/\{\{/.test(html)) throw new Error(file + ' still has template markers');
    assertCopy(html, file);
    fs.writeFileSync(path.join(root, file), html);
    console.log('wrote ' + file);
  });
}

main();
