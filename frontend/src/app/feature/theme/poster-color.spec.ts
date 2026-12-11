import { neutralPoster, posterColor } from './poster-color';

describe('artwork color', () => {
  it('selects the dominant hue across the red boundary, ignoring transparent and black areas', () => {
    const pixels = new Uint8ClampedArray([
      220, 46, 40, 255, 190, 32, 42, 255, 185, 45, 49, 255,
      30, 80, 210, 255, 0, 0, 0, 255, 40, 240, 65, 0, 40, 240, 65, 0,
    ]);
    expect(posterColor(pixels)).toBe('hsl(0 60% 50%)');
  });

  it('keeps monochrome and transparent artwork neutral', () => {
    expect(posterColor(new Uint8ClampedArray([35, 36, 34, 255, 232, 232, 232, 255]))).toBe(neutralPoster);
    expect(posterColor(new Uint8ClampedArray([255, 0, 0, 0]))).toBe(neutralPoster);
  });
});
