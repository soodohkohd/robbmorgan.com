import { computed, signal } from '@angular/core';

/** THE SUN OVER SAN DIEGO (Robb: match its real sunrise and sunset). Worked out for today's date there (NOAA's formulas, no network:
 *  within a minute or two of the almanac), and the four scenes hang on it: in December the evening is over at 17:30, in June at 20:38. */
const LAT = 32.7157, LON = -117.1611, ZONE = 'America/Los_Angeles';
const fmt = typeof Intl === 'undefined' ? null : new Intl.DateTimeFormat('en-US', { timeZone: ZONE, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
function there(d: Date): { y: number; mo: number; day: number; min: number } {
  const n: Record<string, number> = {};
  for (const p of fmt!.formatToParts(d)) n[p.type] = Number(p.value);
  return { y: n['year'], mo: n['month'], day: n['day'], min: (n['hour'] % 24) * 60 + n['minute'] };
}
/** San Diego's clock, minutes after midnight. */
export const sanDiegoMinutes = (now = new Date()): number => (fmt ? there(now).min : 720);

/** Sunrise and sunset of San Diego's day at `now`, minutes after midnight there (daylight saving included). */
export function sunTimes(now = new Date()): { rise: number; set: number } {
  if (!fmt) return { rise: 380, set: 1080 };
  const { y, mo, day } = there(now), noon = Date.UTC(y, mo - 1, day, 20), R = Math.PI / 180;       // (20:00 UTC: about noon there)
  const T = (noon / 86400000 + 2440587.5 - 2451545) / 36525, L = (280.46646 + T * 36000.76983) % 360, M = 357.52911 + 35999.05029 * T, e = 0.016708634 - 0.000042037 * T;
  const C = (1.914602 - 0.004817 * T) * Math.sin(M * R) + 0.019993 * Math.sin(2 * M * R) + 0.000289 * Math.sin(3 * M * R), om = 125.04 - 1934.136 * T;
  const lam = L + C - 0.00569 - 0.00478 * Math.sin(om * R), eps = 23.4393 - 0.0130 * T + 0.00256 * Math.cos(om * R), dec = Math.asin(Math.sin(eps * R) * Math.sin(lam * R)), v = Math.tan(eps * R / 2) ** 2;
  const eq = 4 / R * (v * Math.sin(2 * L * R) - 2 * e * Math.sin(M * R) + 4 * e * v * Math.sin(M * R) * Math.cos(2 * L * R) - 0.5 * v * v * Math.sin(4 * L * R) - 1.25 * e * e * Math.sin(2 * M * R));
  const half = 4 * Math.acos(Math.cos(90.833 * R) / (Math.cos(LAT * R) * Math.cos(dec)) - Math.tan(LAT * R) * Math.tan(dec)) / R, mid = 720 - 4 * LON - eq;      // (minutes, UTC)
  const local = (utc: number) => there(new Date(Date.UTC(y, mo - 1, day) + Math.round(utc) * 60000)).min;
  return { rise: local(mid - half), set: local(mid + half) };
}

export type SceneName = 'morning' | 'afternoon' | 'evening' | 'night';
/** A scene's stretch of the day: from, the hours it is shown exactly as painted, to. Outside those hours its light is on its way to its
 *  neighbour's. Night runs through midnight: its later marks are past 1440. */
export type Span = readonly [from: number, pure0: number, pure1: number, to: number];
export function spansFor({ rise, set }: { rise: number; set: number }): Record<SceneName, Span> {
  const dawn = rise - 28, day = rise + 180, gold = set - 80, dark = set + 38;       // first light; the morning haze gone; the sun getting low; the last of the glow
  return {
    morning: [dawn, rise + 30, rise + 100, day],
    afternoon: [day, day + 50, gold - 70, gold],
    evening: [gold, set - 28, set - 4, dark],                                         // (the picture: the sun just over the sea)
    night: [dark, set + 82, rise - 75 + 1440, dawn + 1440],
  };
}
/** Today's, there. `readSun()` looks again (Landing's clock calls it: the day changes at San Diego's midnight). */
export const sun = signal(sunTimes(), { equal: (a, b) => a.rise === b.rise && a.set === b.set });
export const readSun = (): void => { sun.set(sunTimes()); today.set(dayThere()); };
/** The time the visitor moved the Scene panel's slider to (minutes), or null = San Diego's clock. Kept by Landing. */
export const timePick = signal<number | null>(null);

/** San Diego's date and clock, as of the last `readSun()`. */
const dayThere = (now = new Date()) => { if (fmt) { const { mo, day, min } = there(now); return { mo, day, min }; } return { mo: now.getMonth() + 1, day: now.getDate(), min: now.getHours() * 60 + now.getMinutes() }; };
const today = signal(dayThere(), { equal: (a, b) => a.day === b.day && a.mo === b.mo && a.min === b.min });
/** FIREWORKS BEGIN AFTER SUNSET on the day itself (Robb, Dec 31 2026: they were up before dawn that morning), San Diego's date and sun.
 *  Only July 4 (to midnight) and Dec 31, from sunset itself (20:00 / 16:53). New Year's Eve runs on past midnight, to 5:00; no second show on the evening of Jan 1. */
export const NEW_YEAR_ENDS = 300;
export function fireworksHour(show: 'new-year' | 'july-4', { mo, day, min }: { mo: number; day: number; min: number }, set: number): boolean {
  if (show === 'july-4') return mo === 7 && day === 4 && min > set;
  return (mo === 12 && day === 31 && min > set) || (mo === 1 && day === 1 && min < NEW_YEAR_ENDS);
}
/** ... now (the slider's hour, if it was moved). `anyDay`: the holiday was picked in the Scene panel: the same hours, whatever the date. Reactive. */
export const fireworksNow = (show: 'new-year' | 'july-4', anyDay = false): boolean => {
  const d = today(), min = timePick() ?? d.min, set = sun().set;
  return anyDay ? holidayHour(show, min, set) : fireworksHour(show, { ...d, min }, set);
};
/** The holiday's hours on a picked day: from sunset to midnight, New Year's on to 5:00. */
export const holidayHour = (show: 'new-year' | 'july-4', min: number, set: number): boolean => (min > set && min < 1440) || (show === 'new-year' && (min < NEW_YEAR_ENDS || min >= 1440));
export const spans = computed(() => spansFor(sun()));

export function sceneAt(min: number, of = spans()): SceneName {
  const m = ((min % 1440) + 1440) % 1440;
  return (['morning', 'afternoon', 'evening'] as const).find(t => m >= of[t][0] && m < of[t][3]) ?? 'night';
}
/** The middle of the hours a scene is shown exactly as painted. */
export const sceneMid = (t: SceneName, of = spans()): number => Math.round((of[t][1] + of[t][2]) / 2) % 1440;
/** How far the light of scene `t` has turned toward the scene before it (side 0) or after it (side 1) at `min`: 0 .. 1. */
export function turnedAt(t: SceneName, min: number, of = spans()): { side: 0 | 1; k: number } {
  const [a, p0, p1, b] = of[t];
  let m = ((min % 1440) + 1440) % 1440;
  if (t === 'night' && m < 720) m += 1440;
  // (the clock is in another scene: this picture is on its way out, or not yet in. It stands at its nearer boundary)
  if (m < a || m > b) { const off = (x: number) => Math.abs(((m - x + 2160) % 1440) - 720); m = off(a) < off(b) ? a : b; }
  return m < p0 ? { side: 0, k: ((p0 - m) / (p0 - a)) ** 1.25 } : m > p1 ? { side: 1, k: ((m - p1) / (b - p1)) ** 1.25 } : { side: 0, k: 0 };
}
/** The slider's track in the day's own colours, and the two marks under it. */
export const dayTrack = computed(() => {
  const s = spans(), at = (m: number) => `${(m / 14.4).toFixed(2)}%`;
  return `linear-gradient(to right, #141c30 0%, #1b2742 ${at(s.morning[0] - 20)}, #cfd8dc ${at(s.morning[1])}, #d9e2e6 ${at(s.morning[2] + 40)}, #5e9bc4 ${at(s.afternoon[1])}, #5e9bc4 ${at(s.afternoon[2])}, #d98a4a ${at(s.evening[1])}, #c9703a ${at(s.evening[2] + 8)}, #1b2742 ${at(s.evening[3] + 12)}, #141c30 100%)`;
});
export const clock24 = (m: number): string => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.round(m) % 60).padStart(2, '0')}`;
