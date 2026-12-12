import { neutralPalette, posterPalette } from './poster-color';

const blue = '#2764ad', teal = '#319a93', amber = '#e9a652';

function pixels(...areas: [string, number][]): Uint8ClampedArray {
  return new Uint8ClampedArray(areas.flatMap(([hex, count]) => {
    const rgba = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    rgba.push(hex.length === 9 ? parseInt(hex.slice(7), 16) : 255);
    return Array.from({ length: count }, () => rgba).flat();
  }));
}

describe('artwork palette', () => {
  it('uses three actual poster colors, assigning the contrasting sunset to the accent', () => {
    expect(posterPalette(pixels([blue, 60], [amber, 26], [teal, 14]))).toEqual({ base: blue, supporting: teal, accent: amber });
  });

  it('lets a meaningful bright highlight stand out against a dark, similarly hued base', () => {
    const burgundy = '#873950', violet = '#60415f', coral = '#f19b88';
    const artwork = pixels([burgundy, 60], ['#271f31', 22], [violet, 12], [coral, 6]);
    expect(posterPalette(artwork)).toEqual({ base: burgundy, supporting: violet, accent: coral });
  });

  it('keeps both original colors whether the second belongs in the support or the accent role', () => {
    const contrasting = posterPalette(pixels([blue, 65], [amber, 35]));
    expect([contrasting.base, contrasting.accent]).toEqual([blue, amber]);
    expect(new Set(Object.values(contrasting)).size).toBe(3);
    const related = posterPalette(pixels([blue, 65], [teal, 35]));
    expect([related.base, related.supporting]).toEqual([blue, teal]);
    expect(new Set(Object.values(related)).size).toBe(3);
  });

  it('treats shades and isolated specks as one hue, choosing an actual representative pixel', () => {
    const plain = posterPalette(pixels([blue, 100]));
    const varied = posterPalette(pixels([blue, 70], ['#133256', 29], [amber, 1], ['#ee000000', 300]));
    expect(varied).toEqual(plain);
    expect(plain.base).toBe(blue);
    expect(new Set(Object.values(plain)).size).toBe(3);
  });

  it('combines reds across the hue-wheel boundary instead of using both as distinct roles', () => {
    const reds = ['#dc2e28', '#d8282e'];
    const colors = Object.values(posterPalette(pixels([reds[0], 35], [reds[1], 35], [blue, 20], [teal, 10])));
    expect(colors.filter(c => reds.includes(c))).toHaveLength(1);
    expect(colors).toEqual(expect.arrayContaining([blue, teal]));
  });

  it('uses neutral surfaces and an emerald accent when there is no meaningful color', () => {
    expect(posterPalette(pixels(['#222324', 49], ['#eeeeee', 49], [blue, 2]))).toEqual(neutralPalette);
    expect(posterPalette(pixels(['#ff000000', 100]))).toEqual(neutralPalette);
  });
});
