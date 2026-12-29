import * as THREE from 'three';

// Working in linear light here keeps the warm key and cool fill separate.
// The light from the street is deliberately weaker than the specular rim:
// even a camera pointed at a dark wall should still read the product label.
const looks = {
  tide:     [0xbdefff, 1.55, 0x74dfff, 2.85, 0x72aeff, .76],
  zest:     [0xfff4de, 2.32, 0xfffff4, 2.65, 0xc4e6ff, .96],
  bloom:    [0xffe2ce, 1.87, 0xffd7ad, 3.24, 0xffedf6, 1.02],
  runway:   [0xfff1e3, 1.67, 0xffdfb8, 2.38, 0xd5e3ff, .86],
  woongdee: [0xe1f4ff, 1.34, 0xffcd90, 3.52, 0xb3caff, .82],
  neutral:  [0xfff6e7, 2.24, 0xc6ebff, 1.55, 0xe9f5ff, 1.19],
};

// Read only a coarse light meter, never store or transmit a camera frame.
// Ignore extreme pixels (streetlights, specular highlights and deep shadows).
export function measureLight(pixels) {
  let sum = 0, warmth = 0, weight = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
    const y = .21 * r + .72 * g + .07 * b;
    sum += y;
    if (y < 22 || y > 233 || Math.max(r,g,b) - Math.min(r,g,b) > 72) continue;
    warmth += r - b;
    weight++;
  }
  return {
    gain: THREE.MathUtils.clamp(.55 + sum * 4 / pixels.length / 255, .64, 1.22),
    tint: THREE.MathUtils.clamp(warmth / Math.max(weight, 1) / 225, -.16, .16),
  };
}

export function lightCues(key, rim, sky, video) {
  let meter, last = -Infinity, gain = 1, tint = 0;
  if (video) {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 12;
    meter = canvas.getContext('2d', {willReadFrequently:true});
  }
  return (kind, t) => {
    if (meter && video.readyState >= 2 && (t < last || t - last > .4)) {
      last = t;
      try {
        meter.drawImage(video, 0, 0, 16, 12);
        const sample = measureLight(meter.getImageData(0, 0, 16, 12).data);
        gain += .32 * (sample.gain - gain);
        tint += .32 * (sample.tint - tint);
      } catch {
        meter = null; // Restricted canvas: stay on the authored lighting.
      }
    }
    const [sun, direct, edge, back, fill, ambient] = looks[kind] ?? looks.neutral;
    const cue = kind === 'zest' ? 1.08 : kind === 'runway' ? 3.45 : 1.65;
    const peak = Math.exp(-(((t - cue) / .32) ** 2));
    const sweep = Math.sin(.78 * t) * .58 + 1.6 * peak;
    key.position.set(-3.7 + sweep, 4, 3.9);
    key.color.setHex(sun);
    key.color.r *= 1 + tint;
    key.color.b *= 1 - tint;
    key.intensity = direct * gain;
    rim.position.set(3 - sweep, 2.7, -4);
    rim.color.setHex(edge);
    rim.intensity = back * (1 + .45 * peak);
    sky.color.setHex(fill);
    sky.intensity = ambient * gain;
  };
}
