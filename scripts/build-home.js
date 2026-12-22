#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const template = fs.readFileSync(path.join(root, 'templates/home.html'), 'utf8');

const PAGE_IDS = ['home', 'marketing', 'webar', 'workshops', 'firm', 'contact'];

function readJson(name) {
  return JSON.parse(fs.readFileSync(path.join(root, 'content', name), 'utf8'));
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

function imageSize(file) {
  const data = fs.readFileSync(file);
  if (data[0] === 0x89 && data[1] === 0x50) {
    return { w: data.readUInt32BE(16), h: data.readUInt32BE(20) };
  }
  if (data[0] === 0xff && data[1] === 0xd8) {
    let i = 2;
    while (i < data.length - 8) {
      if (data[i] !== 0xff) { i += 1; continue; }
      const marker = data[i + 1];
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        return { h: data.readUInt16BE(i + 5), w: data.readUInt16BE(i + 7) };
      }
      if (marker === 0xd8 || marker === 0xd9) { i += 2; continue; }
      i += 2 + data.readUInt16BE(i + 2);
    }
  }
  return { w: 1200, h: 900 };
}

function media(item, eager, extraClass) {
  if (!item || !item.image) return '';
  const src = item.image.startsWith('/') ? item.image : '/assets/images/' + item.image;
  const file = path.join(root, src.slice(1));
  const fit = item.fit === 'contain' ? ' is-contain' : '';
  const klass = ['frame', item.frame, extraClass, fit].filter(Boolean).join(' ');
  if (!fs.existsSync(file)) {
    return `<div class="${klass} slot"><span>${escapeHtml(item.image)} · ${escapeHtml(item.ratioNote || '')}</span></div>`;
  }
  const size = imageSize(file);
  const loading = eager ? 'eager' : 'lazy';
  const priority = eager ? ' fetchpriority="high"' : '';
  const sizes = eager ? ' sizes="(min-width: 900px) 26rem, 100vw"' : '';
  return `<img class="${klass}" src="${escapeHtml(src)}" alt="${escapeHtml(item.alt || '')}" width="${size.w}" height="${size.h}" loading="${loading}"${priority}${sizes}>`;
}

function href(lang, id) {
  if (id === 'home') return lang === 'ko' ? '/ko/' : '/';
  return (lang === 'ko' ? '/ko' : '') + '/' + id + '/';
}

function contactMailto(data, topic) {
  const subject = encodeURIComponent(topic || data.cta.title);
  return 'mailto:contact@epispace.kr?subject=' + subject;
}

function jsonLd(data) {
  const ko = data.lang === 'ko';
  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': ['Organization', 'ProfessionalService'],
        '@id': 'https://epispace.kr/#org',
        name: 'Epispace',
        alternateName: ko ? '에피스페이스' : 'Epispace',
        url: 'https://epispace.kr/',
        email: 'contact@epispace.kr',
        image: 'https://epispace.kr' + data.meta.ogImage,
        logo: 'https://epispace.kr/assets/epispace-logo.png',
        description: data.meta.description,
        foundingDate: '2025-05-25',
        founder: { '@type': 'Person', name: ko ? '윤수련' : 'Sooryeon Yoon' },
        address: {
          '@type': 'PostalAddress',
          streetAddress: ko ? '중정로 86, 3층 302-D호' : '302-D, 3F, 86 Jungjeong-ro',
          addressLocality: ko ? '서귀포시' : 'Seogwipo',
          addressRegion: ko ? '제주특별자치도' : 'Jeju',
          addressCountry: 'KR'
        },
        geo: {
          '@type': 'GeoCoordinates',
          latitude: 33.247211,
          longitude: 126.5576718
        },
        areaServed: [
          { '@type': 'City', name: ko ? '서귀포시' : 'Seogwipo' },
          { '@type': 'AdministrativeArea', name: ko ? '제주특별자치도' : 'Jeju' },
          { '@type': 'City', name: 'Vancouver' }
        ],
        knowsAbout: ko
          ? ['AI 마케팅', '숏폼 영상', 'WebAR', '가상 옥외광고', 'AI 영상 강의']
          : ['AI marketing', 'short-form video', 'WebAR', 'virtual OOH', 'AI video workshops'],
        sameAs: [
          data.channels.instagram,
          data.channels.threads,
          data.channels.youtube,
          'https://brunch.co.kr/@sooryeonyoun'
        ],
        identifier: {
          '@type': 'PropertyValue',
          name: ko ? '사업자등록번호' : 'Korean business registration',
          value: '308-16-32557'
        }
      },
      {
        '@type': 'WebSite',
        '@id': 'https://epispace.kr/#website',
        url: 'https://epispace.kr/',
        name: 'Epispace',
        inLanguage: ['ko', 'en'],
        publisher: { '@id': 'https://epispace.kr/#org' }
      },
      {
        '@type': 'WebPage',
        '@id': data.canonical + '#webpage',
        url: data.canonical,
        name: data.meta.title,
        description: data.meta.description,
        inLanguage: data.lang,
        isPartOf: { '@id': 'https://epispace.kr/#website' },
        about: { '@id': 'https://epispace.kr/#org' },
        primaryImageOfPage: { '@type': 'ImageObject', url: 'https://epispace.kr' + data.meta.ogImage },
        speakable: {
          '@type': 'SpeakableSpecification',
          cssSelector: data.pageId === 'home'
            ? ['#hero-title', '.hero .lede']
            : ['#page-title', '.page-head .lede']
        }
      }
    ]
  };
  return JSON.stringify(graph).replace(/</g, '\\u003c');
}

