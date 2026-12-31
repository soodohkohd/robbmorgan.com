import { fireworksHour, holidayHour, sceneAt, sceneMid, spansFor, sunTimes, turnedAt, type SceneName } from './sun';

const near = (a: number, h: number, m: number) => expect(Math.abs(a - (h * 60 + m))).toBeLessThanOrEqual(2);
describe('the sun over San Diego', () => {
  it('rises and sets when the almanac says, winter and summer time', () => {
    const t = (iso: string) => sunTimes(new Date(iso + 'T20:00:00Z'));
    let s = t('2026-12-30'); near(s.rise, 6, 50); near(s.set, 16, 52);
    s = t('2026-06-21'); near(s.rise, 5, 42); near(s.set, 20, 0);
    s = t('2026-03-20'); near(s.rise, 6, 52); near(s.set, 18, 59);
  });
  it('lets the fireworks begin after sunset on the day, never in the morning', () => {
    const ny = (mo: number, day: number, h: number) => fireworksHour('new-year', { mo, day, min: h * 60 }, 1013), j4 = (day: number, h: number) => fireworksHour('july-4', { mo: 7, day, min: h * 60 }, 1200);
    expect([ny(12, 30, 21), ny(12, 31, 0), ny(12, 31, 5), ny(12, 31, 16), ny(12, 31, 18), ny(12, 31, 23.9), ny(1, 1, 0), ny(1, 1, 4.9), ny(1, 1, 5), ny(1, 1, 18), ny(1, 2, 0)])
      .toEqual([false, false, false, false, true, true, true, true, false, false, false]);
    expect([j4(3, 22), j4(4, 0), j4(4, 4), j4(4, 19), j4(4, 21), j4(5, 0)]).toEqual([false, false, false, false, true, false]);
  });
  it('keeps a picked holiday to the same hours', () => {
    expect([0, 4.9, 5, 12, 16, 17, 23.9, 24].map(h => holidayHour('new-year', h * 60, 1013))).toEqual([true, true, false, false, false, true, true, true]);
    expect([0, 4, 12, 19, 21, 23.9, 24].map(h => holidayHour('july-4', h * 60, 1200))).toEqual([false, false, false, false, true, true, false]);
  });
  it('is still San Diego\'s day late in its evening', () => {
    near(sunTimes(new Date('2026-12-31T07:30:00Z')).set, 16, 52);
  });
  it('ends the evening about 17:30 at the end of December', () => {
    const of = spansFor(sunTimes(new Date('2026-12-30T20:00:00Z')));
    expect(sceneAt(17 * 60 + 25, of)).toBe('evening'); expect(sceneAt(17 * 60 + 35, of)).toBe('night');
  });
  it('covers every minute of every day, in order, with no jump in the light inside a scene', () => {
    for (let d = 0; d < 365; d += 7) {
      const of = spansFor(sunTimes(new Date(Date.UTC(2026, 0, 1 + d, 20)))), all = Object.keys(of) as SceneName[];
      for (const t of all) { const [a, b, c, e] = of[t]; expect(a < b && b <= c && c < e).toBe(true); expect(sceneAt(sceneMid(t, of), of)).toBe(t); }
      let was = sceneAt(0, of), k = turnedAt(was, 0, of).k;
      for (let m = 1; m < 1440; m++) { const t = sceneAt(m, of), n = turnedAt(t, m, of).k; if (t === was) expect(Math.abs(n - k)).toBeLessThan(0.06); was = t; k = n; }
    }
  });
});
