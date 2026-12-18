import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, input,
  isDevMode, signal, viewChild,
} from '@angular/core';

import { Analytics } from '../../analytics.service';

/**
 * A seagull visits the windowsill OUTSIDE the right window. Everything on
 * screen is REAL video of a real gull (Pixabay, free license; sprites from
 * artifacts/make-seagull-video.py, sources in artifacts/seagull/SOURCES.md).
 *
 *  1. It drops in from above the window, straight down toward the sill (no
 *     sideways glide), facing you with legs down: slow wingbeats on the way
 *     down, rapid beats for the landing flare.
 *  2. It flaps on down past the desk edge onto the sill (lower than the
 *     desk), out of sight, then pops its head up between the books and mug.
 *  3. It idles: preening (head down), looking at you, turning to either side.
 *  4. TAP THE GLASS (any pane; a knock sound): it hops and looks toward the
 *     tap: turns to that side, or looks at you / up if the tap is in front of
 *     or above it. Two quick taps: it jumps up and flies away from you
 *     (the real take-off: rapid beats, then it banks away showing its back).
 *  5. Untapped, it leaves the same way after 90 s.
 *
 * Schedule: first visit 10-21 s after load; next one 1-3 min after it leaves.
 * Not at night (gulls roost); the glass still knocks.
 *
 * Occlusion: #gull-mask (scene px) shows it only through the window glass;
 * the monitor, frames, books, mug and desk are in front of it.
 * Coordinates: translate() in cqw (.scene is container-type: inline-size);
 * 1 scene px = 100/1670 cqw.
 */

type Phase = 'away' | 'flying' | 'perched';
type Pose = 'preen' | 'cam' | 'side' | 'turn';
type Side = 'l' | 'r';

const PX = 100 / 1670;
const at = (x: number, y: number, s = 1) =>
  `translate(${(x * PX).toFixed(3)}cqw, ${(y * PX).toFixed(3)}cqw) scale(${s})`;

/** Perched: x = the head (in the gap between books ~1468 and mug ~1499);
 *  y = the FEET on the sill. UP shows head + neck over the desk edge (~507);
 *  DOWN is out of sight below it. */
const PERCH_X = 1484;
const UP_Y = 593;
const DOWN_Y = 705;
/** Flying: anchor = the body. Touchdown + the drop behind the desk. */
const LAND = { x: 1478, y: 470 };
/** Arrival ends here: body low enough that even raised wingtips are below the desk edge. */
const BELOW_Y = 820;
/** Take-off starts with the body here (the standing bird's body, behind the desk edge). */
const LIFT_Y = 500;

const FIRST_MS: [number, number] = [10_000, 21_000];
const AGAIN_MS: [number, number] = [60_000, 180_000];
const STAY_MS = 90_000;
const DOUBLE_TAP_MS = 550;

/** Module scope: survives desk -> page -> desk round trips. */
let nextVisitAt = 0;

const rand = ([lo, hi]: [number, number]) => lo + Math.random() * (hi - lo);
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
/** Wait until a swapped sprite has rendered (zoneless CD runs next frame). */
const rendered = () => new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r())));

@Component({
  selector: 'app-seagull',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './seagull.html',
  styleUrl: './seagull.scss',
  host: { '[attr.data-time]': 'time()' },
})
export class Seagull {
  private analytics = inject(Analytics);
  readonly time = input<string>('afternoon');

  readonly phase = signal<Phase>('away');
  readonly pose = signal<Pose>('preen');
  /** Which way it faces (sprites face right; 'l' is mirrored). */
  readonly facing = signal<Side>('r');
  /** Head lift toward a tap above it, degrees. */
  readonly lift = signal(0);
  /** Flying sprite: slow descent loop, rapid flare loop, or the take-off. */
  readonly wing = signal<'slow' | 'fast' | 'flare' | 'takeoff'>('slow');
  readonly fading = signal(false);
  readonly base = signal(at(PERCH_X, DOWN_Y));
  /** Cache-buster so one-shot animations restart from frame 1. */
  readonly n = signal(0);

  private bird = viewChild<ElementRef<HTMLElement>>('bird');
  private timers: ReturnType<typeof setTimeout>[] = [];
  private idleTimer?: ReturnType<typeof setTimeout>;
  private anim?: Animation;
  private destroyed = false;
  private leaving = false;
  private y = DOWN_Y;
  private lastTap = 0;
  private audio?: AudioContext;

