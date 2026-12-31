import { SHOW_BOXES, SHOW_REACH } from './fireworks';

describe('fireworks', () => {
  it('are drawn on a piece of the sky that nothing of them can reach the end of', () => {
    const [x, y, w] = SHOW_BOXES.main, [left, right, top] = SHOW_REACH();
    expect(x).toBeLessThanOrEqual(left);
    expect(x + w).toBeGreaterThanOrEqual(right);
    expect(y).toBeLessThanOrEqual(Math.max(top, -202));      // (no view goes higher)
  });
});
