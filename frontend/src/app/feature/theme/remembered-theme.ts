import { paletteFromLegacyColor, PosterPalette } from './poster-color';

const storageKey = 'neo4flix.poster-palette.v1';
const legacyKey = 'neo4flix.poster-color';

function isPalette(value: unknown): value is PosterPalette {
  if (!value || typeof value !== 'object') return false;
  const palette = value as Partial<PosterPalette>;
  return [palette.base, palette.supporting, palette.accent].every(color => typeof color === 'string' && /^#[\da-f]{6}$/i.test(color));
}

function accentContrast(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Compare WCAG contrast against black and white on the original button fill.
  const ink = (luminance + 0.05) / 0.05 >= 1.05 / (luminance + 0.05) ? '#000000' : '#ffffff';
  // Links sit on dark surfaces. Linear-sRGB mixing makes their luminance linear in the white fraction.
  const white = luminance < 0.5 ? Math.ceil(100 * (0.5 - luminance) / (1 - luminance)) : 0;
  return { ink, white };
}

function applyPalette(doc: Document, palette: PosterPalette): boolean {
  const style = doc.documentElement.style;
  if (style.getPropertyValue('--poster') === palette.base && style.getPropertyValue('--poster-support') === palette.supporting
      && style.getPropertyValue('--poster-accent') === palette.accent) return false;
  const { ink, white } = accentContrast(palette.accent);
  style.setProperty('--poster', palette.base);
  style.setProperty('--poster-support', palette.supporting);
  style.setProperty('--poster-accent', palette.accent);
  style.setProperty('--on-accent', ink);
  style.setProperty('--accent-white', `${white}%`);
  return true;
}

export function rememberPosterPalette(doc: Document, palette: PosterPalette): void {
  if (!applyPalette(doc, palette)) return;
  try {
    const storage = doc.defaultView?.sessionStorage;
    storage?.setItem(storageKey, JSON.stringify(palette));
    storage?.removeItem(legacyKey);
  } catch {
    // The document still keeps its theme across navigation when storage is unavailable.
  }
}

export function restorePosterPalette(doc: Document): void {
  try {
    const storage = doc.defaultView?.sessionStorage;
    const saved = storage?.getItem(storageKey);
    if (saved) {
      const palette: unknown = JSON.parse(saved);
      if (isPalette(palette)) applyPalette(doc, palette);
    } else {
      const previous = storage?.getItem(legacyKey);
      const palette = previous && paletteFromLegacyColor(previous);
      if (palette) rememberPosterPalette(doc, palette);
    }
  } catch {
    // Invalid or unavailable storage leaves the stylesheet defaults in place.
  }
}
