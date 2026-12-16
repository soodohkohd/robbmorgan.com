/**
 * Seasonal decorations registry — the ONE switchboard for every seasonal /
 * holiday touch on the site. Each decoration has a short TAG (the key below)
 * so it can be toggled by name ("disable christmas-lights").
 *
 * mode:
 *   'auto' — shown only inside its date window (visitor's local date)
 *   'on'   — forced on, regardless of date
 *   'off'  — forced off, regardless of date
 * Windows are inclusive [month, day] pairs and may wrap the new year
 * (e.g. Dec 1 -> Jan 6).
 *
 * Adding a new seasonal thing: add an entry here, gate the component with
 * `seasonalActive('<tag>')`, and list it in CLAUDE.md "Seasonal decorations".
 */
export type SeasonalMode = 'auto' | 'on' | 'off';

export interface SeasonalDecoration {
  /** What it is, for humans. */
  readonly label: string;
  readonly mode: SeasonalMode;
  /** Inclusive window start, [month 1-12, day]. */
  readonly from: readonly [number, number];
  /** Inclusive window end, [month 1-12, day]. May be earlier than `from` (wraps the year). */
  readonly to: readonly [number, number];
}

export const SEASONAL = {
  'christmas-lights': {
    label: 'Christmas lights strung around the desk monitor (landing/holiday-lights)',
    mode: 'auto',
    from: [12, 1],
    to: [1, 6],
  },
  'palm-lights': {
    label: 'Warm-white lights spiral-wrapped up the 3 tall palm trunks, night scene only (landing/palm-lights)',
    mode: 'auto',
    from: [12, 1],
    to: [1, 6],
  },
  'christmas-music': {
    label: 'Radio plays classic Christmas music instead of the JSB ambient tracks (ambient-audio.service)',
    mode: 'auto',
    from: [12, 1],
    to: [12, 26],
  },
} as const satisfies Record<string, SeasonalDecoration>;

export type SeasonalTag = keyof typeof SEASONAL;

/** Is the seasonal decoration `tag` showing right now? */
export function seasonalActive(tag: SeasonalTag, now: Date = new Date()): boolean {
  const d: SeasonalDecoration = SEASONAL[tag];
  if (d.mode === 'on') return true;
  if (d.mode === 'off') return false;
  const md = (m: number, day: number) => m * 100 + day; // comparable MMDD
  const today = md(now.getMonth() + 1, now.getDate());
  const start = md(d.from[0], d.from[1]);
  const end = md(d.to[0], d.to[1]);
  return start <= end ? today >= start && today <= end : today >= start || today <= end;
}
