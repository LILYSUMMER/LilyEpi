const feature = document.querySelector('.feature');
const frames = [...feature.querySelectorAll('.frames img')];
const stills = [...feature.querySelectorAll('[data-art]')];
const count = feature.querySelector('[data-count]');
const expand = feature.querySelector('[data-expand-still]');
const dialog = document.querySelector('.screening');
const player = dialog.querySelector('.player');
const iframe = player.querySelector('iframe');
const figure = dialog.querySelector('figure');
const watch = feature.querySelector('[data-watch]');
let active = 0;
let collection = [];
let current = 0;

function select(index) {
  active = (index + frames.length) % frames.length;
  frames.forEach((img, i) => {
    if (active === i) img.removeAttribute('aria-hidden');
    else img.setAttribute('aria-hidden', 'true');
    stills[i].setAttribute('aria-current', String(active === i));
  });
  count.textContent = [active + 1, frames.length].map(n => String(n).padStart(2, '0')).join(' / ');
}

function showImage(index) {
  current = (index + collection.length) % collection.length;
  const link = collection[current];
  const img = figure.querySelector('img');
  img.src = link.href;
  img.alt = link.querySelector('img').alt;
  figure.querySelector('figcaption').textContent = img.alt;
  figure.querySelectorAll('[data-step]').forEach(button => button.hidden = collection.length === 1);
  if (collection === stills) select(current);
}

function openGallery(links, index) {
  collection = links;
  figure.hidden = false;
  showImage(index);
  dialog.showModal();
}

function follow(link, callback) {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    callback();
  });
}

stills.forEach((link, i) => follow(link, () => select(i)));
if (dialog.showModal) {
  expand.hidden = false;
  expand.addEventListener('click', () => openGallery(stills, active));
  for (const name of ['poster', 'city']) {
    const links = [...document.querySelectorAll(`[data-art="${name}"]`)];
    links.forEach((link, i) => follow(link, () => openGallery(links, i)));
  }
  follow(watch, () => {
    player.hidden = false;
    dialog.showModal();
    // Don't load YouTube or start audio until the viewer requests the film.
    const id = new URL(watch.href).pathname;
    iframe.src = `https://www.youtube-nocookie.com/embed${id}?autoplay=1&playsinline=1`;
  });
}
dialog.addEventListener('close', () => {
  iframe.removeAttribute('src');
  player.hidden = figure.hidden = true;
});
dialog.addEventListener('click', event => {
  if (event.target === dialog) dialog.close();
});
dialog.querySelectorAll('[data-step]').forEach(button => {
  button.addEventListener('click', () => showImage(current + Number(button.dataset.step)));
});

function step(direction) {
  if (dialog.open) {
    if (!figure.hidden) showImage(current + direction);
  } else if (feature.getBoundingClientRect().bottom > innerHeight / 2) {
    select(active + direction);
  }
}
document.addEventListener('keydown', event => {
  if (event.altKey || event.metaKey || event.ctrlKey) return;
  if (event.key === 'ArrowRight') step(1);
  if (event.key === 'ArrowLeft') step(-1);
});
for (const surface of [feature, figure]) {
  let start;
  surface.addEventListener('touchstart', event => {
    start = event.touches.length === 1 ? event.touches[0] : null;
  }, {passive:true});
  surface.addEventListener('touchend', event => {
    if (!start) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    if (Math.abs(dx) > Math.max(50, 2 * Math.abs(end.clientY - start.clientY))) {
      // A swipe that starts on a thumbnail must not also activate that link.
      if (event.cancelable) event.preventDefault();
      step(dx > 0 ? -1 : 1);
    }
    start = null;
  });
}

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
