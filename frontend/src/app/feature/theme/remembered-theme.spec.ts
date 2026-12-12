import { rememberPosterPalette, restorePosterPalette } from './remembered-theme';

const key = 'neo4flix.poster-palette.v1';
const legacyKey = 'neo4flix.poster-color';
const ocean = { base: '#2764ad', supporting: '#319a93', accent: '#e9a652' };

describe('remembered artwork palette', () => {
  const style = document.documentElement.style;
  const roles = ['--poster', '--poster-support', '--poster-accent'];
  function resetDocument() {
    for (const name of [...roles, '--accent-white', '--on-accent']) style.removeProperty(name);
  }

  afterEach(() => {
    resetDocument();
    sessionStorage.removeItem(key);
    sessionStorage.removeItem(legacyKey);
    vi.restoreAllMocks();
  });

  it('restores the whole latest palette even if two posters have the same base', () => {
    rememberPosterPalette(document, ocean);
    expect(style.getPropertyValue('--on-accent')).toBe('#000000');
    const next = { ...ocean, supporting: '#c28149', accent: '#411060' };
    rememberPosterPalette(document, next);
    resetDocument();
    restorePosterPalette(document);
    expect(roles.map(role => style.getPropertyValue(role))).toEqual([next.base, next.supporting, next.accent]);
    expect(style.getPropertyValue('--on-accent')).toBe('#ffffff');
    expect(parseFloat(style.getPropertyValue('--accent-white'))).toBeGreaterThan(0);
  });

  it('upgrades an existing single-hue session once', () => {
    sessionStorage.setItem(legacyKey, 'hsl(210 60% 50%)');
    restorePosterPalette(document);
    const saved = JSON.parse(sessionStorage.getItem(key)!);
    expect(saved.base).toBe('#3380cc');
    expect(new Set(Object.values(saved)).size).toBe(3);
    expect(sessionStorage.getItem(legacyKey)).toBeNull();
  });

  it('ignores incomplete stored palettes and keeps working when storage is blocked', () => {
    sessionStorage.setItem(key, JSON.stringify({ base: ocean.base, accent: 'red' }));
    restorePosterPalette(document);
    expect(roles.map(role => style.getPropertyValue(role))).toEqual(['', '', '']);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage blocked'); });
    rememberPosterPalette(document, ocean);
    expect(roles.map(role => style.getPropertyValue(role))).toEqual([ocean.base, ocean.supporting, ocean.accent]);
  });
});
