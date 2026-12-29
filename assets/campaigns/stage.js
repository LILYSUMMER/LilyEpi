const stage = document.querySelector('.stage');
const canvas = stage.querySelector('canvas');
const replay = stage.querySelector('[data-replay]');
// Navigation and full posters remain usable without WebGL or import maps.
const hero = import('./hero.js').then(module => module.createHero(canvas)).catch(() => null);
const poster = stage.querySelector('.poster');
const tabs = [...stage.querySelectorAll('[data-select]')];
const ids = tabs.map(tab => tab.dataset.select);
const compare = stage.querySelector('[data-compare]');
const motion = stage.querySelector('[data-motion]');
const cinema = stage.querySelector('.cinema');
const scene = canvas.parentElement;
const tools = stage.querySelector('.stage-tools');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const details = document.body.classList.contains('showcase');
const handoff = new URLSearchParams(location.search).get('campaign');
let contactSource = ['sign', 'product'].includes(handoff) ? handoff : null;
let paused = reduced.matches;
let streetOnly = false;
let active, layers, frame, last, time, transition;
let visible = true;
let aimX = 0, aimY = 0, shiftX = 0, shiftY = 0;
let selection = 0;

function track(action, concept = active, source) {
  window.gtag?.('event', `ooh_${action}`, {
    concept_id: concept, page_type: details ? 'brief' : 'home',
    language: document.documentElement.lang,
    ...(source && { source }),
  });
}

function render() {
  layers?.(time, streetOnly, shiftX, shiftY, cinema.open);
}

function tick(now) {
  frame = null;
  time += Math.min(.16, (now - (last ?? now)) / 1000);
  last = now;
  shiftX += (aimX - shiftX) * .06;
  shiftY += (aimY - shiftY) * .06;
  render();
  schedule();
}

function schedule() {
  if (paused || !visible || document.hidden || !layers || streetOnly) {
    cancelAnimationFrame(frame);
    frame = last = null;
  } else if (frame == null) frame = requestAnimationFrame(tick);
}

function controls() {
  stage.classList.toggle('paused', paused);
  motion.setAttribute('aria-label', paused ? motion.dataset.play : motion.dataset.pause);
  motion.hidden = replay.hidden = streetOnly;
  compare.textContent = streetOnly ? compare.dataset.after : compare.dataset.before;
  compare.setAttribute('aria-pressed', String(streetOnly));
  render();
  schedule();
}

function select(id) {
  const selected = tabs.find(tab => tab.dataset.select === id);
  if (!selected) return;
  if (details || location.hash === '#' + id || handoff === id) {
    document.querySelectorAll('[data-project]').forEach(link => link.href = selected.dataset.inquiry);
  }
  if (id === active) return;
  if (active || ids.includes(location.hash.slice(1))) contactSource = null;
  const changing = Boolean(active);
  active = id;
  time = paused ? 6 : 0;
  streetOnly = false;
  layers = null;
  schedule();
  const request = ++selection;
  stage.classList.remove('ready');
  // Keep the old frame until it has faded, without rendering two scenes.
  transition?.cancel();
  transition = changing && scene.animate && !paused && !reduced.matches
    ? scene.animate([{opacity:1}, {opacity:0}], {duration:145, fill:'forwards'}) : null;
  const out = transition?.finished.catch(() => {});
  document.querySelectorAll('[data-scene]').forEach(el => el.hidden = el.dataset.scene !== id);
  for (const tab of tabs) {
    const current = tab.dataset.select === id;
    tab.setAttribute('aria-current', String(current));
    if (current) {
      const thumb = tab.querySelector('img');
      // Begin with an empty street. Showing the final poster while the assets
      // load would give away the reveal and make the subject blink out.
      poster.alt = thumb.alt;
    }
  }
  document.querySelectorAll('.lang a').forEach(a => a.hash = id);
  track('concept_view');
  Promise.all([hero, out]).then(async ([view]) => {
    if (selection !== request) return;
    poster.src = `/assets/campaigns/${id}${paused ? '' : '-street'}.webp`;
    // Reveal the street as soon as it decodes, even if the model or shader
    // is still loading. Keep the old title through its entire fade-out.
    await poster.decode().catch(() => {});
    if (selection !== request) return;
    cinema.querySelector('span').textContent = selected.getAttribute('aria-label');
    canvas.hidden = true;
    if (transition) {
      transition.cancel();
      transition = scene.animate([{opacity:0}, {opacity:1}], {duration:320, easing:'ease-out'});
    }
    return view?.load(id);
  }).then(draw => {
    if (selection !== request) return;
    if (!draw) {
      poster.src = `/assets/campaigns/${id}.webp`;
      return;
    }
    layers = draw;
    controls();
    canvas.hidden = false;
    stage.classList.add('ready');
  }).catch(() => {
    if (selection === request) poster.src = `/assets/campaigns/${id}.webp`;
  });
}

