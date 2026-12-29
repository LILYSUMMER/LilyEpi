const grid = document.querySelector('.selection-grid');
const pieces = [...grid.querySelectorAll('[data-piece]')];
const previews = [...grid.querySelectorAll('video')];
const filters = [...document.querySelectorAll('[data-filter]')];
const motion = document.querySelector('[data-motion]');
const dialog = document.querySelector('.screening');
const surface = dialog.querySelector('.viewer-media');
const image = surface.querySelector('img');
const video = surface.querySelector('video');
const iframe = surface.querySelector('iframe');
const extras = dialog.querySelector('.film-extras');
const stills = [...extras.querySelectorAll('[data-art]')];
const watch = extras.querySelector('[data-watch]');
const fallback = dialog.querySelector('[data-fallback]');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let paused = reduced.matches || Boolean(navigator.connection?.saveData);
let collection = [];
let current = 0;

function updatePreviews() {
  motion.classList.toggle('paused', paused);
  motion.title = paused ? motion.dataset.play : motion.dataset.pause;
  motion.setAttribute('aria-label', motion.title);
  motion.hidden = previews.every(el => el.closest('.piece').hidden);
  for (const el of previews) {
    const link = el.closest('.piece');
    if (paused || link.hidden || document.hidden || dialog.open || !el.classList.contains('in-view')) {
      el.pause();
    } else {
      if (!el.hasAttribute('src')) el.src = link.href;
      el.play().catch(() => {}); // The still remains usable when autoplay is blocked.
    }
  }
}
const observer = new IntersectionObserver(entries => {
  for (const entry of entries) entry.target.classList.toggle('in-view', entry.isIntersecting);
  updatePreviews();
});
for (const preview of previews) {
  preview.addEventListener('playing', () => preview.classList.add('playing'));
  preview.addEventListener('error', () => preview.classList.remove('playing'));
  observer.observe(preview);
}
document.querySelector('.view-controls').hidden = false;
motion.addEventListener('click', () => { paused = !paused; updatePreviews(); });
reduced.addEventListener('change', () => { paused = reduced.matches; updatePreviews(); });
document.addEventListener('visibilitychange', updatePreviews);
for (const button of filters) {
  button.addEventListener('click', () => {
    const filter = button.dataset.filter;
    for (const option of filters) option.setAttribute('aria-pressed', String(button === option));
    for (const link of pieces) link.hidden = filter !== 'all' && filter !== link.dataset.group;
    document.querySelector('.selection sup').textContent = String(pieces.filter(link => !link.hidden).length).padStart(2,'0');
    grid.classList.toggle('filtered', filter !== 'all');
    updatePreviews();
  });
}

function clearPlayers() {
  iframe.hidden = video.hidden = fallback.hidden = true;
  iframe.removeAttribute('src');
  if (video.hasAttribute('src')) {
    video.pause();
    video.removeAttribute('src');
    video.load();
  }
}

function showStill(still, clip) {
  clearPlayers();
  if (clip) {
    image.hidden = true;
    video.hidden = false;
    video.muted = true;
    video.loop = true;
    video.poster = still.src;
    video.setAttribute('aria-label', still.alt);
    fallback.href = video.src = clip;
    video.play().catch(error => {
      if (error.name !== 'AbortError' && !video.hidden) fallback.hidden = false;
    });
  } else {
    image.hidden = false;
    image.alt = still.alt;
    image.src = still.src;
  }
  for (const link of stills) link.setAttribute('aria-current', String(link.querySelector('img').src === still.src));
}