function pageMeta(data, id) {
  if (id === 'home') return { title: data.meta.title, description: data.meta.description };
  if (id === 'marketing') return { title: data.marketing.heading + ' — Epispace', description: data.marketing.lead };
  if (id === 'webar') return { title: data.webar.heading + ' — Epispace', description: data.webar.lead };
  if (id === 'workshops') return { title: data.workshops.heading + ' — Epispace', description: data.workshops.lead };
  if (id === 'firm') return { title: data.firm.heading + ' — Epispace', description: data.firm.lead };
  const contact = data.nav.find((item) => item.id === 'contact');
  return { title: contact.label + ' — Epispace', description: data.address + ' · contact@epispace.kr' };
}

function pageHead(data, title, lede) {
  return `
<header class="page-head">
  <div class="wrap">
    <p class="crumb"><a href="${escapeHtml(href(data.lang, 'home'))}">${escapeHtml(data.header.logo)}</a></p>
    <h1 id="page-title">${escapeHtml(title)}</h1>
    ${lede ? `<p class="lede">${escapeHtml(lede)}</p>` : ''}
  </div>
</header>`;
}

function statsHtml(items, className) {
  return `<ul class="stat-strip ${className || ''}">${items.map((item) => `
<li>
  <span class="stat-value">${escapeHtml(item.value)}</span>
  <span class="stat-label">${escapeHtml(item.label)}</span>
</li>`).join('\n')}</ul>`;
}

function caseCards(data, cases) {
  return `<ul class="case-wall">${cases.map((item) => {
    const visual = item.image
      ? media(item, false)
      : `<div class="swatch ${escapeHtml(item.swatch || '')}"></div>`;
    const badge = item.sample ? `<span class="sample-badge">${escapeHtml(data.sampleLabel)}</span>` : '';
    const inner = `
    <div class="work-visual">${visual}</div>
    <div class="work-meta">
      ${badge}
      <span class="work-tag">${escapeHtml(item.tag)}</span>
      <span class="work-title">${escapeHtml(item.title)}</span>
      <span class="work-body">${escapeHtml(item.body)}</span>
    </div>`;
    if (item.href) {
      return `<li class="work-tile"><a href="${escapeHtml(item.href)}">${inner}</a></li>`;
    }
    return `<li class="work-tile"><div class="case-static">${inner}</div></li>`;
  }).join('\n')}</ul>`;
}

function processHtml(items) {
  return `<ol class="steps">${items.map((item, index) => `
<li>
  <span class="num">${String(index + 1).padStart(2, '0')}</span>
  <div>
    <h3>${escapeHtml(item.title)}</h3>
    <p>${escapeHtml(item.body)}</p>
  </div>
</li>`).join('\n')}</ol>`;
}

function axisContact(data, topic) {
  return `
<p class="axis-cta">
  <a class="cta" href="${escapeHtml(contactMailto(data, topic))}">${escapeHtml(data.contactCta)}</a>
</p>`;
}

