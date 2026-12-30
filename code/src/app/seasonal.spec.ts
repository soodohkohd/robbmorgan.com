import { SEASONAL, seasonalActive } from './seasonal';

describe('seasonalActive', () => {
  const at = (m: number, d: number) => new Date(2026, m - 1, d, 12);

  it('christmas-lights follows the Christmas theme window (Dec 1 - 25) in auto mode', () => {
    if (SEASONAL['christmas-lights'].mode !== 'auto') return; // forced on/off: window not in play
    expect(seasonalActive('christmas-lights', at(11, 30))).toBe(false);
    expect(seasonalActive('christmas-lights', at(12, 1))).toBe(true);
    expect(seasonalActive('christmas-lights', at(12, 25))).toBe(true);
    expect(seasonalActive('christmas-lights', at(12, 26))).toBe(false);
    expect(seasonalActive('christmas-lights', at(12, 31))).toBe(false);
    expect(seasonalActive('christmas-lights', at(1, 1))).toBe(false);
    expect(seasonalActive('christmas-lights', at(7, 4))).toBe(false);
  });

  it('new-year spans Dec 31 and Jan 1 (wrapping the year)', () => {
    if (SEASONAL['new-year-fireworks'].mode !== 'auto') return;
    expect(seasonalActive('new-year-fireworks', at(12, 30))).toBe(false);
    expect(seasonalActive('new-year-fireworks', at(12, 31))).toBe(true);
    expect(seasonalActive('new-year-fireworks', at(1, 1))).toBe(true);
    expect(seasonalActive('new-year-fireworks', at(1, 2))).toBe(false);
  });

  it('christmas-music and palm-lights end with the theme, after Christmas Day', () => {
    for (const tag of ['christmas-music', 'palm-lights'] as const) {
      if (SEASONAL[tag].mode !== 'auto') continue;
      expect(seasonalActive(tag, at(12, 25))).toBe(true);
      expect(seasonalActive(tag, at(12, 26))).toBe(false);
    }
  });
});
