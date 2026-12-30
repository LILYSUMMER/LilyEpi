const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const hoverPlay = matchMedia('(hover: hover) and (pointer: fine)');
const saveData = Boolean(navigator.connection?.saveData);
const heroSection = document.querySelector('.hero');
const hero = document.querySelector('[data-hero]');
const loops = [...document.querySelectorAll('[data-loop]')];

function attachSource(video) {
  const source = video.querySelector('source');
  if (source?.dataset.src && !source.getAttribute('src')) {
    source.src = source.dataset.src;
    video.load();
    return;
  }
  if (video.dataset.src && !video.getAttribute('src')) video.src = video.dataset.src;
}

function playHero() {
  if (!hero || !heroSection) return;
  if (reduced.matches) {
    heroSection.classList.add('is-still');
    hero.pause();
    return;
  }
  heroSection.classList.remove('is-still');
  if (saveData || document.hidden) {
    hero.pause();
    return;
  }
  attachSource(hero);
  hero.muted = true;
  hero.play().catch(() => {});
}

function hoverLoop(video) {
  return video.hasAttribute('data-hover-loop') && hoverPlay.matches;
}

function updateLoops() {
  for (const video of loops) {
    const waitingForHover = hoverLoop(video) && !video.classList.contains('is-hovered');
    if (reduced.matches || saveData || document.hidden || !video.classList.contains('in-view') || waitingForHover) {
      video.pause();
      continue;
    }
    if (!video.getAttribute('src')) video.src = video.dataset.loop;
    video.play().catch(() => {});
  }
}

const observer = new IntersectionObserver((entries) => {
  for (const entry of entries) entry.target.classList.toggle('in-view', entry.isIntersecting);
  updateLoops();
});
for (const video of loops) {
  video.addEventListener('playing', () => video.classList.add('playing'));
  video.addEventListener('error', () => video.classList.remove('playing'));
  observer.observe(video);
  const host = video.closest('.scene-loop, .street-turn, .work-visual') || video;
  host.addEventListener('mouseenter', () => {
    if (!hoverLoop(video)) return;
    video.classList.add('is-hovered');
    updateLoops();
  });
  host.addEventListener('mouseleave', () => {
    video.classList.remove('is-hovered');
    updateLoops();
  });
}

const sections = [...document.querySelectorAll('main > section:not(.hero)')];
const home = document.querySelector('.home');

function showSection(section, instant = false) {
  if (instant) section.classList.add('is-instant');
  section.classList.add('is-in');
}

function sectionInView(section) {
  const rect = section.getBoundingClientRect();
  return rect.bottom > 0 && rect.top < window.innerHeight;
}

function revealVisibleSections() {
  for (const section of sections) {
    if (sectionInView(section)) showSection(section, true);
  }
}

if (reduced.matches) {
  sections.forEach((section) => showSection(section, true));
} else {
  revealVisibleSections();
  home?.classList.add('reveal-ready');
  const reveal = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) showSection(entry.target);
    }
  }, { threshold: 0 });
  sections.forEach((section) => reveal.observe(section));
  window.addEventListener('scroll', revealVisibleSections, { passive: true });
  window.addEventListener('resize', revealVisibleSections);
  window.addEventListener('pageshow', revealVisibleSections);
  requestAnimationFrame(revealVisibleSections);
  setTimeout(() => sections.forEach((section) => showSection(section, true)), 1000);
}
reduced.addEventListener('change', () => {
  if (reduced.matches) sections.forEach((section) => showSection(section, true));
});

if (hero) {
  const heroObserver = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) playHero();
    else hero.pause();
  });
  heroObserver.observe(heroSection);
}
playHero();
reduced.addEventListener('change', playHero);
document.addEventListener('visibilitychange', () => { playHero(); updateLoops(); });

function stopFullVideos(except) {
  for (const card of document.querySelectorAll('[data-commercial]')) {
    if (card === except) continue;
    const full = card.querySelector('.spot-full');
    card.classList.remove('is-playing');
    full.pause();
    full.hidden = true;
    full.removeAttribute('src');
    full.load();
  }
}

for (const card of document.querySelectorAll('[data-commercial]')) {
  const open = card.querySelector('.spot-stage');
  const full = card.querySelector('.spot-full');
  const loop = card.querySelector('.spot-loop');
  open.addEventListener('click', () => {
    stopFullVideos(card);
    loop.pause();
    card.classList.add('is-playing');
    full.hidden = false;
    full.muted = true;
    full.src = card.dataset.play;
    full.play().catch(() => {});
  });
}

for (const card of document.querySelectorAll('[data-ooh]')) {
  const open = card.querySelector('.ooh-stage');
  const video = card.querySelector('video');
  open.addEventListener('click', () => {
    attachSource(video);
    card.classList.add('is-playing');
    video.muted = true;
    video.controls = true;
    video.play().catch(() => {});
  });
}

const film = document.querySelector('[data-film]');
if (film) {
  film.querySelector('.film-stage-open').addEventListener('click', () => {
    const player = film.querySelector('.film-player');
    film.classList.add('is-playing');
    player.hidden = false;
    if (location.protocol === 'file:') {
      window.open(film.dataset.youtube, '_blank', 'noopener');
      return;
    }
    player.innerHTML = `<iframe title="WOONGDEE" src="https://www.youtube-nocookie.com/embed/${film.dataset.youtubeId}?autoplay=1&playsinline=1" allow="autoplay; fullscreen; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`;
  });
}

document.querySelectorAll('.lang a').forEach((link) => {
  link.addEventListener('click', () => {
    const hash = location.hash;
    if (hash) link.hash = hash;
  });
});

document.addEventListener('click', (event) => {
  const link = event.target.closest('a');
  if (!link || link.protocol !== 'mailto:') return;
  window.gtag?.('event', 'ooh_email_click', {
    page_type: 'home',
    language: document.documentElement.lang,
    source: link.dataset.source,
  });
});

const copyButton = document.querySelector('[data-copy]');
copyButton?.addEventListener('click', async () => {
  const label = copyButton.textContent;
  try {
    await navigator.clipboard.writeText(copyButton.dataset.copy);
    copyButton.textContent = copyButton.dataset.copied;
    setTimeout(() => { copyButton.textContent = label; }, 2000);
  } catch {
    copyButton.textContent = copyButton.dataset.copy;
  }
});

const stickyAsk = document.querySelector('[data-sticky-ask]');
const contactSection = document.querySelector('#contact');
if (stickyAsk && heroSection && contactSection) {
  const seen = new Map();
  const stickyObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) seen.set(entry.target, entry.isIntersecting);
    stickyAsk.hidden = Boolean(seen.get(heroSection)) || Boolean(seen.get(contactSection));
  });
  stickyObserver.observe(heroSection);
  stickyObserver.observe(contactSection);
}
