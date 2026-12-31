/**
 * Seasonal decorations registry — the ONE switchboard for every seasonal /
 * holiday touch on the site. Each decoration has a short TAG (the key below)
 * so it can be toggled by name ("disable christmas-lights").
 *
 * mode:
 *   'auto' — shown only inside its date window (visitor's local date)
 *   'on'   — forced on, regardless of date
 *   'off'  — forced off, regardless of date
 * Each decoration belongs to a THEME (SEASON_THEMES) and follows the theme's
 * date window unless it sets its own. Windows are inclusive [month, day]
 * pairs and may wrap the new year.
 *
 * Adding a new seasonal thing: add an entry here, gate the component with
 * `seasonalActive('<tag>')`, and list it in CLAUDE.md "Seasonal decorations".
 */
import { signal } from '@angular/core';

export type SeasonalMode = 'auto' | 'on' | 'off';

/** Seasonal THEMES, with their date windows (inclusive [month, day]; the
 *  visitor's local date). A decoration follows its theme's window unless it
 *  sets its own. Which SCENES a decoration shows in (e.g. fireworks at night
 *  only) is up to the decoration itself. The landing's scene picker offers a
 *  theme in its Season row once at least one decoration belongs to it.
 *  Order matters for liveTheme(): the first theme in season is highlighted. */
export const SEASON_THEMES = [
  { value: 'new-year', label: "New Year's", from: [12, 31], to: [1, 1] },     // night only (Dec 31 + Jan 1)
  { value: 'st-patricks', label: "St. Patrick's", from: [3, 17], to: [3, 17] },
  { value: 'july-4', label: 'July 4th', from: [7, 4], to: [7, 4] },           // fireworks night only
  { value: 'halloween', label: 'Halloween', from: [10, 1], to: [10, 31] },
  { value: 'thanksgiving', label: 'Thanksgiving', from: [11, 1], to: [11, 30] },
  { value: 'christmas', label: 'Christmas', from: [12, 1], to: [12, 25] },     // last day is Christmas Day
] as const;
export type SeasonTheme = (typeof SEASON_THEMES)[number]['value'];

export interface SeasonalDecoration {
  /** What it is, for humans. */
  readonly label: string;
  /** Which picker theme it belongs to. */
  readonly theme: SeasonTheme;
  readonly mode: SeasonalMode;
  /** Own window, overriding the theme's: inclusive start, [month 1-12, day]. */
  readonly from?: readonly [number, number];
  /** Own window end. May be earlier than `from` (wraps the year). */
  readonly to?: readonly [number, number];
}

export const SEASONAL = {
  'christmas-trees': {
    label: 'On the kitchen island: three glass trees (lit in the evening and at night), ornaments in the bowl, a winter centerpiece (landing/rooms, public/rooms/*-xmas-*.webp)',
    theme: 'christmas',
    mode: 'auto',
  },
  'christmas-lights': {
    label: 'Christmas lights strung around the desk monitor (landing/holiday-lights)',
    theme: 'christmas',
    mode: 'auto',
  },
  'palm-lights': {
    label: 'Warm-white lights spiral-wrapped up the 3 tall palm trunks, night scene only (landing/palm-lights)',
    theme: 'christmas',
    mode: 'auto',
  },
  'new-year-fireworks': {
    label: "Fireworks over the ocean on New Year's Eve, night scene only (landing/fireworks)",
    theme: 'new-year',
    mode: 'auto',
  },
  'new-year-tinsel': {
    label: 'Gold and silver tinsel garland draped along the top of the desk monitor (landing/tinsel)',
    theme: 'new-year',
    mode: 'off',      // the letter banner took its place on the monitor top
  },
  'new-year-banner': {
    label: 'Gold "HAPPY NEW YEAR" letter banner across the top of the middle window (landing/ny-banner)',
    theme: 'new-year',
    mode: 'off',
  },
  'new-year-balloons': {
    label: 'A foil balloon bouquet tied to the succulent, swaying gently (landing/ny-balloons)',
    theme: 'new-year',
    mode: 'off',
  },
  'new-year-countdown': {
    label: 'The monitor clock counts down to midnight; at 23:59:50 on Dec 31 the screen counts 10..0, then shows Happy / New Year / <year> (landing.ts nyClock, nyScreen)',
    theme: 'new-year',
    mode: 'auto',
  },
  'new-year-music': {
    label: 'Radio plays Strauss and "Auld Lang Syne" (US Marine Band) instead of the JSB tracks (ambient-audio.service)',
    theme: 'new-year',
    mode: 'auto',
  },
  'july-4-fireworks': {
    label: 'Red, white and blue fireworks over the ocean on July 4th, night scene only (landing/fireworks)',
    theme: 'july-4',
    mode: 'auto',
  },
  'july-4-bunting': {
    label: 'Red, white and blue fabric bunting along the outside of the balcony roof (landing/rooms/roof-garland)',
    theme: 'july-4',
    mode: 'auto',
  },
  'july-4-flag': {
    label: 'A small US stick flag standing in the succulent pot (landing/desk-flag)',
    theme: 'july-4',
    mode: 'auto',
  },
  'july-4-music': {
    label: 'Radio plays Sousa marches and patriotic songs (US military bands) instead of the JSB tracks (ambient-audio.service)',
    theme: 'july-4',
    mode: 'auto',
  },
  'halloween-lights': {
    label: 'The monitor light strand in orange and purple, on the balcony railing too (landing/holiday-lights)',
    theme: 'halloween',
    mode: 'auto',
  },
  'halloween-music': {
    label: 'Radio plays original Halloween tracks (made in Suno) instead of the JSB tracks (ambient-audio.service)',
    theme: 'halloween',
    mode: 'auto',
  },
  'thanksgiving-garland': {
    label: 'A garland of real autumn leaves in swags along the outside of the balcony roof (landing/rooms/roof-garland)',
    theme: 'thanksgiving',
    mode: 'auto',
  },
  'thanksgiving-pumpkins': {
    label: "Robb's pumpkin photo, relit (backlit by the window), on top of the book stack (landing/thanksgiving)",
    theme: 'thanksgiving',
    mode: 'auto',
  },
  'thanksgiving-music': {
    label: 'Radio plays harvest / Americana by the US Air Force Band (Over the River, Simple Gifts, Shenandoah, Turkey in the Straw, Goin\' Home, Amazing Grace; public domain) instead of the JSB tracks (ambient-audio.service)',
    theme: 'thanksgiving',
    mode: 'auto',
  },
  'halloween-bat-clings': {
    label: 'Black vinyl bat window clings on the sliding doors of the balcony (landing/rooms/door-halloween)',
    theme: 'halloween',
    mode: 'auto',
  },
  'halloween-photo': {
    label: "The desk frame shows Robb's photo recoloured ghoulish: violet hair, pale green-grey skin, sunken eyes, green glow (artifacts/halloween/make-halloween-photo.py)",
    theme: 'halloween',
    mode: 'auto',
  },
  'halloween-boo': {
    label: 'A "BOO!" ghost window cling on the left sliding door of the balcony (landing/rooms/door-halloween)',
    theme: 'halloween',
    mode: 'auto',
  },
  'halloween-web': {
    label: 'A real dew-covered spider web with a garden spider, right side of the right window (landing/halloween)',
    theme: 'halloween',
    mode: 'auto',
  },
  'st-patricks-clings': {
    label: 'Green vinyl shamrock stickers on the office window and the balcony sliding doors (landing/shamrock-clings)',
    theme: 'st-patricks',
    mode: 'auto',
  },
  'st-patricks-music': {
    label: "Radio plays Irish tunes (US military bands: Irish Rover, Minstrel Boy, Garryowen...) instead of the JSB tracks (ambient-audio.service)",
    theme: 'st-patricks',
    mode: 'auto',
  },
  'christmas-music': {
    label: 'Radio plays classic Christmas music instead of the JSB ambient tracks (ambient-audio.service)',
    theme: 'christmas',
    mode: 'auto',
  },
} as const satisfies Record<string, SeasonalDecoration>;

