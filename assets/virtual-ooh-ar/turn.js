// Rotate the actual model around its placement. Pointer capture keeps a drag
// from opening the concept card or moving the anchor when a finger is lifted.
export function turnControls(element, ad, enabled, signal, invalidate) {
  const fingers = new Map();
  let yaw = 0, zoom = 1, dragged = false;
  const spread = () => {
    const [a,b] = fingers.values();
    return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
  };
  element.addEventListener('pointerdown', event => {
    if (!fingers.size) dragged = false;
    if (!enabled() || event.button !== 0 || fingers.size >= 2) return;
    fingers.set(event.pointerId, {x:event.clientX, y:event.clientY});
    element.setPointerCapture(event.pointerId);
  }, {signal});
  element.addEventListener('pointermove', event => {
    const point = fingers.get(event.pointerId);
    if (!point || !enabled()) return;
    const dx = event.clientX - point.x;
    if (fingers.size === 2) {
      const old = spread();
      point.x = event.clientX;
      point.y = event.clientY;
      zoom = Math.max(.52, Math.min(1.55, zoom * spread() / old));
    } else {
      if (!dragged && Math.hypot(dx, event.clientY - point.y) < 6) return;
      yaw += dx * 5.2 / element.clientWidth;
      point.x = event.clientX;
      point.y = event.clientY;
    }
    dragged = true;
    ad.view(yaw, zoom);
    invalidate?.();
  }, {signal});
  element.addEventListener('lostpointercapture', event => fingers.delete(event.pointerId), {signal});
  element.addEventListener('click', event => {
    if (dragged && event.detail) event.stopImmediatePropagation();
    dragged = false;
  }, {capture:true, signal});
  element.addEventListener('keydown', event => {
    if (!enabled() || !['ArrowRight', 'ArrowLeft'].includes(event.key)) return;
    event.preventDefault();
    yaw += event.key === 'ArrowLeft' ? -.35 : .35;
    ad.view(yaw, zoom);
    invalidate?.();
  }, {signal});
  return () => {
    fingers.clear();
    yaw = 0;
    zoom = 1;
    ad.view(yaw, zoom);
    invalidate?.();
  };
}
