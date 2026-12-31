import {
  ChangeDetectionStrategy, Component, DestroyRef, effect, ElementRef, inject, input,
  isDevMode, signal, untracked, viewChild,
} from '@angular/core';

import { Analytics } from '../../analytics.service';
import { FULL, onTick } from '../scene-clock';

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
 * Visits at night too, darkened and cooled to the moonlight (seagull.scss).
 *
 * Occlusion: #gull-mask (scene px) shows it only through the window glass;
 * the monitor, frames, books, mug and desk are in front of it.
 * Coordinates: translate() in cqw (.scene is container-type: inline-size);
 * 1 scene px = 100/1670 cqw.
 */

type Phase = 'away' | 'flying' | 'perched';
type Side = 'l' | 'r';

const PX = 100 / 1670;
const at = (x: number, y: number, s = 1) =>
  `translate(${(x * PX).toFixed(3)}cqw, ${(y * PX).toFixed(3)}cqw) scale(${s})`;

/** Perched: x = the head; y = the FEET on the sill. UP shows head + neck
 *  over the desk edge (~507); DOWN is out of sight below it.
 *  Each visit lands at a random spot along the sill (head x, scene px)
 *  anywhere from the monitor to the mug, except right behind the leaning
 *  mullion (~1376-1426). Always the same height: the sill is level, so
 *  behind the books or the mug it is partly (or fully) hidden by them.
 *  (Standing taller behind them was tried and looked wrong.) */
const PERCH_SPOTS: [number, number][] = [[1092, 1368], [1434, 1600]];
const PERCH_X = 1484;
const UP_Y = 593;
const DOWN_Y = 730;   // head top ~26 px below the desk edge: fully hidden
/** Flying: anchor = the body. Touchdown + the drop behind the desk. */
/** Body is this far left of the head when it touches down. */
const LAND_DX = -6;
const LAND = { y: 470 };
/** Touchdown ends here: body low enough that even raised wingtips are
 *  below the desk edge (~507). Reached SLOWLY (see visit): a fast plunge
 *  looked like it fell, and fading it out looked like it dissolved. */
const SETTLE_Y = 658;   // the flying head (~113 px above the body at 1.2x) ends exactly where the
                        // sitting head starts (y ~545, just below the sill): one swaps for the other
/** Take-off starts with the body here (the standing bird's body, behind the desk edge). */
const LIFT_Y = 500;

const FIRST_MS: [number, number] = [10_000, 21_000];
const AGAIN_MS: [number, number] = [60_000, 180_000];
const STAY_MS = 90_000;
const DOUBLE_TAP_MS = 550;

/** Module scope: survives desk -> page -> desk round trips. */
let nextVisitAt = 0;
/** Set while a bird sits on the sill: where, and when it will leave. Coming
 *  back to the desk before then finds it still there; after it, it's gone. */
let perched: { px: number; leaveAt: number; facing: Side } | null = null;
/** Set while a bird is flying IN: enough to pick the same approach up again
 *  part-way (or, if it has landed meanwhile, to find it on the sill). */