function axisPage(data, key) {
  const page = data[key];
  let extras = '';
  if (key === 'marketing') {
    extras = `
<section class="awards" aria-labelledby="awards-title">
  <div class="wrap">
    <h2 id="awards-title">${escapeHtml(page.awardsHeading)}</h2>
    ${statsHtml(page.awardStats, 'is-compact')}
    <p class="note">${escapeHtml(page.awardsNote)}</p>
    <ul class="proof-list">${page.awards.map((line) => `<li>${escapeHtml(line)}</li>`).join('\n')}</ul>
  </div>
</section>
<section class="tools" aria-labelledby="tools-title">
  <div class="wrap">
    <h2 id="tools-title">${escapeHtml(page.toolsHeading)}</h2>
    <ul class="tool-list">${page.tools.map((item) => `
<li>
  <h3>${escapeHtml(item.title)}</h3>
  <p>${escapeHtml(item.body)}</p>
</li>`).join('\n')}</ul>
  </div>
</section>`;
  }
  if (key === 'webar') {
    extras = `
<section class="products" aria-labelledby="products-title">
  <div class="wrap">
    <h2 id="products-title">${escapeHtml(page.productsHeading)}</h2>
    <ul class="product-list">${page.products.map((item) => `
<li>
  <h3>${escapeHtml(item.title)}</h3>
  <p>${escapeHtml(item.body)}</p>
</li>`).join('\n')}</ul>
  </div>
</section>`;
  }
  if (key === 'workshops') {
    extras = `
<section class="next-sessions" aria-labelledby="next-title">
  <div class="wrap">
    <h2 id="next-title">${escapeHtml(page.nextHeading)}</h2>
    <ul class="session-list">${page.next.map((item) => `
<li>
  <h3>${escapeHtml(item.title)}</h3>
  <p>${escapeHtml(item.body)}</p>
</li>`).join('\n')}</ul>
    <p class="axis-cta"><a class="cta" href="${escapeHtml(contactMailto(data, page.contactTopic))}">${escapeHtml(page.nextCta)}</a></p>
  </div>
</section>
<section class="past-sessions" aria-labelledby="sessions-title">
  <div class="wrap">
    <h2 id="sessions-title">${escapeHtml(page.sessionsHeading)}</h2>
    <ul class="session-list">${page.sessions.map((item) => `
<li>
  <span class="session-date">${escapeHtml(item.date)}</span>
  <div>
    <h3>${escapeHtml(item.title)}</h3>
    <p>${escapeHtml(item.body)}</p>
  </div>
</li>`).join('\n')}</ul>
    <h3>${escapeHtml(page.jobsHeading)}</h3>
    <p class="lede">${escapeHtml(page.jobs)}</p>
  </div>
</section>
<section class="teaching" aria-labelledby="teaching-title">
  <div class="wrap">
    <h2 id="teaching-title">${escapeHtml(page.teachingHeading)}</h2>
    <ul class="proof-list">${page.teaching.map((line) => `<li>${escapeHtml(line)}</li>`).join('\n')}</ul>
  </div>
</section>
<section class="lab" aria-labelledby="lab-title">
  <div class="wrap">
    <h2 id="lab-title">${escapeHtml(page.labHeading)}</h2>
    <p class="lede">${escapeHtml(page.labBody)}</p>
    <p class="more-row"><a class="more-link" href="${escapeHtml(page.labHref)}">${escapeHtml(page.labCta)}</a></p>
  </div>
</section>`;
  }

  const afterCases = key === 'webar'
    ? `
<section class="more-cases" aria-labelledby="more-title">
  <div class="wrap">
    <h2 id="more-title">${escapeHtml(page.moreHeading)}</h2>
    <ul class="proof-list">${page.more.map((line) => `<li>${escapeHtml(line)}</li>`).join('\n')}</ul>
    <p class="note">${escapeHtml(page.fifaNote)}</p>
  </div>
</section>`
    : '';

  const casesBlock = page.cases
    ? `
<section class="cases" aria-labelledby="cases-title">
  <div class="wrap">
    <h2 id="cases-title">${escapeHtml(page.casesHeading)}</h2>
    ${caseCards(data, page.cases)}
  </div>
</section>
${afterCases}`
    : '';

  return pageHead(data, page.heading, page.lead) + `
<section class="axis-stats" aria-label="${escapeHtml(page.heading)}">
  <div class="wrap">
    ${statsHtml(page.stats)}
    <p class="note">${escapeHtml(page.statsNote)}</p>
  </div>
</section>
${key === 'webar' ? extras : ''}
${casesBlock}
${key === 'marketing' || key === 'workshops' ? extras : ''}
<section id="process" aria-labelledby="process-title">
  <div class="wrap">
    <h2 id="process-title">${escapeHtml(page.processHeading)}</h2>
    ${processHtml(page.process)}
    ${axisContact(data, page.contactTopic)}
  </div>
</section>`;
}

