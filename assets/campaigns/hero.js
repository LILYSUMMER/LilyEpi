import * as THREE from 'three';
import { buildCampaign } from '../virtual-ooh-ar/campaign-scene.js';

// Use the same subject, effect layers and clock as WebAR. Only the framing and
// background are art-directed here: no request for camera or sensor access.
export function createHero(canvas) {
  const options = {alpha: true, antialias: true};
  const context = canvas.getContext('webgl2', options) || canvas.getContext('webgl', options);
  if (!context) return null;
  const renderer = new THREE.WebGLRenderer({canvas, context, ...options});
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 6000);
  camera.position.z = 3000;

  async function load(id) {
    const street = new Image();
    street.src = `/assets/campaigns/${id}-street.webp`;
    let campaign;
    const art = new Promise((onLoad, onError) => {
      campaign = buildCampaign(id, {camera, height: 0, onError, onLoad});
      campaign.show(0);
    });
    await Promise.all([art, street.decode()]);
    const whale = id === 'tide';
    return function draw(time, compare, x, y) {
      const {width: w, height: h} = canvas;
      if (!w || !h) return;
      renderer.setViewport(0, 0, w, h);
      if (scene.children[0] !== campaign.root) {
        scene.clear();
        scene.add(campaign.root);
      }
      const narrow = w < h * 1.1;
      camera.left = -w / 2;
      camera.right = w / 2;
      camera.top = h / 2;
      camera.bottom = -h / 2;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const cx = narrow ? .5 : whale ? .566 : .644;
      const cy = narrow ? .368 : id === 'woongdee' ? .406 : .443;
      campaign.root.position.set(w * (cx - .5 + x * .02), h * (.5 - cy - y * .018), 0);
      const scale = narrow ? (whale ? 1.02 : .71) : (whale ? .91 : .89);
      campaign.root.scale.setScalar(scale);
      campaign.update(time, camera.position);
      campaign.root.visible = !compare;
      canvas.style.backgroundImage = `url("${street.src}")`;
      canvas.style.backgroundPosition = `${50 - x * 3}% ${50 - y * 3}%`;
      renderer.render(scene, camera);
    };
  }
  return {load};
}