function showWork(index) {
  current = (index + collection.length) % collection.length;
  const link = collection[current];
  const still = link.querySelector('img');
  const caption = dialog.querySelector('figcaption');
  extras.hidden = link.dataset.piece !== 'short';
  showStill(still);
  caption.querySelector('strong').textContent = link.querySelector('h2')?.textContent || link.closest('article').querySelector('h3').textContent;
  caption.querySelector('span').textContent = link.dataset.caption || still.alt;
  if (link.querySelector('video')) {
    const sound = link.dataset.sound === '1';
    image.hidden = true;
    video.hidden = false;
    video.muted = !sound;
    video.loop = !sound;
    video.poster = still.src;
    video.setAttribute('aria-label', still.alt);
    fallback.href = video.src = link.dataset.play || link.href;
    video.play().catch(error => {
      if (error.name === 'AbortError' || video.hidden) return;
      if (error.name === 'NotAllowedError' && !video.muted) {
        video.muted = true;
        video.play().catch(() => { if (!video.hidden) fallback.hidden = false; });
        return;
      }
      fallback.hidden = false;
    });
  }
}

function follow(link, action) {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    action();
  });
}

if (dialog.showModal) {
  for (const group of [pieces, [...document.querySelectorAll('[data-art="city"]')]]) {
    for (const link of group) {
      link.setAttribute('aria-haspopup', 'dialog');
      follow(link, () => {
        collection = group.filter(item => !item.hidden);
        dialog.showModal();
        updatePreviews();
        showWork(collection.indexOf(link));
      });
    }
  }
  for (const link of stills) link.addEventListener('click', () => showStill(link.querySelector('img'), link.dataset.video));
  if (location.protocol === 'file:') {
    watch.target = '_blank';
    watch.rel = 'noopener';
  } else follow(watch, () => {
    image.hidden = true;
    iframe.hidden = false;
    iframe.src = `https://www.youtube-nocookie.com/embed${new URL(watch.href).pathname}?autoplay=1&playsinline=1`;
  });
}
dialog.addEventListener('close', () => {
  clearPlayers();
  updatePreviews();
});
dialog.addEventListener('click', event => {
  if (event.target === dialog) dialog.close();
});
dialog.querySelectorAll('[data-step]').forEach(button => {
  button.addEventListener('click', () => showWork(current + Number(button.dataset.step)));
});
dialog.addEventListener('keydown', event => {
  if (event.altKey || event.metaKey || event.ctrlKey || event.target === video) return;
  if (event.key === 'ArrowRight') showWork(current + 1);
  if (event.key === 'ArrowLeft') showWork(current - 1);
});
let start;
surface.addEventListener('touchstart', event => {
  start = event.touches.length === 1 && event.target !== video ? event.touches[0] : null;
}, {passive:true});
surface.addEventListener('touchend', event => {
  if (!start) return;
  const end = event.changedTouches[0];
  const dx = end.clientX - start.clientX;
  if (Math.abs(dx) > Math.max(50, 2 * Math.abs(end.clientY - start.clientY))) {
    if (event.cancelable) event.preventDefault();
    showWork(current + (dx > 0 ? -1 : 1));
  }
  start = null;
});

// Bookmarks from the previous home page should still open the selected 3D campaign.
const concepts = [...document.querySelectorAll('[data-concept]')];
function route() {
  const hash = location.hash.slice(1);
  const id = hash || new URLSearchParams(location.search).get('campaign');
  const item = concepts.find(el => el.dataset.concept === id);
  if (item) {
    location.replace(item.querySelector('.concept-link').href);
    return;
  }
  const target = document.getElementById(hash);
  const details = target?.closest('details');
  if (details) {
    details.open = true;
    target.scrollIntoView();
  }
  document.querySelectorAll('.lang a').forEach(link => link.hash = target ? hash : '');
}
window.addEventListener('hashchange', route);
route();

document.addEventListener('click', event => {
  const link = event.target.closest('a');
  if (!link) return;
  const concept = link.closest('[data-concept]');
  const action = link.protocol === 'mailto:' ? 'email_click' :
    link.matches('.concept-link') ? 'explore' : link.matches('.ar-link') ? 'ar' : null;
  if (action) window.gtag?.('event', `ooh_${action}`, {
    page_type: 'home', language: document.documentElement.lang,
    concept_id: concept?.dataset.concept, source: link.dataset.source,
  });
});
