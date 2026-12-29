import * as THREE from 'three';
import { buildCampaign, lightStudio } from '../virtual-ooh-ar/campaign-scene.js';

// Use the same subject, effect layers and clock as WebAR. Only the framing and
// background are art-directed here: no request for camera or sensor access.
export function createHero(canvas) {
  const options = {alpha: true, antialias: true};
  const context = canvas.getContext('webgl2', options) || canvas.getContext('webgl', options);
  if (!context) return null;
  const renderer = new THREE.WebGLRenderer({canvas, context, ...options});
  const scene = new THREE.Scene();
  const studio = lightStudio(scene);
  const camera = new THREE.PerspectiveCamera(40, 1, .1, 150);
  camera.position.z = 26;
  let active;
  const focus = {tide: .5, zest: .58, bloom: .61, runway: .594, woongdee: .43};

  async function load(id) {
    active?.dispose();
    const street = new Image();
    street.src = `/assets/campaigns/${id}-street.webp`;
    let campaign;
    const art = new Promise((onLoad, onError) => {
      campaign = buildCampaign(id, {camera, studio, height: 0, onError, onLoad});
      active = campaign;
    });
    await Promise.all([art, street.decode()]);
    if (active !== campaign) return null;
    scene.add(campaign.root);
    campaign.show(0);
    canvas.style.backgroundImage = `url("${street.src}")`;
    const whale = id === 'tide';
    return function draw(time, compare, x, y, expanded) {
      const {width: w, height: h} = canvas;
      if (!w || !h) return;
      renderer.setViewport(0, 0, w, h);
      const narrow = w < h * 1.1;
      const catwalk = id === 'runway';
      const cx = narrow && whale ? .455 : narrow || expanded ? .5 : whale ? .53 : .665;
      const cy = expanded ? (catwalk ? .406 : .49) : narrow ? (whale ? .393 : catwalk ? .345 : .368)
        : (whale ? .413 : catwalk ? .397 : .425);
      // Ease out of the detail shot to the full composition. Keep the
      // camera in WebAR entirely in the visitor's hands.
      const reveal = 1 - THREE.MathUtils.smoothstep(time, .25, 3.65);
      const dolly = whale ? 1 : 1 + reveal * (id === 'bloom' ? .26 : .135);
      // Shift the lens rather than skew the model towards an off-axis camera.
      camera.setViewOffset(w, h, w * (.5 - cx - x * .013), h * (.5 - cy - y * .01), w, h);
      const scale = expanded ? (catwalk ? .91 : 1) : narrow ? (whale ? Math.min(1.055, .52 / camera.aspect + .19)
        : Math.min(.91, .45 / camera.aspect + .16))
        : whale ? .79 : catwalk ? .815 : id === 'woongdee' ? .74 : .80;
      campaign.view(x * (whale || id === 'zest' || id === 'runway' ? .23 : .48), scale * dolly);
      campaign.root.rotation.z = narrow && whale ? (expanded ? -.67 : -.51) : 0;
      campaign.update(time, camera.position);
      campaign.root.visible = !compare;
      const streetZoom = !expanded && narrow && !whale ? (id === 'zest' ? 1.12 : 1.33) : 1;
      const visible = Math.min(1, camera.aspect * 9 / (16 * streetZoom));
      const focalX = narrow ? (focus[id] - visible / 2) / (1 - visible) : .5;
      canvas.style.backgroundSize = streetZoom > 1 ? `auto ${streetZoom * 100}%` : 'cover';
      canvas.style.backgroundPosition = whale ? 'center' : `${focalX * 100 - x * 1.5}% ${narrow ? 100 : 58 - y * 3}%`;
      renderer.render(scene, camera);
    };
  }
  return {load};
}
