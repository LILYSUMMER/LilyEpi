const stage = document.querySelector('.stage');
const canvas = stage.querySelector('canvas');
const ctx = canvas.getContext('2d');
const poster = stage.querySelector('.poster');
const tabs = [...stage.querySelectorAll('[data-select]')];
const ids = tabs.map(tab => tab.dataset.select);
const compare = stage.querySelector('[data-compare]');
const motion = stage.querySelector('[data-motion]');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const details = document.body.classList.contains('showcase');
let paused = reduced.matches;
let streetOnly = false;
let active, layers, frame, last, time;
let visible = true;
let aimX = 0, aimY = 0, shiftX = 0, shiftY = 0;
const cache = new Map();

function track(action) {
  window.gtag?.('event', `ooh_${action}`, {
    concept_id: active, page_type: details ? 'brief' : 'home',
    language: document.documentElement.lang,
  });
}

function plate(id, part) {
  const img = new Image();
  img.src = `/assets/campaigns/${id}-${part}.webp`;
  return img.decode().then(() => img);
}

const particles = Array.from({length: 115}, () => ({
  x: Math.random(), y: Math.random(), speed: .4 + Math.random(), phase: Math.random() * Math.PI * 2,
}));

function scatter(t, w, h) {
  const bloom = active === 'bloom';
  const tide = active === 'tide';
  ctx.save();
  ctx.globalCompositeOperation = tide ? 'lighter' : 'source-over';
  for (const p of bloom ? particles.slice(0, 34) : particles) {
    const phase = t * p.speed + p.phase;
    const progress = (p.y + t * p.speed * (bloom ? .1 : .23)) % 1;
    const x = w * (p.x + .06 * Math.sin(phase));
    const y = h * (active === 'zest' ? 1 - progress : progress);
    const size = w * (bloom ? .015 : .002) * p.speed;
    ctx.globalAlpha = Math.sin(progress * Math.PI) * (.58 + .36 * Math.cos(phase * 4));
    ctx.fillStyle = bloom ? (p.x > .5 ? '#ffbac4' : '#ee807c') : tide ? '#8addff' : '#ffedb7';
    ctx.beginPath();
    ctx.ellipse(x, y, size, size * (bloom ? .5 + .32 * Math.cos(phase) : 1.35), phase, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.restore();
}

function render() {
  if (!layers) return;
  const [street, subject] = layers;
  const {width:w, height:h} = canvas;
  const narrow = w < h * 1.1;
  const t = time;
  const bgWidth = Math.max(w, h * 16 / 9) * 1.04;
  const bgHeight = bgWidth * 9 / 16;
  ctx.drawImage(street, (w-bgWidth)/2 - shiftX*w*.014, (h-bgHeight)/2 - shiftY*h*.014, bgWidth, bgHeight);
  if (streetOnly) return;

  const whale = active === 'tide';
  const soda = active === 'zest';
  const scale = narrow ? Math.min(w * (whale ? .99 : soda ? 1.4 : 1.8), h * (whale ? 1.11 : .88))
    : Math.min(w * (whale ? .89 : .83), h * (whale ? 1.6 : 1.39));
  const height = scale * 9 / 16;
  const cx = w * (narrow ? .5 : whale ? .57 : .64) + shiftX*w*.022;
  const cy = h * (narrow ? .36 : .425) + shiftY*h*.018;
  const bob = Math.sin(t * (whale ? .94 : 1.6)) * height * .032;
  ctx.save();
  ctx.translate(cx, cy + bob);
  if (whale) {
    // A travelling wave along the silhouette gives the flukes more lift than the head.
    ctx.translate(-scale * (.555 + .034 * Math.sin(t * .7)), -height * .46);
    const n = 128;
    for (let i = 0; i < n; i++) {
      const u = i/n;
      const lift = height * (.012 + u ** 4 * .079) * Math.sin(t * 1.85 - 5.4 * u);
      const left = Math.round(u * scale);
      const right = Math.round((i+1) * scale / n);
      ctx.drawImage(subject, u * subject.width, 0, subject.width / n, subject.height,
        left, lift, right - left + .55, height);
    }
  } else {
    ctx.rotate((soda ? .094 : .022) * Math.sin(t * 1.12));
    const pulse = 1 + Math.sin(t * 1.35) * .035;
    ctx.scale(pulse, pulse);
    ctx.drawImage(subject, -scale * .51, -height * (soda ? .386 : .49), scale, height);
  }
  ctx.restore();
  scatter(t, w, h);
}

function tick(now) {
  frame = null;
  time += Math.min(.05, (now - (last ?? now)) / 1000);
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
  motion.hidden = streetOnly;
  compare.textContent = streetOnly ? compare.dataset.after : compare.dataset.before;
  compare.setAttribute('aria-pressed', String(streetOnly));
  render();
  schedule();
}

function select(id) {
  if (!ids.includes(id) || id === active) return;
  active = id;
  time = 0;
  streetOnly = false;
  layers = null;
  stage.classList.remove('ready');
  canvas.hidden = true;
  document.querySelectorAll('[data-scene]').forEach(el => el.hidden = el.dataset.scene !== id);
  for (const tab of tabs) {
    const current = tab.dataset.select === id;
    tab.setAttribute('aria-current', String(current));
    if (current) {
      const thumb = tab.querySelector('img');
      poster.src = thumb.src;
      poster.alt = thumb.alt;
    }
  }
  document.querySelectorAll('.lang a').forEach(a => a.hash = id);
  track('concept_view');
  if (!ctx) return;
  if (!cache.has(id)) cache.set(id, Promise.all([plate(id, 'street'), plate(id, 'subject')]));
  cache.get(id).then(images => {
    if (active !== id) return;
    layers = images;
    controls();
    canvas.hidden = false;
    stage.classList.add('ready');
  }).catch(() => cache.delete(id)); // Keep the complete poster if a layer fails.
}

function go(id) {
  history.replaceState(null, '', '#' + id);
  select(id);
}

function step(direction) {
  go(ids[(ids.indexOf(active) + direction + ids.length) % ids.length]);
}

function route() {
  const id = location.hash.slice(1);
  if (!active || ids.includes(id)) select(ids.includes(id) ? id : ids[0]);
}

window.addEventListener('hashchange', route);
window.addEventListener('keydown', event => {
  if (!visible || event.altKey || event.ctrlKey || event.metaKey) return;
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
motion.addEventListener('click', () => { paused = !paused; controls(); });
compare.addEventListener('click', () => {
  streetOnly = !streetOnly;
  controls();
  track(streetOnly ? 'street_only' : 'show_ad');
});
reduced.addEventListener('change', () => { paused = reduced.matches; controls(); });
document.addEventListener('click', e => {
  const link = e.target.closest('a');
  if (!link) return;
  if (link.dataset.event) track(link.dataset.event);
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
  const density = Math.min(devicePixelRatio, 1920 / Math.max(1, width, height));
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  render();
}).observe(canvas.parentElement);
route();
