const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const saveData = Boolean(navigator.connection?.saveData);
const hero = document.querySelector('[data-hero]');
const loops = [...document.querySelectorAll('[data-loop]')];

function playHero() {
  if (!hero) return;
  if (reduced.matches || saveData) {
    hero.pause();
    hero.removeAttribute('autoplay');
    return;
  }
  hero.muted = true;
  hero.play().catch(() => {});
}

function updateLoops() {
  for (const video of loops) {
    if (reduced.matches || saveData || document.hidden || !video.classList.contains('in-view')) {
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
}
playHero();
reduced.addEventListener('change', () => { playHero(); updateLoops(); });
document.addEventListener('visibilitychange', updateLoops);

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
    full.src = card.dataset.play;
    full.play().catch(() => {});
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
