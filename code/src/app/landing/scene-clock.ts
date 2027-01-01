/* ONE CLOCK for the desk's canvas layers (sky, ocean, left surf, rain).
 *
 * Asking for an animation frame is not free here: it makes the browser run a whole main-thread frame, and in every one of
 * those it goes over all the running CSS animations as well (~130 on the palms alone, ~430 in a storm). With each layer
 * polling requestAnimationFrame on its own, that happened on every refresh of the screen, 120 times a second on a fast
 * display, although the sky draws 15 times a second and the surf's loop has ~12 pictures a second.
 *
 * So a layer says when it next has something to draw, and between those moments NO frame is asked for. The palms, birds,
 * planes and boat are not affected: they are moved by the compositor, at the screen's full rate, whatever happens here. */

/** When a layer draws: `next(now)` is the time by which it wants its next frame; within `early` ms before that it joins
 *  a frame that is being made anyway for another layer. */
export interface Pace { next: (now: number) => number; early: number; }
interface Job { run: (now: number) => void; pace: Pace; due: number; asleep?: () => boolean; }
const jobs = new Set<Job>();
let timer: ReturnType<typeof setTimeout> | undefined, raf = 0;
/** The visitor looks elsewhere (rooms.ts): the desk's own layers rest. They are all on wall-clock time, so they are where they should be on waking. */
let away = false;
/** What puts a layer to rest changed: the desk is left or comes back, a sky is hidden or shown. */
export function wakeLayers(deskAway = away): void { away = deskAway; if (timer !== undefined) { clearTimeout(timer); timer = undefined; } plan(); }
/** For `asleep` of a layer on the desk (`host`: the layer): true while nobody looks that way. The same layers in the rooms' windows never rest. */
export function deskRests(host: Element): () => boolean { const desk = !host.closest('app-rooms'); return () => desk && away; }

/** A steady rate. Slow layers share one time grid (-12 .. +4 ms round each point of it), so the sky draws in the same
 *  frame as the ocean, and both in one of the rain's. Fast ones are timed from their last frame, a little early, so they
 *  never miss a frame on a 60 Hz screen. */
export function steady(fps: number): Pace {
  const ms = 1000 / fps;
  return ms < 30 ? { next: now => now + ms - 6, early: 0 } : { next: now => (Math.floor((now + 12) / ms) + 1) * ms + 4, early: 16 };
}

function plan(): void {
  if (!jobs.size || raf || timer !== undefined) return;
  let due = Infinity;
  for (const j of jobs) if (!j.asleep?.()) due = Math.min(due, j.due);
  if (due === Infinity) return;                   // (all at rest: no frame is asked for until wakeLayers)
  // (woken just before it is due, no earlier: on a 120 Hz screen a frame asked for sooner comes too soon and is wasted)
  const wait = due - performance.now() - 1;
  if (wait > 2) timer = setTimeout(() => { timer = undefined; raf = requestAnimationFrame(tick); }, wait);
  else raf = requestAnimationFrame(tick);
}
function tick(now: number): void {
  raf = 0;
  try {
    for (const j of [...jobs]) {
      if (now < j.due - j.pace.early || !jobs.has(j) || j.asleep?.()) continue;
      j.due = j.pace.next(now);                 // (set first: a layer that throws keeps its place and does not stop the others)
      j.run(now);
    }
  } finally { plan(); }
}

/** Call `run` in an animation frame, first at the next one, then whenever its pace says (asked before each run).
 *  `asleep`: while it says so the layer is not drawn at all. Returns a function that stops it. */
export function onTick(run: (now: number) => void, pace: Pace, asleep?: () => boolean): () => void {
  const job: Job = { run, pace, due: 0, asleep };
  jobs.add(job);
  if (timer !== undefined) { clearTimeout(timer); timer = undefined; }
  plan();
  return () => { jobs.delete(job); };
}

/** An easing step of `k` per frame at 60 frames a second, for `sec` seconds: the same pace at any frame rate. */
export const easeStep = (k: number, sec: number): number => 1 - Math.pow(1 - k, sec * 60);

/** Every refresh of the screen, for as long as something needs it. */
export const FULL: Pace = { next: () => 0, early: 0 };
