import * as THREE from 'three';
import { buildCampaign, lightStudio } from './campaign-scene.js';

export async function startSurface({ signal, kind, lang, onExit, onPlaced, onError }) {
  if (signal.aborted) return;
  const ko = lang === 'ko';
  const scan = ko ? '바닥을 향해 천천히 움직여 주세요' : 'Move slowly while aiming at the floor';
  const place = ko ? '탭하여 원 위에 놓기' : 'Tap to place on the ring';
  const move = ko ? '다른 곳을 조준하고 탭하여 이동' : 'Aim elsewhere and tap to move';
  const overlay = document.createElement('div');
  const hint = document.createElement('div');
  const close = document.createElement('button');
  overlay.style.cssText = 'display:none;pointer-events:none;color:white;font:600 15px/1.4 system-ui';
  const pill = 'position:absolute;padding:12px 18px;background:#10171cbd;border-radius:28px;';
  hint.style.cssText = pill + 'bottom:max(7%,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);width:max-content;max-width:90%;text-align:center';
  close.style.cssText = pill + 'top:max(16px,env(safe-area-inset-top));right:16px;pointer-events:auto;border:0';
  hint.textContent = ko ? '불러오는 중…' : 'Loading…';
  close.textContent = ko ? '닫기' : 'Exit AR';
  close.addEventListener('beforexrselect', event => event.preventDefault());
  close.onclick = () => finish();
  const replay = document.createElement('button');
  replay.style.cssText = pill + 'top:max(16px,env(safe-area-inset-top));left:16px;pointer-events:auto;border:0';
  replay.textContent = ko ? '다시 재생' : 'Replay';
  replay.hidden = true;
  replay.addEventListener('beforexrselect', event => event.preventDefault());
  replay.onclick = () => { if (placed && !done) campaign.show(t); };
  overlay.append(hint, close, replay);

  let session, renderer, source, campaign, reticle, studio;
  let done = false, loaded = false, placed = false, t = 0;
  const abort = () => finish();
  const end = () => finish(null, true);
  const fail = error => finish(error instanceof Error ? error : new Error('AR scene unavailable'));
  const lost = () => fail(new Error('WebGL context lost'));

  async function finish(error, ended = false) {
    if (done) return;
    done = true;
    signal.removeEventListener('abort', abort);
    session?.removeEventListener('select', select);
    session?.removeEventListener('end', end);
    overlay.remove();
    try { source?.cancel(); } catch { /* The session may already have invalidated it. */ }
    // Allow Three's own session-end listener to restore its render target first.
    if (ended) await Promise.resolve();
    else if (session) await session.end().catch(() => {});
    renderer?.domElement.removeEventListener('webglcontextlost', lost);
    renderer?.setAnimationLoop(null);
    reticle?.geometry.dispose();
    reticle?.material.dispose();
    campaign?.dispose();
    studio?.dispose();
    renderer?.dispose();
    renderer?.forceContextLoss();
    if (signal.aborted) return;
    if (error) onError(error);
    else onExit();
  }

  const camera = new THREE.PerspectiveCamera(60, 1, 0.03, 50);
  function select() {
    if (!reticle.visible || !loaded || done) return;
    const { root } = campaign;
    // A far-away hit on a plaza should read as outdoor media, not a toy.
    // Measure the available frustum only on placement: approaching the
    // installation later must not shrink it or make it turn to follow us.
    const distance = camera.position.distanceTo(reticle.position);
    const projection = camera.projectionMatrix.elements;
    const span = 2 * distance / Math.max(projection[0], projection[5]);
    const scale = THREE.MathUtils.clamp(span * .72, .42, 12) / (kind === 'tide' ? 5.25 : 2.6);
    root.scale.setScalar(scale);
    root.position.copy(reticle.position);
    root.position.y += scale * (kind === 'tide' ? 1.4 : 1);
    root.rotation.y = Math.atan2(camera.position.x - root.position.x, camera.position.z - root.position.z);
    placed = true;
    replay.hidden = false;
    campaign.show(t);
    onPlaced?.();
  }

  try {
    // Request in the original click task. Only the hit test needs special support:
    // its pose supplies ground height even when local-floor isn't available.
    document.body.append(overlay);
    session = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test'], optionalFeatures: ['dom-overlay'], domOverlay: { root: overlay },
    });
    if (signal.aborted) return abort();
    signal.addEventListener('abort', abort, { once: true });
    session.addEventListener('end', end);
    if (session.domOverlayState) overlay.style.display = 'block';

    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, stencil: false });
    renderer.domElement.addEventListener('webglcontextlost', lost);
    const { xr } = renderer;
    xr.enabled = true;
    xr.cameraAutoUpdate = false;
    xr.setReferenceSpaceType('local');
    await xr.setSession(session);
    if (done) return;
    const space = await session.requestReferenceSpace('viewer');
    if (done) return;
    source = await session.requestHitTestSource({ space });
    if (done) return source.cancel();

    const scene = new THREE.Scene();
    studio = lightStudio(scene);
    campaign = buildCampaign(kind, {
      camera, studio, height: 0, physical: true, onError: fail, onLoad: () => { loaded = true; },
    });
    if (done) return;
    campaign.root.visible = false;
    reticle = new THREE.Mesh(new THREE.RingGeometry(.085, .1, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ toneMapped: false }));
    reticle.visible = false;
    scene.add(campaign.root, reticle);
    session.addEventListener('select', select);

    xr.setAnimationLoop((time, frame) => {
      if (done) return;
      try {
        t = time / 1000;
        reticle.visible = false;
        const reference = xr.getReferenceSpace();
        if (!frame.getViewerPose(reference)) return;
        xr.updateCamera(camera);
        if (loaded) {
          for (const hit of frame.getHitTestResults(source)) {
            const m = hit.getPose(reference)?.transform.matrix;
            // The hit's local +Y is the surface normal. Reject walls and ceilings.
            if (!m || m[5] < .97 || m[13] >= camera.position.y) continue;
            reticle.position.set(m[12], m[13], m[14]);
            reticle.visible = true;
            break;
          }
          const text = placed ? move : reticle.visible ? place : scan;
          if (hint.textContent !== text) hint.textContent = text;
        }
        campaign.update(t, camera.position);
        renderer.render(scene, camera);
      } catch (error) {
        fail(error);
      }
    });
  } catch (error) {
    await fail(error);
  }
}
