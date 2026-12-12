export interface PosterPalette {
  readonly base: string;
  readonly supporting: string;
  readonly accent: string;
}

export const neutralPalette: PosterPalette = { base: '#81838b', supporting: '#737982', accent: '#10b981' };

type Rgb = [number, number, number];
interface Swatch { hex: string; hue: number }
interface Family extends Swatch { lightness: number; chroma: number }

const BIN_COUNT = 24;
const MIN_HUE_GAP = 30;
const MIN_FAMILY_SHARE = 0.03;

function hex(rgb: Rgb): string {
  return '#' + rgb.map(channel => Math.round(channel).toString(16).padStart(2, '0')).join('');
}

function hue([r, g, b]: Rgb): number {
  const high = Math.max(r, g, b), chroma = high - Math.min(r, g, b);
  const sector = high === r ? (g - b) / chroma : high === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4;
  return (sector * 60 + 360) % 360;
}

function hueDistance(a: number, b: number): number {
  const gap = Math.abs(a - b);
  return Math.min(gap, 360 - gap);
}

function distinct(a: Family, b: Family): boolean {
  const gap = hueDistance(a.hue, b.hue);
  // Bright coral and deep burgundy can look distinct even just below the usual hue gap.
  return gap >= MIN_HUE_GAP || (gap >= 22.5 && Math.abs(a.lightness - b.lightness) >= 0.25);
}

function fromHsl(h: number, saturation: number, lightness: number): string {
  const sector = ((h + 360) % 360) / 60;
  const c = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = c * (1 - Math.abs(sector % 2 - 1));
  const sectors: Rgb[] = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]];
  const [r, g, b] = sectors[Math.floor(sector)];
  const m = lightness - c / 2;
  return hex([(r + m) * 255, (g + m) * 255, (b + m) * 255]);
}

/** Return an actual sampled pixel rather than inventing an average shade. */
function representative(colors: Rgb[]): Family {
  const sum: Rgb = [0, 0, 0];
  for (const [r, g, b] of colors) { sum[0] += r; sum[1] += g; sum[2] += b; }
  const [r, g, b] = sum.map(value => value / colors.length);
  let nearest = colors[0], best = Infinity;
  for (const pixel of colors) {
    const distance = (pixel[0] - r) ** 2 + (pixel[1] - g) ** 2 + (pixel[2] - b) ** 2;
    if (distance < best) { nearest = pixel; best = distance; }
  }
  const high = Math.max(...nearest), low = Math.min(...nearest);
  return { hex: hex(nearest), hue: hue(nearest), lightness: (high + low) / 510, chroma: (high - low) / 255 };
}

function fillMissingRoles(base: Swatch, other?: Swatch): PosterPalette {
  let supporting: Swatch | undefined, accent: Swatch | undefined;
  if (other) {
    if (hueDistance(base.hue, other.hue) < 90) supporting = other;
    else accent = other;
  }
  // A related, muted support and a warmer/cooler opposite accent fill only empty roles.
  return {
    base: base.hex,
    supporting: supporting?.hex ?? fromHsl(base.hue - 40, 0.38, 0.47),
    accent: accent?.hex ?? fromHsl(base.hue + 180, 0.65, 0.60),
  };
}

/** Extract up to three distinct, well-represented hue families from a small RGBA thumbnail. */
export function posterPalette(pixels: Uint8ClampedArray): PosterPalette {
  const bins = Array.from({ length: BIN_COUNT }, () => ({ colors: [] as Rgb[], weight: 0 }));
  let opaque = 0, colorful = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    opaque++;
    const rgb: Rgb = [pixels[i], pixels[i + 1], pixels[i + 2]];
    const high = Math.max(...rgb), low = Math.min(...rgb), chroma = high - low;
    if (chroma < 16 || high < 36 || low > 235 || (high < 64 && chroma < 32)) continue;
    colorful++;
    const bin = bins[Math.round(hue(rgb) / (360 / BIN_COUNT)) % BIN_COUNT];
    bin.colors.push(rgb);
    bin.weight += 1 + 0.5 * chroma / 255;
  }
  if (!colorful || colorful < opaque * 0.04) return neutralPalette;

  const ranked = bins.flatMap((bin, i) => {
    if (bin.colors.length < opaque * 0.01) return [];
    // Related hues can straddle a bin boundary, including red at 359° and 1°.
    const left = bins[(i + BIN_COUNT - 1) % BIN_COUNT], right = bins[(i + 1) % BIN_COUNT];
    const support = bin.colors.length + 0.45 * (left.colors.length + right.colors.length);
    if (support < opaque * MIN_FAMILY_SHARE) return [];
    return [{ ...representative(bin.colors), score: bin.weight + 0.45 * (left.weight + right.weight) }];
  }).sort((a, b) => b.score - a.score);

  const base = ranked[0];
  if (!base) return neutralPalette;
  const others = ranked.filter(swatch => distinct(base, swatch));
  // The base represents area; the accent should stand out. A small bright sunset can beat a larger shadow.
  const prominence = (s: Family) => hueDistance(base.hue, s.hue) / 180 + s.chroma + s.lightness;
  for (const accent of [...others].sort((a, b) => prominence(b) - prominence(a))) {
    const supporting = others.find(swatch => distinct(swatch, accent));
    if (supporting) return { base: base.hex, supporting: supporting.hex, accent: accent.hex };
  }
  return fillMissingRoles(base, others[0]);
}

/** Upgrade the two formats emitted by the previous one-color sampler. */
export function paletteFromLegacyColor(color: string): PosterPalette | undefined {
  if (color === neutralPalette.base) return neutralPalette;
  const match = /^hsl\((\d{1,3}) 60% 50%\)$/.exec(color);
  if (!match || Number(match[1]) >= 360) return undefined;
  const hue = Number(match[1]);
  return fillMissingRoles({ hue, hex: fromHsl(hue, 0.60, 0.50) });
}