function mainHtml(data) {
  const id = data.pageId;
  if (id === 'home') {
    return `
<section class="hero hero-renewal" aria-labelledby="hero-title">
  <div class="hero-media" aria-hidden="true">${data.heroMedia}</div>
  <div class="hero-veil"></div>
  <div class="wrap hero-copy">
    <p class="brand-mark">${escapeHtml(data.header.logo)}</p>
    <p class="kicker">${escapeHtml(data.hero.kicker)}</p>
    <h1 id="hero-title" class="hero-lines">${data.hero.lines.map((line) => `<span>${escapeHtml(line)}</span>`).join('')}</h1>
    <p class="lede">${escapeHtml(data.hero.sub)}</p>
    <div class="hero-actions">
      <a class="cta" href="${escapeHtml(href(data.lang, 'contact'))}">${escapeHtml(data.hero.cta)}</a>
    </div>
  </div>
</section>
<section class="home-stats" aria-label="${escapeHtml(data.axesHeading)}">
  <div class="wrap">${statsHtml(data.homeStats)}</div>
</section>
<section class="axes" aria-labelledby="axes-title">
  <div class="wrap">
    <h2 id="axes-title">${escapeHtml(data.axesHeading)}</h2>
    <ul class="axis-grid">
      ${data.axes.map((item) => `
<li>
  <a href="${escapeHtml(href(data.lang, item.id))}">
    <span class="axis-title">${escapeHtml(item.title)}</span>
    <span class="axis-body">${escapeHtml(item.body)}</span>
  </a>
</li>`).join('\n')}
    </ul>
  </div>
</section>
<section class="home-contact" aria-labelledby="home-contact-title">
  <div class="wrap">
    <h2 id="home-contact-title">${escapeHtml(data.contactCta)}</h2>
    <p class="lede">${escapeHtml(data.homeContactLead)}</p>
    <p class="axis-cta"><a class="cta" href="${escapeHtml(href(data.lang, 'contact'))}">${escapeHtml(data.contactCta)}</a></p>
  </div>
</section>`;
  }
  if (id === 'marketing' || id === 'webar' || id === 'workshops') {
    return axisPage(data, id);
  }
  if (id === 'firm') {
    return pageHead(data, data.firm.heading, data.firm.lead) + `
<section class="firm-story">
  <div class="wrap">
    ${data.firm.story.map((line) => `<p class="lede">${escapeHtml(line)}</p>`).join('\n')}
  </div>
</section>
<section class="proof" aria-labelledby="proof-title">
  <div class="wrap">
    <h2 id="proof-title">${escapeHtml(data.firm.proofHeading)}</h2>
    <ul class="proof-list">${data.firm.proof.map((line) => `<li>${escapeHtml(line)}</li>`).join('\n')}</ul>
  </div>
</section>`;
  }
  return pageHead(data, data.cta.title, '') + `
<section id="contact" class="contact" aria-labelledby="page-title">
  <div class="wrap">
    <p class="topics-label">${escapeHtml(data.cta.topicsLabel)}</p>
    <ul class="topic-list">
      ${data.cta.topics.map((topic) => `
<li><a class="cta cta-line" href="${escapeHtml(contactMailto(data, topic.label))}">${escapeHtml(topic.label)}</a></li>`).join('\n')}
    </ul>
    <p class="reach"><a href="${escapeHtml(data.emailMailto)}">${escapeHtml(data.cta.email)}</a></p>
    <p class="reach">${escapeHtml(data.address)}</p>
    <p class="channel-row">
      <a href="${escapeHtml(data.channels.instagram)}">Instagram</a>
      <a href="${escapeHtml(data.channels.threads)}">Threads</a>
      <a href="${escapeHtml(data.channels.youtube)}">YouTube</a>
    </p>
  </div>
</section>`;
}