function go(id) {
  history.replaceState(null, '', '#' + id);
  select(id);
}

function step(direction) {
  go(ids[(ids.indexOf(active) + direction + ids.length) % ids.length]);
}

// Move the live canvas instead of creating a second WebGL context. A modal
// also keeps the experience available in browsers without Fullscreen API.
const expand = stage.querySelector('[data-expand]');
expand.addEventListener('click', () => {
  cinema.append(scene, tools);
  cinema.showModal();
  if (!paused && !streetOnly) time = 0;
  render();
  track('expand');
});
cinema.querySelector('[data-close]').addEventListener('click', () => cinema.close());
cinema.querySelector('[data-prev]').addEventListener('click', () => step(-1));
cinema.querySelector('[data-next]').addEventListener('click', () => step(1));
cinema.addEventListener('close', () => {
  cinema.before(scene, tools);
  expand.focus({preventScroll: true});
  render();
});

function route() {
  const id = location.hash.slice(1);
  if (ids.includes(id)) select(id);
  else if (!active) select(ids.includes(handoff) ? handoff : ids[0]);
}

window.addEventListener('hashchange', route);
window.addEventListener('keydown', event => {
  if ((!visible && !cinema.open) || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === 'ArrowRight') step(1);
  if (event.key === 'ArrowLeft') step(-1);
});
stage.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse') return;
  const rect = stage.getBoundingClientRect();
  aimX = 2 * (e.clientX - rect.left) / rect.width - 1;
  aimY = 2 * (e.clientY - rect.top) / rect.height - 1;
});
stage.addEventListener('pointerleave', () => { aimX = aimY = 0; });
let touch;
stage.addEventListener('touchstart', e => {
  touch = e.touches.length === 1 ? e.touches[0] : null;
}, {passive:true});
stage.addEventListener('touchend', e => {
  if (!touch) return;
  const end = e.changedTouches[0];
  const dx = end.clientX - touch.clientX;
  if (Math.abs(dx) > Math.max(55, Math.abs(end.clientY - touch.clientY) * 2)) step(dx > 0 ? -1 : 1);
  touch = null;
});
replay.addEventListener('click', () => {
  time = 0;
  paused = false;
  controls();
  track('replay');
});
motion.addEventListener('click', () => { paused = !paused; controls(); });
compare.addEventListener('click', () => {
  streetOnly = !streetOnly;
  controls();
  track(streetOnly ? 'street_only' : 'show_ad');
});
reduced.addEventListener('change', () => { paused = reduced.matches; if (paused) time = 6; controls(); });
document.addEventListener('click', e => {
  const link = e.target.closest('a');
  if (!link) return;
  if (link.dataset.event) track(link.dataset.event);
  if (link.protocol === 'mailto:') track('email_click', contactSource || active, link.dataset.source);
  if (!link.dataset.select && !(details && link.dataset.gallery)) return;
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  go(link.dataset.select || link.dataset.gallery);
  if (link.dataset.gallery) {
    tabs[ids.indexOf(active)].focus({preventScroll:true});
    window.scrollTo({top:0});
  }
});
document.addEventListener('visibilitychange', schedule);
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  schedule();
}).observe(stage);
new ResizeObserver(([entry]) => {
  const {width, height} = entry.contentRect;
  const density = Math.min(devicePixelRatio, 2, Math.sqrt(2_100_000 / Math.max(1, width * height)));
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  render();
}).observe(canvas.parentElement);
route();
