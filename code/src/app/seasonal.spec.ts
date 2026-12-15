import { SEASONAL, seasonalActive } from './seasonal';

describe('seasonalActive', () => {
  const at = (m: number, d: number) => new Date(2026, m - 1, d, 12);

  it('christmas-lights follows its Dec 1 - Jan 6 window in auto mode (wrapping the new year)', () => {
    if (SEASONAL['christmas-lights'].mode !== 'auto') return; // forced on/off: window not in play
    expect(seasonalActive('christmas-lights', at(11, 30))).toBe(false);
    expect(seasonalActive('christmas-lights', at(12, 1))).toBe(true);
    expect(seasonalActive('christmas-lights', at(12, 25))).toBe(true);
    expect(seasonalActive('christmas-lights', at(1, 6))).toBe(true);
    expect(seasonalActive('christmas-lights', at(1, 7))).toBe(false);
    expect(seasonalActive('christmas-lights', at(7, 4))).toBe(false);
  });
});