function prepare(data) {
  const view = { ...data };
  view.navHtml = data.nav.map((item) => {
    const current = item.href === href(data.lang, data.pageId) ? ' aria-current="page"' : '';
    return `<a href="${escapeHtml(item.href)}"${current}>${escapeHtml(item.label)}</a>`;
  }).join('\n');
  view.menuHtml = view.navHtml;
  view.langHtml = data.langs.map((item) => {
    const current = item.current ? ' aria-current="page"' : '';
    return `<a href="${escapeHtml(item.href)}" hreflang="${escapeHtml(item.hreflang)}"${current}>${escapeHtml(item.code)}</a>`;
  }).join('\n<span aria-hidden="true">|</span>\n');
  view.heroMedia = media(data.hero, true, 'hero-img');
  view.contactHref = href(data.lang, 'contact');
  view.contactLabel = data.nav.find((item) => item.id === 'contact').label;
  view.main = mainHtml(view);
  view.jsonLd = jsonLd(view);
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
  if (/CAD\s*\$|\$\s?[\d,]+|makesOffer|가격표|CAD \$/.test(html)) {
    throw new Error(file + ' still shows a price');
  }
  if (/tel:|010-8513-3668/.test(html)) throw new Error(file + ' still publishes a phone number');
  if (/혁신|최초|압도적/.test(html)) throw new Error(file + ' uses banned hype wording');
}

// The beginner guides are hand-authored, so they do not pass through the page renderer.
function assertBeginnerNotes(lang, labHref) {
  const route = href(lang, 'ai-video');
  if (labHref !== route) throw new Error(`${lang} workshops must link to ${route}`);
  const file = path.join(root, route, 'index.html');
  const html = fs.readFileSync(file, 'utf8');
  assertCopy(html, file);
  if (!html.includes('class="guide-list"') || html.includes('원문')) {
    throw new Error(`${file} must show the guide summaries inline`);
  }
  const page = new URL(route, 'https://epispace.kr');
  for (const [, , target] of html.matchAll(/<a\b[^>]*?\bhref\s*=\s*(["'])(.*?)\1/gi)) {
    const url = new URL(target, page);
    if (url.origin === page.origin) continue;
    if (url.protocol === 'mailto:' && url.pathname === 'contact@epispace.kr') continue;
    throw new Error(`${file} links outside Epispace: ${target}`);
  }
}

function decorate(base, pageId) {
  const meta = pageMeta(base, pageId);
  return {
    ...base,
    pageId,
    meta: { ...base.meta, title: meta.title, description: meta.description },
    canonical: 'https://epispace.kr' + href(base.lang, pageId),
    hreflangEn: 'https://epispace.kr' + href('en', pageId),
    hreflangKo: 'https://epispace.kr' + href('ko', pageId),
    langs: [
      { code: 'EN', href: href('en', pageId), current: base.lang === 'en', hreflang: 'en' },
      { code: 'KO', href: href('ko', pageId), current: base.lang === 'ko', hreflang: 'ko' }
    ]
  };
}

function writeRedirect(file, target) {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Redirecting — Epispace</title>
  <meta name="robots" content="noindex">
  <link rel="canonical" href="https://epispace.kr${target}">
  <meta http-equiv="refresh" content="0; url=${target}">
  <script>location.replace(${JSON.stringify(target)});</script>
</head>
<body>
  <p><a href="${escapeHtml(target)}">Continue to Epispace</a></p>
</body>
</html>
`;
  const dest = path.join(root, file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, html);
  console.log('redirect ' + file + ' → ' + target);
}

function main() {
  const en = readJson('en.json');
  const ko = readJson('ko.json');
  assertSameKeys(en, ko);
  [['en', en], ['ko', ko]].forEach(([lang, data]) => {
    assertBeginnerNotes(lang, data.workshops.labHref);
    PAGE_IDS.forEach((id) => {
      const file = id === 'home'
        ? (lang === 'ko' ? 'ko/index.html' : 'index.html')
        : (lang === 'ko' ? 'ko/' : '') + id + '/index.html';
      const html = render(template, prepare(decorate(data, id)));
      if (/\{\{/.test(html)) throw new Error(file + ' still has template markers');
      assertCopy(html, file);
      const dest = path.join(root, file);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, html);
      console.log('wrote ' + file);
    });
  });

  writeRedirect('work/index.html', '/#axes-title');
  writeRedirect('ko/work/index.html', '/ko/#axes-title');
  writeRedirect('offer/index.html', '/contact/');
  writeRedirect('ko/offer/index.html', '/ko/contact/');
  writeRedirect('proposal-download.html', '/contact/?topic=webar');
  writeRedirect('en/proposal-download.html', '/contact/?topic=webar');
}

main();