let arriving: { px: number; dx: number; travel: Side; startedAt: number } | null = null;
/** The approach, then the drop onto the sill, then the pop-up (ms). */
const GLIDE_MS = 6270;
const DROP_MS = 520;
const POP_MS = 380;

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
  /** A storm outside: the dove does NOT come out in one (Robb's rule). No
   *  visits start; one already on the sill when it breaks flies off. */
  readonly storm = input(false);

  readonly phase = signal<Phase>('away');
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
  /** This visit's perch (head x) and touchdown (body x). */
  private px = PERCH_X;
  private lx = PERCH_X + LAND_DX;
  private lastTap = 0;
  private audio?: AudioContext;

  constructor() {
    const now = Date.now();
    if (arriving && now - arriving.startedAt >= GLIDE_MS + DROP_MS) {
      // it landed while we were on another page: it's sitting there now
      const landed = arriving.startedAt + GLIDE_MS + DROP_MS + POP_MS;
      perched = { px: arriving.px, leaveAt: landed + STAY_MS, facing: arriving.travel };
      arriving = null;
    }
    if (arriving) {
      void this.land(arriving, now - arriving.startedAt);   // still on its way in
    } else if (perched && perched.leaveAt > now) {
      void this.resume(perched.px, perched.leaveAt, perched.facing);   // still on the sill
    } else {
      if (perched) {                                    // it left while we were away
        nextVisitAt = Math.max(nextVisitAt, perched.leaveAt + rand(AGAIN_MS));
        perched = null;
      }
      if (isDevMode() && new URLSearchParams(location.search).has('gull')) nextVisitAt = now + 1500;
      else if (!nextVisitAt) nextVisitAt = now + rand(FIRST_MS);
      this.later(Math.max(0, nextVisitAt - now), () => this.visit());
      // its pictures (1.2 MB), in hand well before it comes, but never in the way of the desk's own loading
      this.later(Math.max(4000, Math.min(20000, nextVisitAt - now - 12000)), () => {
        if (matchMedia('(max-width: 759px)').matches) return;      // (phones have the cards, no windowsill)
        for (const f of ['hover', 'hover-slow', 'hover-flare', 'takeoff', 'perched']) new Image().src = `/seagull/${f}.webp`;
      });
    }
    // IN THE AIR the page runs at the screen's full rate. The wingbeats are animated pictures of ~90 frames a second, and
    // the browser moves those on in step with the page's own frames: with the canvas layers on their slower clock
    // (scene-clock.ts) a third of the wing pictures were skipped, unevenly, and the take-off looked wrong (Robb).
    // (the opacity change, far too small to see, is what makes each of those frames count: an empty one is thrown away)
    effect(onCleanup => {
      if (this.phase() !== 'flying') return;
      let odd = false;
      onCleanup(onTick(() => {
        const el = this.bird()?.nativeElement;
        if (el) el.style.opacity = (odd = !odd) ? '0.9999' : '1';
      }, FULL));
    });
    // the storm breaks while it sits there: off it goes
    effect(() => {
      if (!this.storm()) return;
      untracked(() => { if (this.phase() === 'perched' && this.y === UP_Y) void this.leave(); });
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.timers.forEach(clearTimeout);
      clearTimeout(this.idleTimer);
      this.anim?.cancel();
      void this.audio?.close();
      if (!perched && !arriving && nextVisitAt <= Date.now()) nextVisitAt = Date.now() + rand(AGAIN_MS);
    });
  }

  /** Back on the desk while the bird is still perched: it's right there. */
  private async resume(px: number, leaveAt: number, facing: Side): Promise<void> {
    this.px = px;
    this.lx = px + LAND_DX;
    this.facing.set(facing);                             // the way it was sitting
    this.y = UP_Y;
    this.base.set(at(px, UP_Y));
    this.phase.set('perched');
    await rendered();
    if (this.destroyed) return;
    this.idle();
    this.later(this.storm() ? 700 : leaveAt - Date.now(), () => this.leave());   // not in a storm
  }

  /** Sprite URL for the current pose / wing state. */
  src(): string {
    if (this.phase() === 'flying') {
      const w = this.wing();
      return w === 'takeoff' ? `/seagull/takeoff.webp?n=${this.n()}` : w === 'flare' ? '/seagull/hover-flare.webp' : w === 'fast' ? '/seagull/hover.webp' : '/seagull/hover-slow.webp';
    }
    return '/seagull/perched.webp';   // ONE continuous real clip, looped seamlessly
  }

  private later(ms: number, fn: () => void): ReturnType<typeof setTimeout> {
    const t = setTimeout(() => { if (!this.destroyed) fn(); }, ms);
    this.timers.push(t);
    return t;
  }

  private run(frames: Keyframe[], ms: number, easing: string, from = 0): Promise<void> {
    const el = this.bird()?.nativeElement;
    if (!el) return Promise.resolve();
    this.anim?.cancel();
    this.anim = el.animate(frames, { duration: ms, easing, fill: 'forwards' });
    if (from > 0) this.anim.currentTime = Math.min(from, ms);   // picked up part-way
    return this.anim.finished.then(() => undefined, () => undefined);
  }

  /* ---------- arrive ---------- */

  private async visit(): Promise<void> {
    if (this.storm() || matchMedia('(prefers-reduced-motion: reduce)').matches) {   // it stays away in a storm
      this.scheduleNext();
      return;
    }
    this.leaving = false;
    this.lift.set(0);
    this.fading.set(false);
    // dev only: ?gull=1500 forces the perch spot (head x, scene px)
    const forced = isDevMode() ? Number(new URLSearchParams(location.search).get('gull')) : 0;
    const px = forced > 0 ? forced : Math.round(rand(pick(PERCH_SPOTS)));
    // the dove comes in from up and off to one side, far away (small), on a
    // slant toward the window, growing as it gets closer; from the side with
    // more room (randomly when the perch is in the middle)
    const side = px < 1300 ? 1 : px > 1480 ? -1 : (Math.random() < 0.5 ? -1 : 1);
    const dx = side * rand([200, 320]);
    // it LOOKS where it's going: side > 0 = starts on the right, flies LEFT.
    // The dove as filmed turns its head to ITS right (our right); '.fly'
    // mirrors it unless facing is 'l', so flying left needs 'r' here.
    const travel: Side = side > 0 ? 'l' : 'r';
    arriving = { px, dx, travel, startedAt: Date.now() };
    await this.land(arriving, 0);
  }

  /** The flight in, from `elapsed` ms into it (0 = a fresh visit; more when
   *  we come back to the desk while it is still on its way). */
  private async land(a: NonNullable<typeof arriving>, elapsed: number): Promise<void> {
    const { dx, travel } = a;
    this.leaving = false;
    this.lift.set(0);
    this.fading.set(false);
    this.px = a.px;
    this.lx = a.px + LAND_DX;
    this.wing.set(elapsed < 2100 ? 'slow' : elapsed < 3800 ? 'fast' : 'flare');
    this.facing.set(travel === 'l' ? 'r' : 'l');
    const start = at(this.lx + 1.9 * dx, -220, 0.3);
    this.base.set(start);
    this.phase.set('flying');
    await rendered();
    if (this.destroyed) return;
    elapsed = Date.now() - a.startedAt;
    if (elapsed < 2100) this.later(2100 - elapsed, () => this.wing.set('fast'));    // about a third in: faster beats
    if (elapsed < 3800) this.later(3800 - elapsed, () => this.wing.set('flare'));   // fastest from the braking on
    // a diagonal glide in, growing; it BRAKES just short of the sill, pulls
    // back and up a little, hovers a beat, then comes in toward the window
    // and down onto the sill (still angling, still growing), beating hard
    // the whole time, until the touchdown below takes over.
    if (elapsed < GLIDE_MS) await this.run([
      { transform: start, offset: 0.0, easing: 'cubic-bezier(0.3, 0.15, 0.6, 0.9)' },
      { transform: at(this.lx + 1.4 * dx, 150, 0.62), offset: 0.358, easing: 'linear' },
      { transform: at(this.lx + 1.05 * dx, 360, 0.98), offset: 0.559, easing: 'cubic-bezier(0.2, 0.5, 0.4, 1)' },
      { transform: at(this.lx + 0.85 * dx, 440, 1.08), offset: 0.67, easing: 'ease-in-out' },    // brake (a gentle approach)
      { transform: at(this.lx + 0.95 * dx, 412, 1.02), offset: 0.759, easing: 'ease-in-out' },    // back + up
      { transform: at(this.lx + 0.94 * dx, 406, 1.01), offset: 0.885, easing: 'ease-in-out' },    // hover
      { transform: at(this.lx + 0.95 * dx, 413, 1.02), offset: 1.0, easing: 'cubic-bezier(0.4, 0, 0.6, 1)' },
    ], GLIDE_MS, 'linear', elapsed);
    if (this.destroyed) return;
    // TOUCHDOWN: fastest beats all the way, a quick drop in toward the
    // window until its head is just below the sill, exactly where the
    // sitting dove's head starts; there the sitting dove replaces it in the
    // same frame and pops straight up (a slow one-shot downstroke was tried:
    // it read as a pause). No slowing, no hold.
    await this.run([
      { transform: at(this.lx + 0.95 * dx, 413, 1.02), offset: 0 },
      { transform: at(this.lx, SETTLE_Y, 1.2), offset: 1 },
    ], DROP_MS, 'cubic-bezier(0.45, 0.05, 0.6, 1)', elapsed - GLIDE_MS);
    if (this.destroyed) return;

    // the swap: the flying dove goes and the sitting one appears in the same
    // render, head in the same place, and pops straight up
    this.anim?.cancel();          // drop the flight's held end position
    this.facing.set(travel);      // perches facing the way it flew in (perched sprites face right; 'l' mirrors)
    this.base.set(at(this.px, DOWN_Y));
    this.phase.set('perched');
    await rendered();
    if (this.destroyed) return;
    await this.run([{ transform: at(this.px, DOWN_Y) }, { transform: at(this.px, UP_Y - 6), offset: 0.75 }, { transform: at(this.px, UP_Y) }],
      POP_MS, 'cubic-bezier(0.2, 0.7, 0.3, 1)');
    if (this.destroyed) return;
    this.y = UP_Y;
    this.base.set(at(this.px, UP_Y));
    this.idle();
    arriving = null;
    perched = { px: this.px, leaveAt: Date.now() + STAY_MS, facing: travel };
    this.later(this.storm() ? 700 : STAY_MS, () => this.leave());   // landed as the storm broke: straight off again
  }

  private hop(px = 16): Promise<void> {
    return this.run([
      { transform: at(this.px, UP_Y) },
      { transform: at(this.px, UP_Y - px), offset: 0.4 },
      { transform: at(this.px, UP_Y) },
    ], 300, 'cubic-bezier(0.3, 0, 0.4, 1)');
  }

  /* ---------- idle ---------- */

  /** Sitting: the perched sprite is one continuous clip (it looks around
   *  on its own), so there's nothing to switch: pose swaps made the head
   *  jump. Only a lifted head (toward a tap above it) eases back. */
  private idle(): void {
    clearTimeout(this.idleTimer);
    if (this.phase() !== 'perched' || this.leaving) return;
    this.lift.set(0);
  }

  /* ---------- leave: flap away from the window, hover, then straight up ---------- */

  private async leave(): Promise<void> {
    if (this.phase() !== 'perched' || this.leaving) return;
    this.leaving = true;
    perched = null;
    clearTimeout(this.idleTimer);
    this.n.update(v => v + 1);
    this.wing.set('takeoff');
    this.fading.set(false);
    // it leaves the way it's facing. The take-off clip (a three-quarter side
    // view) heads RIGHT as filmed; '.fly' keeps it as filmed when facing is
    // 'l', so flying right needs 'l' here.
    const dir = this.facing() === 'r' ? 1 : -1;
    this.facing.set(dir > 0 ? 'l' : 'r');
    this.base.set(at(this.lx, 455, 0.85));
    this.phase.set('flying');
    await rendered();
    // Scared off: ONE quick, seamless bolt out, away and DOWN together (no
    // head-down pivot: tried, dropped). It never rises,
    // so its vertical motion never reverses (that read as a pause at the
    // furthest point out): it starts dropping at once, slowly, the drop
    // accelerating as it goes; it shrinks at a constant rate (steadily
    // receding), and tips head-down while still flying out, steepening into
    // the dive. Sampled from smooth curves, linear between samples. Ends with
    // even the raised wingtips below the desk edge.
    const N = 64;                                              // fine enough for the frantic wobble
    const frames: Keyframe[] = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const sc = 0.85 * Math.pow(0.15 / 0.85, t);              // constant-rate recession
      const y = 455 + 170 * Math.pow(t, 1.8);                  // dropping from the start (visible above the edge for the first half)
      const x = this.lx + dir * 210 * Math.pow(t, 1.4);
      // startled: a burst of craziness as it scrambles off the ledge, wild
      // rocking (+-35 deg, ~14 swings/s) and jolts in position, dying away as
      // it gets clear (first ~45%), then the clean bolt out, away and down
      const c = t < 0.45 ? Math.pow(1 - t / 0.45, 1.3) : 0;
      const wob = 35 * c * Math.sin(t * Math.PI * 2 / 0.175);    // 0.175 x 800 ms = 140 ms/cycle (~14 swings/s)
      const jx = c * 14 * Math.sin(t * 97 + 1.3) * Math.cos(t * 41);
      const jy = c * 9 * Math.sin(t * 83 + 0.4);
      // and the whole body leans the way it's flying (right = tilted right)
      const kb = Math.min(1, Math.max(0, (t - 0.15) / 0.4));
      const lean = dir * 24 * kb * kb * (3 - 2 * kb);
      frames.push({ transform: at(x + jx, y + jy, sc) + ` rotate(${(wob + lean).toFixed(1)}deg)`, offset: t });
    }
    await this.run(frames, 800, 'linear');                     // scared: chaos, then gone in a flash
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
    const dx = tx - this.px;
    const dy = ty - 440;
    clearTimeout(this.idleTimer);
    // startled hop (no instant turn: swapping poses made the head jump)
    void this.hop(Math.abs(dx) < 140 ? 18 : 12);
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
