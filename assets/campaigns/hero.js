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
  lightStudio(scene);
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
      campaign = buildCampaign(id, {camera, height: 0, onError, onLoad});
      active = campaign;
    });
    await Promise.all([art, street.decode()]);
    if (active !== campaign) return null;
    scene.add(campaign.root);
    campaign.show(0);
    canvas.style.backgroundImage = `url("${street.src}")`;
    const whale = id === 'tide';
    return function draw(time, compare, x, y) {
      const {width: w, height: h} = canvas;
      if (!w || !h) return;
      renderer.setViewport(0, 0, w, h);
      const narrow = w < h * 1.1;
      const cx = narrow ? (whale ? .478 : .5) : whale ? .52 : id === 'bloom' ? .615 : .639;
      const cy = narrow ? .368 : whale ? .418 : .464;
      // Shift the lens rather than skew the model towards an off-axis camera.
      camera.setViewOffset(w, h, w * (.5 - cx - x * .013), h * (.5 - cy - y * .01), w, h);
      const scale = narrow ? (whale ? .985 : Math.min(.91, .45 / camera.aspect + .16))
        : (id === 'bloom' || id === 'runway' || whale) ? .805 : .86;
      campaign.view(x * (whale || id === 'zest' || id === 'runway' ? .23 : .48), scale);
      campaign.root.rotation.z = narrow && whale ? -.31 : 0;
      campaign.update(time, camera.position);
      campaign.root.visible = !compare;
      const streetZoom = narrow && !whale ? (id === 'zest' ? 1.83 : 1.33) : 1;
      const visible = Math.min(1, camera.aspect * 9 / (16 * streetZoom));
      const focalX = narrow ? (focus[id] - visible / 2) / (1 - visible) : .5;
      canvas.style.backgroundSize = streetZoom > 1 ? `auto ${streetZoom * 100}%` : 'cover';
      canvas.style.backgroundPosition = `${focalX * 100 - x * 1.5}% ${narrow ? 100 : 58 - y * 3}%`;
      renderer.render(scene, camera);
    };
  }
  return {load};
}
