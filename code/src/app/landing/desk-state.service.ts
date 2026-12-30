import { Injectable, signal } from '@angular/core';

/** The black birds' flight for every window (desk px / % as in landing.ts): when it began, who flies, from where. */
export interface BirdFlight { started: number; actives: readonly boolean[]; starts: readonly { x: number; y: number }[]; }
/** How the path is carried on beyond the desk's two edges: it begins this much of the desk's own stretch earlier (out past
 *  the right edge, in the window beside the desk) and ends this much later. Same speed, same line. */
export const BIRDS_BEFORE = 0.32, BIRDS_AFTER = 0.2, BIRDS_MS = 40_000 * (1 + BIRDS_BEFORE + BIRDS_AFTER);
/** Where each bird's path ends on the desk (cqw, cqh), leader first. */
export const BIRD_ENDS = [{ x: 29.9, y: 40.4 }, { x: 29, y: 38.6 }, { x: 27, y: 37.5 }] as const;
export function birdPath(i: number, s: { x: number; y: number }): [{ x: number; y: number }, { x: number; y: number }] {
  const e = BIRD_ENDS[i], dx = s.x - e.x, dy = s.y - e.y;
  return [{ x: s.x + dx * BIRDS_BEFORE, y: s.y + dy * BIRDS_BEFORE }, { x: e.x - dx * BIRDS_AFTER, y: e.y - dy * BIRDS_AFTER }];
}

/**
 * Holds Landing-component state that should survive route navigations
 * (visiting Resume / Music / etc. and coming back). `providedIn: 'root'`
 * means a single instance lives for the lifetime of the tab.
 *
 * - Monitor: codeBuffer (rendered text) + codeCursor (position in source)
 *   so the typewriter picks up where it left off.
 * - Birds: timestamps for the in-flight pass and the next scheduled
 *   pass, so the CSS animation can be resumed mid-cycle (via negative
 *   animation-delay) or the 90-120s wait timer can be honored across
 *   the round-trip.
 */
@Injectable({ providedIn: 'root' })
export class DeskStateService {
  readonly birds = signal<BirdFlight | null>(null);
  /** Typewriter buffer (visible text in the monitor). */
  codeBuffer = '';
  /** Position in codeSource where the next char will be appended. */
  codeCursor = 0;

  /** Wall-clock ms when the current bird flight started. Cleared on end. */
  flightStartedAt?: number;
  /** Wall-clock ms when the NEXT scheduled flight should begin. */
  nextFlightAt?: number;

  /** Wall-clock ms when the next iPhone notification should fire. */
  nextNotificationAt?: number;

  /** The app open on the iPhone (its place in the row; undefined = home screen) and when that changes next. */
  phoneApp?: number;
  phoneAppAt?: number;

  /** True once the initial all-three-bird flight has fired this tab session. */
  firstFlightDone = false;
  /** Per-bird active flag for the current/most-recent flight (leader,
   *  companion, companion-2). Persists so a mid-flight remount keeps
   *  the right subset visible. */
  birdActives: [boolean, boolean, boolean] = [true, true, true];
  /** Per-bird start position (cqw, cqh) for the current/most-recent flight. */
  birdStarts: [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }] = [
    { x: 100, y: 35 },
    { x: 101.2, y: 33.2 },
    { x: 103, y: 31 },
  ];
}
