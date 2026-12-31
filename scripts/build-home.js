#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const { assertPublicCopy } = require('./public-copy');

const root = path.join(__dirname, '..');
const template = fs.readFileSync(path.join(root, 'templates/home.html'), 'utf8');
const serviceTemplate = fs.readFileSync(path.join(root, 'templates/service.html'), 'utf8');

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
  requireAsset(feature.poster, 'films.feature.poster');
  requireAsset(feature.background, 'films.feature.background');
  requireAsset(feature.ar.src, 'films.feature.ar.src');
  const filmId = youtubeId(feature.youtube);
  const filmHtml = `<article class="feature-film" data-film data-youtube="${escapeHtml(feature.youtube)}" data-youtube-id="${escapeHtml(filmId)}">
      <button type="button" class="film-stage-open" aria-label="${escapeHtml(feature.title)}">
        <img src="${escapeHtml(feature.poster)}" alt="${escapeHtml(feature.alt)}">
      </button>
      <div class="film-player" hidden></div>
      <noscript><a href="${escapeHtml(feature.youtube)}">${escapeHtml(feature.title)}</a></noscript>
    </article>`;
  const awardsHtml = feature.awards.map((item) => `<li>
        <span class="award-name">${escapeHtml(item.name)}</span>
        <span class="award-status">${escapeHtml(item.status)}</span>
      </li>`).join('\n');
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
  const streetFeature = data.street.feature;
  requireAsset(streetFeature.video, 'street.feature.video');
  requireAsset(streetFeature.poster, 'street.feature.poster');
  const streetFeatureHtml = `<article class="street-feature" data-street-feature>
      <div class="street-pair">
        <figure class="street-turn">
          <img src="${escapeHtml(streetFeature.poster)}" alt="${escapeHtml(streetFeature.alt)}">
          <video muted loop playsinline preload="none" poster="${escapeHtml(streetFeature.poster)}" data-loop="${escapeHtml(streetFeature.video)}" aria-label="${escapeHtml(streetFeature.alt)}"></video>
        </figure>
        <div class="spot-label">
          <h3>${escapeHtml(streetFeature.title)}</h3>
          <p>${escapeHtml(streetFeature.tag)}</p>
          <p>${escapeHtml(streetFeature.body)}</p>
        </div>
      </div>
    </article>`;
  const servicesHtml = data.services.items.map((item) => {
    item.thumbs.forEach((thumb, index) => requireAsset(thumb.src, 'services.' + item.idx + '.thumbs[' + index + ']'));
    const more = (data.pages.items || []).filter((page) => page.serviceIdx === item.idx).map((page) =>
      `<a class="service-more" href="${escapeHtml(page.path)}" aria-label="${escapeHtml(data.pages.more + ' · ' + page.h1)}">${escapeHtml(data.pages.moreFor.replace('{x}', page.short))}</a>`).join('');
    return `<article class="service-card">
      <div class="service-thumbs">${item.thumbs.map((thumb) => `<img src="${escapeHtml(thumb.src)}" alt="${escapeHtml(thumb.alt)}" loading="lazy">`).join('')}</div>
      <div class="service-body">
        <span class="service-idx">${escapeHtml(item.idx)}</span>
        <h3>${escapeHtml(item.title)}</h3>
        <p class="service-what">${escapeHtml(item.what)}</p>
        <p class="service-who">${escapeHtml(item.who)}</p>
        <ul>${item.includes.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>
        <div class="service-links">
          ${more}
          <a class="service-quote" href="${escapeHtml(data.emailMailto)}?subject=${encodeURIComponent(item.title)}" data-project data-source="service-${escapeHtml(item.idx)}">${escapeHtml(data.services.quote)} →</a>
        </div>
      </div>
    </article>`;
  }).join('\n');
  const processHtml = data.process.steps.map((step, index) => `<li>
      <span class="process-dot">${index + 1}</span>
      <h3>${escapeHtml(step.title)}</h3>
      <p>${escapeHtml(step.body)}</p>
    </li>`).join('\n');
  const loopHtml = data.loop.nodes.map((node, index) => `<li>
      <span class="how-num">${index + 1}</span>
      <h3>${escapeHtml(node.title)}</h3>
      <p>${escapeHtml(node.body)}</p>
    </li>`).join('\n');
  const groupHtml = data.works.groups.map((group) => `<div class="works-group">
      <span>${escapeHtml(group.idx)}</span>
      <h3>${escapeHtml(group.title)}</h3>
      <p>${escapeHtml(group.sub)}</p>
    </div>`);
  const seriesHtml = data.series.items.map((item) => {
    requireAsset(item.poster, item.id + '.poster');
    requireAsset(item.loop, item.id + '.loop');
    requireAsset(item.play, item.id + '.play');
    return `<article class="spot series-${escapeHtml(item.shape)}" data-commercial="${escapeHtml(item.id)}" data-play="${escapeHtml(item.play)}">
      <button type="button" class="spot-stage" aria-label="${escapeHtml(item.title)}">
        <img src="${escapeHtml(item.poster)}" alt="${escapeHtml(item.alt)}" loading="lazy">
        <video class="spot-loop" muted loop playsinline preload="none" poster="${escapeHtml(item.poster)}" data-loop="${escapeHtml(item.loop)}"></video>
      </button>
      <video class="spot-full" muted playsinline controls preload="none" poster="${escapeHtml(item.poster)}" hidden></video>
      <div class="spot-label">
        <h3>${escapeHtml(item.title)}</h3>
        <p>${escapeHtml(item.tag)}</p>
      </div>
    </article>`;
  }).join('\n');
  const asksHtml = data.contact.asks.map((line) => `<li>${escapeHtml(line)}</li>`).join('\n');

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
    if (item.video) requireAsset(item.video, item.title + '.video');
    return `<li class="work-tile">
  <a href="${escapeHtml(item.href)}">
    <div class="work-visual">
      <img class="frame" src="${escapeHtml(item.image)}" alt="${escapeHtml(item.alt)}" width="1200" height="1500" loading="lazy">
      ${item.video ? `<video muted loop playsinline preload="none" poster="${escapeHtml(item.image)}" data-loop="${escapeHtml(item.video)}" data-hover-loop aria-label="${escapeHtml(item.alt)}"></video>` : ''}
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

  return { commercialsHtml, filmHtml, oohHtml, casesHtml, exhibitionsHtml, awardsHtml, loopsHtml, stillsHtml, streetFeatureHtml, servicesHtml, processHtml, loopHtml, seriesHtml, asksHtml,
    group0Html: groupHtml[0], group1Html: groupHtml[1], group2Html: groupHtml[2] };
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
    contactMailto: detail ? data.emailMailto : `${data.emailMailto}?subject=${encodeURIComponent(data.header.cta)}&body=${encodeURIComponent(data.contact.asks.map((line, index) => `${index + 1}. ${line}: `).join('\n') + '\n')}`,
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
  } else if (meta.ogImage.endsWith('og-home.jpg')) {
    meta.width = 1200;
    meta.height = 630;
  } else if (meta.ogImage.endsWith('softwake.webp')) {
    meta.width = 788;
    meta.height = 1400;
  }
  view.metaDescriptionJson = JSON.stringify(detail ? data.showcase.description : data.meta.description);
  view.navHtml = data.nav.map((item) => {
    const href = detail && item.href.startsWith('#') ? data.header.logoHref + item.href : item.href;
    const external = /^https?:\/\//.test(item.href) ? ' target="_blank" rel="noopener"' : '';
    return `<a href="${escapeHtml(href)}"${external}>${escapeHtml(item.label)}</a>`;
  }).join('\n');
  view.menuHtml = view.navHtml;
  view.langHtml = data.langs.map((item) => {
    const current = item.current ? ' aria-current="page"' : '';
    return `<a href="${item.hreflang === 'ko' ? view.koUrl : view.enUrl}" hreflang="${escapeHtml(item.hreflang)}"${current}>${escapeHtml(item.code)}</a>`;
  }).join('\n<span aria-hidden="true">|</span>\n');
  view.factsHtml = (data.process.facts || []).map((f) => `<div><dt>${escapeHtml(f.term)}</dt><dd>${escapeHtml(f.body)}</dd></div>`).join('\n');
  view.faqHtml = data.faq.items.map((f) => `<details><summary>${escapeHtml(f.q)}</summary><p>${escapeHtml(f.a)}</p></details>`).join('\n');
  view.faqJson = JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: data.faq.items.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }).replace(/</g, '\\u003c');
  view.trustHtml = (data.trust || []).map((line) => `<li>${escapeHtml(line)}</li>`).join('\n');
  view.footerNavHtml = footerNav(data, detail ? data.header.logoHref : '', view.portfolioUrl);
  view.servicesJson = detail ? '[]' : JSON.stringify(data.services.items.map((item) => ({
    '@type': 'Service',
    name: item.title,
    description: item.what + '. ' + item.includes.join(', ') + '.',
    serviceType: item.title,
    provider: { '@id': 'https://epispace.kr/#studio' },
    areaServed: ['KR', 'CA'],
    url: data.canonical + '#services',
  })));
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

function filmCard(item) {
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
}

function loopFigure(video, poster, alt, label) {
  requireAsset(video, label + '.video');
  requireAsset(poster, label + '.poster');
  return `<figure class="service-loop">
      <img src="${escapeHtml(poster)}" alt="${escapeHtml(alt)}">
      <video muted loop playsinline preload="none" poster="${escapeHtml(poster)}" data-loop="${escapeHtml(video)}" data-hover-loop aria-label="${escapeHtml(alt)}"></video>
      <figcaption>${escapeHtml(label)}</figcaption>
    </figure>`;
}

function footerNav(data, homePrefix, portfolioUrl) {
  const link = (href, label, external) => `<a href="${escapeHtml(href)}"${external ? ' target="_blank" rel="noopener"' : ''}>${escapeHtml(label)}${external ? ' ↗' : ''}</a>`;
  const fix = (href) => (href.startsWith('#') ? homePrefix + href : href);
  const services = data.nav.filter((item) => !item.href.startsWith('#')).map((item) => link(item.href, item.label));
  const studio = data.nav.filter((item) => item.href.startsWith('#')).map((item) => link(fix(item.href), item.label));
  const more = [
    link(data.the98.href, data.the98.nav, true),
    ...(data.footerLinks || []).map((item) => link(item.href, item.label)),
    link(portfolioUrl, data.creator, true),
    link('/privacy.html', data.footerNav.privacy),
  ];
  const group = (title, links) => `<div><h2>${escapeHtml(title)}</h2>${links.join('\n')}</div>`;
  return `<nav class="footer-nav" aria-label="${escapeHtml(data.footerNav.more)}">${group(data.footerNav.services, services)}${group(data.footerNav.studio, studio)}${group(data.footerNav.more, more)}</nav>`;
}

function chromeHeader(data, koUrl, enUrl, currentHref) {
  const nav = data.nav.map((item) => {
    const href = item.href.startsWith('#') ? data.header.logoHref + item.href : item.href;
    return `<a href="${escapeHtml(href)}"${href === currentHref ? ' aria-current="page"' : ''}>${escapeHtml(item.label)}</a>`;
  }).join('\n                ');
  const lang = data.langs.map((item) => {
    const current = item.hreflang === data.lang ? ' aria-current="page"' : '';
    return `<a href="${item.hreflang === 'ko' ? koUrl : enUrl}" hreflang="${escapeHtml(item.hreflang)}"${current}>${escapeHtml(item.code)}</a>`;
  }).join('\n<span aria-hidden="true">|</span>\n');
  const mail = `${data.emailMailto}?subject=${encodeURIComponent(data.header.cta)}`;
  return `<a class="skip" href="#main">${escapeHtml(data.skip)}</a>
    <header class="site-header">
        <div class="wrap bar">
            <a class="logo" href="${escapeHtml(data.header.logoHref)}"><img src="/assets/epispace-logo.png" alt="${escapeHtml(data.header.logo)}" width="86" height="36"></a>
            <nav class="nav" aria-label="${escapeHtml(data.header.navLabel)}">
                ${nav}
            </nav>
            <div class="bar-end">
                <nav class="lang" aria-label="${escapeHtml(data.langLabel)}">${lang}</nav>
                <a class="header-cta" href="${escapeHtml(mail)}" data-source="header">${escapeHtml(data.header.cta)} ↗</a>
                <button class="menu-btn" type="button" aria-expanded="false" aria-controls="menu" data-menu-button>
                    <span class="visually-hidden">${escapeHtml(data.menuLabel)}</span>
                    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M4 7h16M4 12h16M4 17h16"></path>
                    </svg>
                </button>
            </div>
        </div>
        <div class="wrap menu" id="menu" data-menu hidden>
            ${nav}
            <a href="${escapeHtml(mail)}" data-source="menu">${escapeHtml(data.header.cta)} ↗</a>
        </div>
    </header>`;
}

function chromeFooter(data) {
  const email = data.emailMailto.slice('mailto:'.length);
  const portfolio = 'https://lilysummer.github.io/Page/' + (data.lang === 'ko' ? 'ko/' : '');
  return `<footer class="site-footer">
        <div class="wrap">
            <p>${escapeHtml(data.footer)} · <a href="${escapeHtml(data.emailMailto)}" data-source="footer">${escapeHtml(email)}</a></p>
            <p>${escapeHtml(data.address)}</p>
            <p>${escapeHtml(data.legal)}</p>
            ${footerNav(data, data.header.logoHref, portfolio)}
        </div>
    </footer>`;
}

function applyChrome(file, data, koUrl, enUrl) {
  const target = path.join(root, file);
  let html = fs.readFileSync(target, 'utf8');
  const swap = (name, body) => {
    const re = new RegExp(`<!-- chrome:${name}:start -->[\\s\\S]*?<!-- chrome:${name}:end -->`);
    if (!re.test(html)) throw new Error(file + ' is missing the chrome:' + name + ' markers');
    html = html.replace(re, () => `<!-- chrome:${name}:start -->\n    ${body}\n    <!-- chrome:${name}:end -->`);
  };
  swap('header', chromeHeader(data, koUrl, enUrl, '/' + file));
  swap('footer', chromeFooter(data));
  fs.writeFileSync(target, html);
  console.log('wrote shared header and footer into ' + file);
}

function applyStartLinks(file, data) {
  const target = path.join(root, file);
  let html = fs.readFileSync(target, 'utf8');
  const re = /<!-- chrome:links:start -->[\s\S]*?<!-- chrome:links:end -->/;
  if (!re.test(html)) throw new Error(file + ' is missing the chrome:links markers');
  const links = data.nav.map((item) => `<a href="${escapeHtml(item.href.startsWith('#') ? data.header.logoHref + item.href : item.href)}">${escapeHtml(item.label)}</a>`).join('');
  html = html.replace(re, () => `<!-- chrome:links:start -->\n        <nav class="start-links" aria-label="${escapeHtml(data.header.navLabel)}">${links}</nav>\n        <!-- chrome:links:end -->`);
  fs.writeFileSync(target, html);
  console.log('wrote menu links into ' + file);
}

function serviceHero(data, page) {
  let video, poster, alt, caption = '', tall = true;
  if (page.id === 'ai-ad-video') {
    video = data.hero.video; poster = data.hero.poster; alt = page.h1; tall = false;
  } else if (page.id === 'content-series') {
    const first = data.series.items[0];
    video = first.loop; poster = first.poster; alt = first.alt; caption = `${first.title} · ${first.tag}`; tall = false;
  } else if (page.id === 'virtual-ooh') {
    const item = data.ooh.items[0];
    video = item.video; poster = item.poster; alt = item.title; caption = `${item.title} · ${item.place} · ${item.note}`;
  } else {
    const museum = data.street.cases[1];
    video = museum.video; poster = museum.image; alt = museum.alt; caption = museum.title;
  }
  requireAsset(video, page.id + '.hero.video');
  requireAsset(poster, page.id + '.hero.poster');
  return `<figure class="service-hero-media${tall ? ' is-tall' : ''}">
      <video autoplay muted loop playsinline poster="${escapeHtml(poster)}" src="${escapeHtml(video)}" aria-label="${escapeHtml(alt)}"></video>
      ${caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : ''}
    </figure>`;
}

function serviceCases(data, page) {
  if (page.id === 'content-series') {
    return `<div class="series-row">${studio({ ...data, series: { items: data.series.items.slice(1) } }).seriesHtml}</div>`;
  }
  if (page.id === 'ai-ad-video') {
    return `<div class="commercial-grid">${data.commercials.items.map(filmCard).join('\n')}</div>`;
  }
  if (page.id === 'virtual-ooh') {
    const item = data.ooh.items[0];
    requireAsset(item.video, 'ooh.video');
    requireAsset(item.poster, 'ooh.poster');
    const film = `<article class="ooh-card" data-ooh="${escapeHtml(item.title)}">
        <button type="button" class="ooh-stage" aria-label="${escapeHtml(item.title)}">
          <img src="${escapeHtml(item.poster)}" alt="">
          <video muted playsinline preload="none" poster="${escapeHtml(item.poster)}" data-src="${escapeHtml(item.video)}"></video>
          <span class="ooh-badge">${escapeHtml(data.ooh.label)}</span>
        </button>
        <div class="spot-label">
          <h3>${escapeHtml(item.title)}</h3>
          <p>${escapeHtml(item.place)}</p>
          <p>${escapeHtml(item.note)}</p>
        </div>
      </article>`;
    const nodes = data.loop.nodes.map((node, index) => `<li>
        <span class="how-num">${index + 1}</span>
        <h3>${escapeHtml(node.title)}</h3>
        <p>${escapeHtml(node.body)}</p>
      </li>`).join('\n');
    return `<div class="service-ooh">
        <div class="how-chain">
          <p class="section-lead">${escapeHtml(data.loop.lead)}</p>
          <ol class="how-nodes">${nodes}</ol>
          <p class="how-report"><strong>${escapeHtml(data.loop.reportStrong)}</strong> ${escapeHtml(data.loop.report)}</p>
        </div>
      </div>`;
  }
  const museum = data.street.cases[1];
  const feature = data.street.feature;
  const cards = data.street.cases.filter((item) => item !== museum).map((item) => {
    requireAsset(item.image, item.title);
    return `<li class="work-tile">
      <div class="work-visual">
        <img class="frame" src="${escapeHtml(item.image)}" alt="${escapeHtml(item.alt)}" width="1200" height="1500" loading="lazy">
      </div>
      <div class="work-meta">
        <span class="work-tag">${escapeHtml(item.tag)}</span>
        <span class="work-title">${escapeHtml(item.title)}</span>
        <span class="work-body">${escapeHtml(item.body)}</span>
      </div>
    </li>`;
  }).join('\n');
  return `<div class="service-webar">
      <div class="service-webar-loops">
      ${loopFigure(feature.video, feature.poster, feature.alt, feature.title)}
      </div>
      <ul class="work-wall">${cards}</ul>
    </div>`;
}

function prepareService(data, page) {
  const service = data.services.items.find((item) => item.idx === page.serviceIdx);
  if (!service) throw new Error('Missing service ' + page.serviceIdx);
  const koPath = data.lang === 'ko' ? page.path : page.altPath;
  const enPath = data.lang === 'ko' ? page.altPath : page.path;
  const view = {
    ...data,
    page,
    meta: {
      title: page.title,
      description: page.description,
      ogImage: '/assets/selected/og-home.jpg',
      ogImageAlt: data.meta.ogImageAlt,
      width: 1200,
      height: 630,
    },
    canonical: 'https://epispace.kr' + page.path,
    enUrl: enPath,
    koUrl: koPath,
    email: data.emailMailto.slice('mailto:'.length),
    portfolioUrl: 'https://lilysummer.github.io/Page/' + (data.lang === 'ko' ? 'ko/' : ''),
    projectMailto: `${data.emailMailto}?subject=${encodeURIComponent(page.h1)}`,
    contactMailto: `${data.emailMailto}?subject=${encodeURIComponent(page.h1)}&body=${encodeURIComponent(data.contact.asks.map((line, index) => `${index + 1}. ${line}: `).join('\n') + '\n')}`,
    metaDescriptionJson: JSON.stringify(page.description),
    includesHtml: (page.includeOrder ? page.includeOrder.map((i) => service.includes[i]) : service.includes).map((line) => `<li>${escapeHtml(line)}</li>`).join('\n'),
    heroMediaHtml: serviceHero(data, page),
    casesHtml: serviceCases(data, page),
    processHtml: data.process.steps.map((step, index) => `<li>
      <span class="process-dot">${index + 1}</span>
      <h3>${escapeHtml(step.title)}</h3>
      <p>${escapeHtml(step.body)}</p>
    </li>`).join('\n'),
    factsHtml: data.process.facts.map((fact) => `<div><dt>${escapeHtml(fact.term)}</dt><dd>${escapeHtml(fact.body)}</dd></div>`).join('\n'),
    asksHtml: data.contact.asks.map((line) => `<li>${escapeHtml(line)}</li>`).join('\n'),
    faqHtml: page.faq.map((item) => `<details><summary>${escapeHtml(item.q)}</summary><p>${escapeHtml(item.a)}</p></details>`).join('\n'),
    faqJson: JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: page.faq.map((item) => ({ '@type': 'Question', name: item.q, acceptedAnswer: { '@type': 'Answer', text: item.a } })),
    }).replace(/</g, '\\u003c'),
  };
  view.navHtml = data.nav.map((item) => {
    const href = item.href.startsWith('#') ? data.header.logoHref + item.href : item.href;
    const external = /^https?:\/\//.test(item.href) ? ' target="_blank" rel="noopener"' : '';
    const here = item.href === page.path ? ' aria-current="page"' : '';
    return `<a href="${escapeHtml(href)}"${external}${here}>${escapeHtml(item.label)}</a>`;
  }).join('\n');
  view.menuHtml = view.navHtml;
  view.langHtml = data.langs.map((item) => {
    const current = item.hreflang === data.lang ? ' aria-current="page"' : '';
    const href = item.hreflang === 'ko' ? koPath : enPath;
    return `<a href="${href}" hreflang="${escapeHtml(item.hreflang)}"${current}>${escapeHtml(item.code)}</a>`;
  }).join('\n<span aria-hidden="true">|</span>\n');
  const homeUrl = 'https://epispace.kr' + data.header.logoHref;
  view.pageJson = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Service',
        name: page.h1,
        description: page.description,
        serviceType: page.h1,
        url: view.canonical,
        provider: {
          '@type': 'Organization',
          '@id': 'https://epispace.kr/#studio',
          name: 'Epispace',
          url: 'https://epispace.kr/',
          address: {
            '@type': 'PostalAddress',
            streetAddress: '86 Jungjeong-ro, 3F 302-D',
            addressLocality: 'Seogwipo',
            addressRegion: 'Jeju',
            addressCountry: 'KR',
          },
        },
        areaServed: ['KR', 'CA'],
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: data.lang === 'ko' ? '홈' : 'Home', item: homeUrl },
          { '@type': 'ListItem', position: 2, name: page.h1, item: view.canonical },
        ],
      },
    ],
  }).replace(/</g, '\\u003c');
  view.footerNavHtml = footerNav(data, data.header.logoHref, view.portfolioUrl);
  return view;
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
  applyChrome('news.html', ko, '/news.html', '/en/news.html');
  applyChrome('en/news.html', en, '/news.html', '/en/news.html');
  applyChrome('privacy.html', ko, '/privacy.html', '/privacy.html');
  applyChrome('terms.html', ko, '/terms.html', '/terms.html');
  applyChrome('proposal-download.html', ko, '/proposal-download.html', '/en/proposal-download.html');
  applyChrome('en/proposal-download.html', en, '/proposal-download.html', '/en/proposal-download.html');
  applyStartLinks('cherry-blossom-ar.html', ko);
  applyStartLinks('en/cherry-blossom-ar.html', en);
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
  for (const data of [ko, en]) {
    for (const page of data.pages.items) {
      const file = page.path.slice(1);
      const html = render(serviceTemplate, prepareService(data, page)).replace(/[ \t]+$/gm, '');
      if (/\{\{/.test(html)) throw new Error(file + ' still has template markers');
      assertCopy(html, file);
      fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      fs.writeFileSync(path.join(root, file), html);
      console.log('wrote ' + file);
    }
  }
}

main();
