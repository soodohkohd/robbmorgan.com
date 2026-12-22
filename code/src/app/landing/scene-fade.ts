/**
 * A change of scene, on ONE clock, in two steps (Robb, Dec 22 2026).
 *
 * The desk is a stack of layers, several of which hold their OWN picture
 * of the scene (sky canvas, ocean canvas, left surf, palm clean plate). For
 * a change of time of day to look like one thing, every one of them has to
 * be the same blend of old and new in every frame that reaches the screen.
 * What went wrong before, in the order it was found:
 *  - each layer faded on its own CSS transition, started whenever its own
 *    pictures arrived: bands along the horizon (sky, low-sky strip and
 *    water at three different points of the dissolve);
 *  - giving the late ones a negative delay fixed a frame or two of lag, but
 *    on a slow or busy machine they were up to a SECOND behind: the scene
 *    had changed and the old sea, surf and sky stood in it as blocks, then
 *    jumped (Robb's video; reproduced with a 4x CPU throttle);
 *  - and the root of that: the scene images' opacity transition runs on
 *    the browser's COMPOSITOR, which keeps going while the main thread is
 *    busy swapping the canvases. So the picture dissolved on time and
 *    everything painted by script waited.
 *
 * Now:
 *  1. PREPARE. Landing names the time that is coming (`[next]` on the
 *     layers). Each gets that time's pictures ready out of sight (loaded,
 *     decoded) and reports here. Nothing on screen changes. Landing waits
 *     for every mounted layer (or a time limit).
 *  2. CHANGE. Landing flips the scene; the layers swap at once from what
 *     they hold. Then ONE clock here runs the dissolve: every animation
 *     frame it works out how far the change has got and tells everyone,
 *     in the same frame, before it is painted: Landing sets the two scene
 *     images' and the two plates' opacity (by script, not a transition),
 *     the sky and the ocean fade their old snapshot by the same amount,
 *     the surf mixes its two loops by it, the hour's light follows. The
 *     clock starts with the first frame AFTER the swap's work is done, so
 *     a slow machine gets a later, but whole, dissolve.
 */
export const SCENE_FADE_MS = 700;

/* ---------- step 1: prepare ---------- */
const mounted = new Set<string>();
const prepared = new Map<string, string>();          // layer -> the time it has ready
let waiting: (() => void)[] = [];
const poke = () => { const w = waiting; waiting = []; w.forEach(f => f()); };
/** A layer that takes part (call when it starts working; `unmountLayer` when it goes). */
export function mountLayer(name: string): void { mounted.add(name); }
export function unmountLayer(name: string): void { mounted.delete(name); prepared.delete(name); poke(); }
/** `name` has `time`'s pictures in hand and can swap to it at once. */
export function layerReady(name: string, time: string): void { prepared.set(name, time); poke(); }
/** Resolves when every mounted layer is ready for `time`, or after `ms`. */
export function layersReady(time: string, ms: number): Promise<void> {
  return new Promise(done => {
    let over = false;
    const finish = () => { if (!over) { over = true; done(); } };
    const check = () => {
      if (over) return;
      if ([...mounted].every(n => prepared.get(n) === time)) finish(); else waiting.push(check);
    };
    setTimeout(finish, ms);
    check();
  });
}

/* ---------- step 2: the one dissolve ---------- */
const state = { from: '', to: '', e: 1, x: 1, running: false };
const subs = new Set<() => void>();
let raf = 0;
const tell = () => { for (const f of [...subs]) f(); };

/** `--ease-soft`, cubic-bezier(0.2, 0.7, 0.2, 1): y for x (bisection on the curve's parameter). */
function easeSoft(x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bx = (s: number) => 3 * (1 - s) * (1 - s) * s * 0.2 + 3 * (1 - s) * s * s * 0.2 + s * s * s;
  const by = (s: number) => 3 * (1 - s) * (1 - s) * s * 0.7 + 3 * (1 - s) * s * s * 1 + s * s * s;
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (bx(mid) < x) lo = mid; else hi = mid; }
  return by((lo + hi) / 2);
}

/** Called every frame of a dissolve (and once at its start and end), before the frame is painted. */
export function onSceneMix(f: () => void): () => void { subs.add(f); return () => subs.delete(f); }
/** How far the dissolve's clock has run, 0..1, before easing (for CSS transitions that are stepped by hand). */
export function sceneProgress(): number { return state.running ? state.x : 1; }
/** Is a dissolve running? */
export function sceneDissolving(): boolean { return state.running; }
/** How much of the view is the picture of `time` right now, 0..1. (1 when no dissolve is running.) */
export function sceneShare(time: string): number {
  if (!state.running) return 1;
  return time === state.to ? state.e : time === state.from ? 1 - state.e : 0;
}
/** Start the dissolve from `from`'s picture to `to`'s. Everyone is told at once (share 0), then every frame. */
export function startSceneDissolve(from: string, to: string, done?: () => void): void {
  cancelAnimationFrame(raf);
  state.from = from; state.to = to; state.e = 0; state.x = 0; state.running = true;
  tell();
  // The clock counts FRAMES' time, at most 50 ms a frame: it starts with the first frame after the swap's work, and
  // a stall after that (a slow machine painting the new layers for the first time) does not skip the dissolve; it
  // is simply later, and whole. (On wall-clock time a 700 ms stall turned the dissolve into one jump.)
  let last = 0, x = 0;
  const tick = (now: number) => {
    if (last) x += Math.min(50, now - last) / SCENE_FADE_MS;
    last = now;
    if (x >= 1) { state.e = 1; state.x = 1; state.running = false; tell(); done?.(); return; }
    state.e = easeSoft(x); state.x = x;
    tell();
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
}

/** Fade `el` (a snapshot of a layer's OLD picture, lying over its new one) out exactly as the scene's old picture
 *  goes: its opacity is set, on the dissolve's own clock, to how much of the view is still not `newTime`'s picture.
 *  Returns a function that stops it. */
export function followScene(el: HTMLElement, newTime: string, done?: () => void): () => void {
  el.style.transition = 'none';
  el.style.opacity = '1';
  let over = false, started = false;
  const end = () => { if (over) return; over = true; off(); clearTimeout(limit); el.style.opacity = '0'; done?.(); };
  const off = onSceneMix(() => {
    if (state.running) started = true;
    if (!started) return;
    const share = sceneShare(newTime);
    if (!state.running || share >= 0.999) end(); else el.style.opacity = String(1 - share);
  });
  const limit = setTimeout(end, 4000);               // (no dissolve came: let go)
  return () => { over = true; off(); clearTimeout(limit); };
}