  constructor() {
    for (const f of ['hover', 'hover-slow', 'hover-flare', 'takeoff', 'preen', 'cam', 'turn-r', 'side-r']) {
      new Image().src = `/seagull/${f}.webp`;             // warm the cache
    }
    const now = Date.now();
    if (isDevMode() && new URLSearchParams(location.search).has('gull')) nextVisitAt = now + 1500;
    else if (!nextVisitAt) nextVisitAt = now + rand(FIRST_MS);
    this.later(Math.max(0, nextVisitAt - now), () => this.visit());
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.timers.forEach(clearTimeout);
      clearTimeout(this.idleTimer);
      this.anim?.cancel();
      void this.audio?.close();
      if (nextVisitAt <= Date.now()) nextVisitAt = Date.now() + rand(AGAIN_MS);
    });
  }

  /** Sprite URL for the current pose / wing state. */
  src(): string {
    if (this.phase() === 'flying') {
      const w = this.wing();
      return w === 'takeoff' ? `/seagull/takeoff.webp?n=${this.n()}` : w === 'flare' ? '/seagull/hover-flare.webp' : w === 'fast' ? '/seagull/hover.webp' : '/seagull/hover-slow.webp';
    }
    const p = this.pose();
    return p === 'turn' ? `/seagull/turn-r.webp?n=${this.n()}` : p === 'side' ? '/seagull/side-r.webp' : `/seagull/${p}.webp`;
  }

  private later(ms: number, fn: () => void): ReturnType<typeof setTimeout> {
    const t = setTimeout(() => { if (!this.destroyed) fn(); }, ms);
    this.timers.push(t);
    return t;
  }

  private run(frames: Keyframe[], ms: number, easing: string): Promise<void> {
    const el = this.bird()?.nativeElement;
    if (!el) return Promise.resolve();
    this.anim?.cancel();
    this.anim = el.animate(frames, { duration: ms, easing, fill: 'forwards' });
    return this.anim.finished.then(() => undefined, () => undefined);
  }

  /* ---------- arrive ---------- */

  private async visit(): Promise<void> {
    if (this.time() === 'night' || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.scheduleNext();
      return;
    }
    this.leaving = false;
    this.lift.set(0);
    this.fading.set(false);
    this.facing.set(Math.random() < 0.5 ? 'l' : 'r');
    this.wing.set('slow');
    this.base.set(at(LAND.x, -330));
    this.phase.set('flying');
    await rendered();
    // straight down from above the window, unhurried beats...
    this.later(2300, () => this.wing.set('fast'));     // ...then faster for the flare
    this.later(3600, () => this.wing.set('flare'));    // ...fastest just before touchdown
    await this.run([
      { transform: at(LAND.x, -330), offset: 0 },
      { transform: at(LAND.x + 6, 150), offset: 0.55 },
      { transform: at(LAND.x, 380), offset: 0.82 },
      { transform: at(LAND.x, LAND.y), offset: 1 },
    ], 4200, 'cubic-bezier(0.3, 0.1, 0.4, 1)');
    if (this.destroyed) return;
    this.wing.set('flare');       // beating hardest right before touchdown
    // ...and keeps flapping down past the desk edge onto the sill, out of
    // sight (the wingtips clear the edge too)
    await this.run([{ transform: at(LAND.x, LAND.y) }, { transform: at(LAND.x, BELOW_Y) }], 650, 'cubic-bezier(0.4, 0, 0.9, 0.7)');
    if (this.destroyed) return;

    // on the sill: a beat, then the head pops up
    this.anim?.cancel();          // drop the flight's held end position
    this.pose.set(pick<Pose>(['cam', 'side']));
    this.base.set(at(PERCH_X, DOWN_Y));
    this.phase.set('perched');
    await rendered();
    this.later(700, async () => {
      await this.run([{ transform: at(PERCH_X, DOWN_Y) }, { transform: at(PERCH_X, UP_Y - 6), offset: 0.75 }, { transform: at(PERCH_X, UP_Y) }],
        600, 'cubic-bezier(0.2, 0.7, 0.3, 1)');
      if (this.destroyed) return;
      this.y = UP_Y;
      this.base.set(at(PERCH_X, UP_Y));
      this.idle();
    });
    this.later(STAY_MS, () => this.leave());
  }

  private hop(px = 16): Promise<void> {
    return this.run([
      { transform: at(PERCH_X, UP_Y) },
      { transform: at(PERCH_X, UP_Y - px), offset: 0.4 },
      { transform: at(PERCH_X, UP_Y) },
    ], 300, 'cubic-bezier(0.3, 0, 0.4, 1)');
  }

  /* ---------- idle ---------- */

  private idle(): void {
    clearTimeout(this.idleTimer);
    if (this.phase() !== 'perched' || this.leaving) return;
    this.lift.set(0);
    const r = Math.random();
    if (r < 0.3) this.pose.set('preen');
    else if (r < 0.55) this.pose.set('cam');
    else this.look(pick<Side>(['l', 'r']));
    this.idleTimer = this.later(rand([2800, 6500]), () => this.idle());
  }

  /** Face a side; from facing you it plays the real head-turn first. */
  private look(side: Side): void {
    const p = this.pose();
    if (p === 'side' && this.facing() === side) return;
    this.facing.set(side);
    if (p === 'cam') {
      this.n.update(v => v + 1);
      this.pose.set('turn');
      this.later(500, () => { if (this.pose() === 'turn') this.pose.set('side'); });
    } else {
      this.pose.set('side');
    }
  }

  /* ---------- leave: jump up and fly away from you ---------- */

  private async leave(): Promise<void> {
    if (this.phase() !== 'perched' || this.leaving) return;
    this.leaving = true;
    clearTimeout(this.idleTimer);
    // crouch, then spring up into the real take-off clip
    await this.run([{ transform: at(PERCH_X, this.y) }, { transform: at(PERCH_X, this.y + 18) }], 140, 'ease-in');
    if (this.destroyed) return;
    this.n.update(v => v + 1);
    this.wing.set('takeoff');
    this.fading.set(false);
    // the clip's bird faces left; mirror it when the gull was facing right
    this.facing.set(this.facing() === 'r' ? 'l' : 'r');
    this.base.set(at(LAND.x, LIFT_Y));
    this.phase.set('flying');
    await rendered();
    // fast, full real strokes (wings top to bottom) all the way out
    // up, and away: it shrinks into the distance as it climbs out of the window
    await this.run([
      { transform: at(LAND.x, LIFT_Y, 1), offset: 0 },
      { transform: at(LAND.x - 10, 390, 0.8), offset: 0.22 },
      { transform: at(LAND.x - 35, 230, 0.5), offset: 0.55 },
      { transform: at(LAND.x - 55, 90, 0.3), offset: 0.8 },
      { transform: at(LAND.x - 70, -60, 0.15), offset: 1 },
    ], 2300, 'cubic-bezier(0.3, 0, 0.75, 1)');
    if (this.destroyed) return;
    this.phase.set('away');
    this.scheduleNext();
  }

  private scheduleNext(): void {
    nextVisitAt = Date.now() + rand(AGAIN_MS);
    this.later(nextVisitAt - Date.now(), () => this.visit());
  }

  /* ---------- tapping on the glass ---------- */

  tapGlass(ev: PointerEvent): void {
    this.knock();
    const now = Date.now();
    const double = now - this.lastTap < DOUBLE_TAP_MS;
    this.lastTap = double ? 0 : now;
    if (this.phase() !== 'perched' || this.leaving || this.y !== UP_Y) return;
    if (double) {
      this.analytics.track('seagull_scared', {});
      void this.leave();
      return;
    }
    // where was the tap, relative to its head (scene px)?
    const scene = (ev.currentTarget as HTMLElement).closest('.scene')?.getBoundingClientRect();
    if (!scene) return;
    const tx = (ev.clientX - scene.left) / scene.width * 1670;
    const ty = (ev.clientY - scene.top) / scene.height * 941;
    const dx = tx - PERCH_X;
    const dy = ty - 440;
    clearTimeout(this.idleTimer);
    // startled hop, and it turns to look toward the knock
    void this.hop(this.pose() === 'preen' ? 22 : 14);
    if (Math.abs(dx) < 140) this.pose.set('cam');                 // right in front: at you
    else this.look(dx < 0 ? 'l' : 'r');
    // a tap well above it: it looks up
    this.lift.set(dy < -90 ? Math.min(16, -dy / 18) : 0);
    this.idleTimer = this.later(rand([3500, 6000]), () => this.idle());
  }

  /** A knuckle knock on window glass, synthesized: a low thud, a short
   *  bright click, and a faint glassy ring. */
  private knock(): void {
    try {
      this.audio ??= new AudioContext();
      const ctx = this.audio;
      if (ctx.state === 'suspended') void ctx.resume();
      const t = ctx.currentTime + 0.005;
      const out = ctx.createGain();
      out.gain.value = 0.55;
      out.connect(ctx.destination);

      const thud = ctx.createOscillator();
      const tg = ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(190, t);
      thud.frequency.exponentialRampToValueAtTime(85, t + 0.07);
      tg.gain.setValueAtTime(0.9, t);
      tg.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      thud.connect(tg).connect(out);
      thud.start(t); thud.stop(t + 0.1);

      const len = Math.floor(ctx.sampleRate * 0.012);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const click = ctx.createBufferSource();
      click.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 1.2;
      const cg = ctx.createGain();
      cg.gain.value = 0.7;
      click.connect(bp).connect(cg).connect(out);
      click.start(t);

      for (const [f, g] of [[1730, 0.05], [2890, 0.03]] as const) {
        const o = ctx.createOscillator();
        const og = ctx.createGain();
        o.frequency.value = f;
        og.gain.setValueAtTime(g, t);
        og.gain.exponentialRampToValueAtTime(0.0005, t + 0.18);
        o.connect(og).connect(out);
        o.start(t); o.stop(t + 0.2);
      }
    } catch { /* no audio: the tap still works */ }
  }
}