export type SeasonalTag = keyof typeof SEASONAL;

/** Is the seasonal decoration `tag` showing right now? */
export function seasonalActive(tag: SeasonalTag, now: Date = new Date()): boolean {
  const d: SeasonalDecoration = SEASONAL[tag];
  if (d.mode === 'on') return true;
  if (d.mode === 'off') return false;
  const t = SEASON_THEMES.find(x => x.value === d.theme)!;
  return inWindow(d.from ?? t.from, d.to ?? t.to, now);
}

function inWindow(from: readonly [number, number], to: readonly [number, number], now: Date): boolean {
  const md = (m: number, day: number) => m * 100 + day; // comparable MMDD
  const today = md(now.getMonth() + 1, now.getDate());
  const start = md(from[0], from[1]);
  const end = md(to[0], to[1]);
  return start <= end ? today >= start && today <= end : today >= start || today <= end;
}

/** The scene picker's Season pick: a theme, 'none' (no decorations), or null
 *  = live (each decoration follows its own date window / mode). Reset to null
 *  when the picker closes, like the weather and time-of-day picks. */
/** The scene picker's saved picks (weather / time / season), kept in
 *  sessionStorage so they survive a page reload (for the tab's lifetime;
 *  a new visit starts live). Written by Landing; "Back to live" clears it. */
export const PICKS_KEY = 'rm-scene-picks';
export function savedPicks(): { weather?: string; time?: string; season?: string } {
  try { return JSON.parse(sessionStorage.getItem(PICKS_KEY) ?? '{}') ?? {}; } catch { return {}; }
}
const savedSeason = savedPicks().season;
export const seasonPick = signal<SeasonTheme | 'none' | null>(
  savedSeason === 'none' || SEASON_THEMES.some(t => t.value === savedSeason) ? (savedSeason as SeasonTheme | 'none') : null);

/** Should decoration `tag` show right now? The picker's pick wins; else the
 *  date. Reactive (reads seasonPick): call it inside a computed / template. */
export function seasonalShown(tag: SeasonalTag): boolean {
  const pick = seasonPick();
  if (SEASONAL[tag].mode === 'off') return false;          // switched off: never, picker or not
  if (pick === null) return seasonalActive(tag);
  return pick !== 'none' && SEASONAL[tag].theme === pick;
}

/** Themes that have at least one decoration (the ones worth offering). */
export function availableThemes(): readonly { value: SeasonTheme; label: string }[] {
  const used = new Set(Object.values(SEASONAL).map(d => d.theme as SeasonTheme));
  return SEASON_THEMES.filter(t => used.has(t.value));
}

/** The theme showing by date alone (the first theme with an active decoration), or 'none'. */
export function liveTheme(now: Date = new Date()): SeasonTheme | 'none' {
  for (const t of SEASON_THEMES) {
    if ((Object.keys(SEASONAL) as SeasonalTag[]).some(k => SEASONAL[k].theme === t.value && seasonalActive(k, now))) return t.value;
  }
  return 'none';
}
