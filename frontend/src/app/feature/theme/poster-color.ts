export const neutralPoster = '#81838b';

/** Find the largest hue family in a small RGBA thumbnail, ignoring transparent pixels and shadows. */
export function posterColor(pixels: Uint8ClampedArray): string {
  const bins = new Float64Array(24);
  let opaque = 0;
  let colorful = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    opaque++;
    const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
    const high = Math.max(r, g, b), low = Math.min(r, g, b), chroma = high - low;
    if (chroma < 16 || high < 36 || low > 235) continue;
    colorful++;
    const hue = high === r ? (g - b) / chroma : high === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4;
    const bin = (Math.round(hue * 4) + 24) % 24;
    bins[bin] += 0.35 + chroma / 160;
  }
  if (!colorful || colorful < opaque * .04) return neutralPoster;

  // Neighbouring reds at 359° and 1° belong to the same color family.
  let winner = 0, best = -1;
  for (let i = 0; i < bins.length; i++) {
    const weight = bins[i] + .45 * (bins[(i + 23) % 24] + bins[(i + 1) % 24]);
    if (weight > best) { best = weight; winner = i; }
  }
  return `hsl(${winner * 15} 60% 50%)`;
}
