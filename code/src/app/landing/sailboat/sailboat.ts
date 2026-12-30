import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterRenderEffect, computed, effect, inject, input, isDevMode, signal, untracked } from '@angular/core';

/**
 * A sailboat crossing the open ocean in the right windows: it comes out
 * from behind the monitor, sails slowly left -> right and leaves past the
 * right edge of the window.
 *
 * The boat is a real photo (CC0, artifacts/sailboat/SOURCES.md) cut out by
 * artifacts/make-sailboat.py: `public/sailboat/sailboat.webp`, bow to the
 * right. Nothing is drawn but its wake streak, a faint reflection (the
 * same picture mirrored in the waterline) and, at night, two lights.
 *
 * Layering: landing.html mounts it right AFTER <app-ocean-flow> and UNDER
 * the trunk segments, the crowns, the post patch, the dove and the
 * weather, so the palms and the window post pass in front of it by
 * themselves. Only the monitor needs a cut (it is part of the scene
 * image): `.area` is masked off left of the monitor's edge.
 *
 * Motion is one compositor-only transform animation on `.voyage` (plus a
 * small rock on `.bob`). The crossing's wall-clock start and the next
 * departure live at module scope, so a desk -> content -> desk round trip
 * finds the boat where it should be by now.
 *
 * Dev only: `?boat=<seconds>` starts that far into a crossing, `&lane=<0..1>`
 * picks its lane (0 upper, 1 lower), `&back` makes it a return trip.
 */

const CQW = 100 / 1670;                 // scene px -> cqw
/** The boat as drawn at the START of its course, scene px (the sprite is
 *  171 x 320). */
const BOAT_H = 24, BOAT_W = BOAT_H * 171 / 320;
/** Where the waterline is in the sprite, fraction of its height. */
const WATERLINE = 0.987;
/** Where the sails end and the hull begins (the genoa's foot), and where the mast stands: fractions of the sprite. */
const SAIL_FOOT = 0.875, MAST_X = 0.334;
/** The monitor's right edge in the ocean band, scene px (measured). */
const MONITOR_EDGE = 1084;
/** The course. Robb drew it (red lines on screenshots): a band of water
 *  running DIAGONALLY from high on the water at the monitor's edge down to
 *  the lower right, along the lie of the swells. Each crossing takes its own
 *  LANE in that band (0 = the upper line, 1 = the lower) and keeps to it.
 *  Sailing left -> right the boat comes toward the viewer and gets SLIGHTLY
 *  bigger on the way (his words: "not much"; true perspective would be far
 *  more); now and then one sails the other way, right -> left, bow first,
 *  and gets smaller. A boat in a lower lane is nearer, so a little bigger.
 *  Scene px, waterline: the upper lane runs y 246 -> ~321, the lower
 *  283 -> ~358. The band stays clear of palm 3's crown layer (a rough-edged
 *  copy of the scene that would cut the masthead off; its box ends at
 *  y 243); the small palms' crowns and the trunks are cut to their own
 *  shape (ocean/front.png) and pass in front cleanly. */
// (Robb's second drawing, Dec 22: the band FANS OUT. Its two edges start 36 px apart at the monitor and end ~72 px
//  apart at the right edge, so the lanes are not parallel: the upper edge falls 0.092 px per px, the lower 0.148. A
//  boat sailing right moves out of a small area into a large one: toward us, down and to the right; the return trip
//  is the opposite. Measured from his screenshot against the monitor edge, the post and the horizon.)
const LANE_Y = 239, LANE_SPAN = 36, SLOPE_TOP = 0.092, SLOPE_SPAN = 0.056;
const GROW = 1.3, LANE_GROW = 0.2;
const laneSlope = (lane: number) => SLOPE_TOP + lane * SLOPE_SPAN;
/** Chance that a crossing is a return trip (right -> left). */
const BACK_SHARE = 0.3;
/** x of the boat's box at the two ends: wholly behind the monitor (at its
 *  biggest there), wholly past the window's edge. */
const X_LEFT = MONITOR_EDGE - BOAT_W * (1 + LANE_GROW) - 4, X_RIGHT = 1682;
/** The part of a crossing the desk sees, ms (~2.9 scene px / s). */
const CROSS_MS = 210_000;
/** ONE BOAT FOR EVERY WINDOW (Robb: it all has to line up). Its voyage is longer than what the desk shows of it: the
 *  balcony also sees the water behind the monitor (it comes up out of the haze on the horizon, FAR), and the window
 *  beside the desk the water past the desk's right edge (to OUT, scene px carried on). The desk's stretch is unchanged. */
const FAR = { x: 575, y: 197, scale: 0.34 }, OUT = 2100, PRE_MS = 170_000, POST_MS = (OUT - 1682) / (1682 - 1059) * CROSS_MS, ALL_MS = PRE_MS + CROSS_MS + POST_MS;
/** On a windy day it sails this much faster (Robb: about half again, "not a lot"). */
const WIND_SPEED = 1.5;
/** It sets sail when the page first loads (like the birds and the first
 *  jet), then again 5 to 7 minutes after each crossing ends (Robb). */
const GAP: [number, number] = [20_000, 110_000];   // (after the WHOLE voyage; seen from the desk it is still 5 to 7 minutes)

/** A crossing: its lane (0..1), its direction, and how far along it is: `at`
 *  ms of the crossing done as of wall-clock `stamp`, moving on at `rate`
 *  (1, or WIND_SPEED in wind; a change of wind restamps it, so the boat
 *  never jumps). */
interface Trip { lane: number; back: boolean; at: number; stamp: number; rate: number }
const progress = (t: Trip) => t.at + (Date.now() - t.stamp) * t.rate;
/** Wall-clock state, module scope (survives the desk being left, and every window shows this one). */
const trip = signal<Trip | null>(null);   // the voyage under way
let next = 0, clock: ReturnType<typeof setTimeout> | undefined, begun = false;

const rand = ([lo, hi]: [number, number]) => lo + Math.random() * (hi - lo);
const pos = (p: { x: number; y: number; scale: number }) =>
  `translate(${(p.x * CQW).toFixed(3)}cqw, ${((p.y - BOAT_H * WATERLINE) * CQW).toFixed(3)}cqw) scale(${p.scale.toFixed(3)})`;
/** The voyage as keyframes: out of the haze, the desk's stretch, on past its right edge (or all of it the other way). */
function course(t: Trip): Keyframe[] {
  const y = LANE_Y + t.lane * LANE_SPAN, k = 1 + t.lane * LANE_GROW, m = laneSlope(t.lane), on = (OUT - X_LEFT) / (X_RIGHT - X_LEFT);
  const out: Keyframe[] = [
    { transform: pos({ x: FAR.x, y: FAR.y + 4 * t.lane, scale: FAR.scale }), opacity: 0, offset: 0 },
    { transform: pos({ x: FAR.x + 0.12 * (X_LEFT - FAR.x), y: FAR.y + 4 * t.lane + 0.12 * (y - FAR.y - 4 * t.lane), scale: FAR.scale + 0.12 * (k - FAR.scale) }), opacity: 1, offset: 0.12 * PRE_MS / ALL_MS },
    { transform: pos({ x: X_LEFT, y, scale: k }), opacity: 1, offset: PRE_MS / ALL_MS },
    { transform: pos({ x: OUT, y: y + (OUT - X_LEFT) * m, scale: k * (1 + (GROW - 1) * on) }), opacity: 1, offset: 1 },
  ];
  return t.back ? out.reverse().map(f => ({ ...f, offset: 1 - (f.offset as number) })) : out;
}
/** Sets the boat off, and brings it home, by the clock (not by an animation's end: a window nobody looks through runs none). */
function run(): void {
  clearTimeout(clock);
  const now = Date.now(), t = trip();
  if (t && progress(t) >= ALL_MS) { next = Math.max(now, t.stamp + (ALL_MS - t.at) / t.rate + rand(GAP)); trip.set(null); }
  if (!trip() && now >= next) {
    const back = Math.random() < BACK_SHARE;
    // (on the first load it is just coming into the desk's view, as it always did)
    trip.set({ lane: Math.random(), back, at: begun ? 0 : back ? POST_MS : PRE_MS, stamp: now, rate: windyNow ? WIND_SPEED : 1 });
  }
  begun = true;
  const u = trip();
  clock = setTimeout(run, Math.max(50, u ? (ALL_MS - progress(u)) / u.rate + 20 : next - now));
}
let windyNow = false;
function setWind(windy: boolean): void {
  windyNow = windy;
  const t = untracked(trip), rate = windy ? WIND_SPEED : 1;
  if (!t || t.rate === rate) return;
  trip.set({ ...t, at: progress(t), stamp: Date.now(), rate }); run();
}

@Component({
  selector: 'app-sailboat',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.open]': 'open()', '[attr.data-time]': 'time()', '[class.away]': 'away()', '[class.windy]': 'windy()' },
  template: `
    <div class="area" aria-hidden="true">
      @if (sailing()) {
        <div class="voyage">
          <!-- a return trip: the whole boat mirrored, bow to the left -->
          <div class="way" [class.back]="back()" [style.--tilt]="tilt()">
          <!-- three motions on three clocks, so the boat never repeats itself:
               it rises and falls with the swell, pitches, and leans in the gusts -->
          <div class="heave">
            <i class="shade"></i>
            <i class="wake"></i>
            <img class="reflection" src="/sailboat/sailboat.webp" alt="" />
            <div class="pitch">
              <div class="heel">
                <div class="hull">
                  <!-- the boat twice, cut at the foot of the sails: the hull as it is, and the RIG, whose sails
                       fill and ease in the wind. Each with the scene's light and air laid over its own shape. -->
                  <div class="part deck"><img src="/sailboat/sailboat.webp" alt="" /><i class="air"></i></div>
                  <div class="part rig"><img src="/sailboat/sailboat.webp" alt="" /><i class="air"></i></div>
                </div>
                <i class="light mast"></i>
                <i class="light cabin"></i>
              </div>
            </div>
          </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    :host { display: contents; }
    .area {
      position: absolute;
      inset: 0;
      pointer-events: none;
      /* the monitor is in front: nothing left of its edge (a 1.5 px soft cut) */
      -webkit-mask-image: linear-gradient(to right, transparent ${(MONITOR_EDGE - 0.5) / 16.7}%, #000 ${(MONITOR_EDGE + 1) / 16.7}%);
      mask-image: linear-gradient(to right, transparent ${(MONITOR_EDGE - 0.5) / 16.7}%, #000 ${(MONITOR_EDGE + 1) / 16.7}%);
      /* ... and so is the window post (scene px, measured row by row: its left edge runs 1387.0 at the top ->
         1375.7 at y 440, its right edge 1429.0 -> 1417.7). The post's own static patch (.mullion-patch) is cut just
         INSIDE those edges, so the boat is cut here, 0.6 px before the left edge and 0.3 px past the right one:
         a notch in the layer, down to where the patch ends. (% of the scene, 1670 x 941.) */
      clip-path: polygon(0 0, 83.02% 0, 82.34% 46.76%, 84.91% 46.76%, 85.58% 0, 100% 0, 100% 100%, 0 100%);
      transition: opacity 2.5s ease;

      /* ---- the look, per time of day (mid-day here) ----
         The photo is a boat in full front light. In the scene the sun (and
         the moon) stand to the RIGHT, low over the sea, so the side we see
         is partly in shade: --grade tones the picture down, then .air lays
         over it, in the boat's own shape, the light on its sunward (right)
         side (--sun), the shade on the other (--dark) and the air between
         us and it (--haze: the colour of the water around it, which is what
         takes the studio whiteness and contrast off). */
      --grade: brightness(0.9) saturate(0.85);
      --haze: 104, 152, 184;  --haze-a: 0.2;
      --sun: 255, 252, 240;   --sun-a: 0.16;
      --dark: 40, 78, 112;    --dark-a: 0.3;
      --wake: 236, 244, 248;  --wake-a: 0.5;
      --shade-a: 0.3;
      --mirror: 0.16;
      --sea: 1;               /* how hard it is being thrown about */
    }
    /* the windows with no monitor or post of the desk's in front of the sea */
    :host(.open) .area { -webkit-mask-image: none; mask-image: none; clip-path: none; }
    /* storm / fog: no boat out there (its schedule keeps running) */
    :host(.away) .area { opacity: 0; }
    :host(.windy) .area { --sea: 1.9; }
    /* morning: marine layer. Flat, pale light, a lot of air */
    :host([data-time='morning']) .area {
      --grade: brightness(0.93) saturate(0.6);
      --haze: 206, 220, 228;  --haze-a: 0.36;
      --sun: 255, 250, 240;   --sun-a: 0.1;
      --dark: 120, 142, 158;  --dark-a: 0.24;
      --wake: 250, 250, 248;  --wake-a: 0.4;
      --shade-a: 0.16;
      --mirror: 0.12;
    }
    /* evening: the sun is down on the right behind it. The sails are dusky
       and warm, their sunward edge catches the light, the hull is dark */
    :host([data-time='evening']) .area {
      --grade: sepia(0.8) saturate(2.1) hue-rotate(-24deg) brightness(0.56);
      --haze: 150, 96, 62;    --haze-a: 0.22;
      --sun: 255, 196, 120;   --sun-a: 0.5;
      --dark: 44, 24, 20;     --dark-a: 0.5;
      --wake: 240, 186, 132;  --wake-a: 0.32;
      --shade-a: 0.38;
      --mirror: 0.14;
    }
    /* night: a dark shape, a little moonlight on its right side */
    :host([data-time='night']) .area {
      --grade: brightness(0.13) sepia(1) hue-rotate(180deg) saturate(1.3);
      --haze: 5, 14, 28;      --haze-a: 0.35;
      --sun: 150, 176, 222;   --sun-a: 0.2;
      --dark: 0, 4, 12;       --dark-a: 0.5;
      --wake: 110, 134, 176;  --wake-a: 0.16;
      --shade-a: 0.3;
      --mirror: 0.06;
    }

    .voyage {
      position: absolute;
      left: 0;
      top: 0;
      width: ${BOAT_W * CQW}cqw;
      height: ${BOAT_H * CQW}cqw;
      transform-origin: 50% ${WATERLINE * 100}%;
      opacity: 0;                      /* (placed and moved by script: course()) */
      will-change: transform;
    }
    .way, .heave, .pitch, .heel, .hull, .part { position: absolute; inset: 0; }
    /* The sails fill and ease (Robb: "like the wind is blowing it out a little"): everything above the foot of the
       sails (${SAIL_FOOT * 100}% down the picture) swells away from the mast and comes back, the leech moving most,
       on a clock of its own. Kept small: at this size it is well under a pixel, a breathing more than a movement.
       The two parts overlap by 1% so no line opens between them. */
    .deck { clip-path: inset(${SAIL_FOOT * 100 - 1}% 0 0 0); }
    .rig {
      clip-path: inset(0 -20% ${100 - SAIL_FOOT * 100}% 0);
      transform-origin: ${MAST_X * 100}% ${SAIL_FOOT * 100}%;
      animation: sailboat-fill 2.9s ease-in-out infinite alternate;
    }
    @keyframes sailboat-fill {
      from { transform: scaleX(1); }
      to   { transform: scaleX(calc(1 + 0.05 * var(--sea))) skewX(calc(-0.5deg * var(--sea))); }
    }
    /* THE BOAT POINTS THE WAY IT SAILS (Robb): its hull, wake and reflection lie along its own lane (--tilt, the lane's
       angle), stern higher and further off, bow lower and nearer, while the mast stays upright: a SKEW, not a turn
       (turned, the mast leaned). The same tilt on the screen both ways: the return trip is mirrored first, then skewed. */
    .way { transform-origin: 50% ${WATERLINE * 100}%; transform: skewY(var(--tilt, 0deg)); }
    .way.back { transform: skewY(var(--tilt, 0deg)) scaleX(-1); }
    /* (mirrored, but the sun has not moved: its light, the shade and the dark water stay on their sides of the SCREEN) */
    .back .air {
      background:
        linear-gradient(to right, rgba(var(--sun), var(--sun-a)), rgba(var(--sun), 0) 55%),
        linear-gradient(to left, rgba(var(--dark), var(--dark-a)), rgba(var(--dark), 0) 75%),
        linear-gradient(rgba(var(--haze), var(--haze-a)), rgba(var(--haze), var(--haze-a)));
    }
    .back .shade { left: 10%; }
    /* lifted and dropped by the swell (the ocean layer's fronts come by every 6.5 s) */
    .heave { animation: sailboat-heave 3.25s ease-in-out infinite alternate; }
    @keyframes sailboat-heave {
      from { transform: translateY(calc(-0.016cqw * var(--sea))); }
      to   { transform: translateY(calc(0.02cqw * var(--sea))); }
    }
    /* the bow lifting and dipping, on its own shorter clock */
    .pitch {
      transform-origin: 42% ${WATERLINE * 100}%;
      animation: sailboat-pitch 2.35s ease-in-out infinite alternate;
    }
    @keyframes sailboat-pitch {
      from { transform: rotate(calc(-1.5deg * var(--sea))); }
      to   { transform: rotate(calc(1.2deg * var(--sea))); }
    }
    /* the rig leaning over in a gust and coming back up, slowly */
    .heel {
      transform-origin: 50% ${WATERLINE * 100}%;
      animation: sailboat-heel 7.3s ease-in-out infinite alternate;
    }
    @keyframes sailboat-heel {
      from { transform: skewX(calc(-0.6deg * var(--sea))); }
      to   { transform: skewX(calc(2.4deg * var(--sea))); }
    }
    /* as soft as the photo behind it (the blur is on the boat and its light together) */
    .hull { filter: blur(0.03cqw); }
    img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      filter: var(--grade);
      transition: filter 0.72s ease;
    }
    .air {
      position: absolute;
      inset: 0;
      -webkit-mask: url(/sailboat/sailboat.webp) center / 100% 100% no-repeat;
      mask: url(/sailboat/sailboat.webp) center / 100% 100% no-repeat;
      background:
        linear-gradient(to left, rgba(var(--sun), var(--sun-a)), rgba(var(--sun), 0) 55%),
        linear-gradient(to right, rgba(var(--dark), var(--dark-a)), rgba(var(--dark), 0) 75%),
        linear-gradient(rgba(var(--haze), var(--haze-a)), rgba(var(--haze), var(--haze-a)));
    }
    /* the same picture mirrored in the waterline, squashed and faint,
       strongest at the hull and gone a little way down */
    .reflection {
      transform-origin: 50% ${WATERLINE * 100}%;
      transform: scaleY(-0.3);
      filter: var(--grade) blur(0.055cqw);
      opacity: var(--mirror);
      -webkit-mask-image: linear-gradient(to top, #000, transparent 60%);
      mask-image: linear-gradient(to top, #000, transparent 60%);
    }
    /* the water darkened under and beside the hull, on the side away from the light */
    .shade {
      position: absolute;
      left: -22%;
      top: ${WATERLINE * 100 - 2.5}%;
      width: 112%;
      height: 7%;
      border-radius: 50%;
      background: rgba(6, 22, 40, var(--shade-a));
      filter: blur(0.035cqw);
    }
    /* the wake: a pale streak trailing off behind the stern, breathing a little */
    .wake {
      position: absolute;
      right: 80%;
      top: ${WATERLINE * 100 - 3}%;
      width: 150%;
      height: 5%;
      border-radius: 50%;
      background: linear-gradient(to right, rgba(var(--wake), 0), rgba(var(--wake), calc(var(--wake-a) * 0.45)) 55%, rgba(var(--wake), var(--wake-a)) 90%, rgba(var(--wake), 0));
      filter: blur(0.03cqw);
      transform-origin: 100% 50%;
      animation: sailboat-wake 4.1s ease-in-out infinite alternate;
    }
    @keyframes sailboat-wake {
      from { transform: scaleX(0.82); opacity: 0.75; }
      to   { transform: scaleX(1); opacity: 1; }
    }
    /* night: a small white light at the masthead and a warm glow from the cabin */
    .light {
      position: absolute;
      border-radius: 50%;
      opacity: 0;
      transition: opacity 0.72s ease;
      translate: -50% -50%;
    }
    .mast {
      left: 33.4%; top: 0.8%;
      width: 0.05cqw; height: 0.05cqw;
      background: #fff6e0;
      box-shadow: 0 0 0.07cqw 0.012cqw rgba(255, 240, 205, 0.55);
    }
    .cabin {
      left: 44%; top: 92.6%;
      width: 0.15cqw; height: 0.045cqw;
      background: rgba(255, 190, 112, 0.9);
      filter: blur(0.022cqw);
    }
    :host([data-time='night']) .mast { opacity: 0.9; }
    :host([data-time='night']) .cabin { opacity: 0.6; }
    @media (prefers-reduced-motion: reduce) {
      .area { display: none; }
    }
  `,
})
export class Sailboat {
  /** 'morning' | 'afternoon' | 'evening' | 'night': picks the grade. */
  readonly time = input.required<string>();
  /** Weather no boat is out in (storm, fog): it is not shown. */
  readonly away = input(false);
  /** A windy day: it is thrown about more. */
  readonly windy = input(false);

  /** Another window's view of the same boat: nothing of the desk in front of it. */
  readonly open = input(false);

  readonly sailing = computed(() => trip() !== null);
  readonly back = computed(() => trip()?.back ?? false);
  /** The lane's angle on the screen (down to the right). */
  readonly tilt = computed(() => (Math.atan(laneSlope(trip()?.lane ?? 0)) * 180 / Math.PI).toFixed(2) + 'deg');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private anim?: Animation;

  constructor() {
    if (typeof window === 'undefined') return;
    // dev: ?boat=<seconds into the desk's stretch>, &lane=<0..1>, &back
    if (isDevMode() && !begun) {
      const q = new URLSearchParams(location.search);
      if (q.has('boat') || q.has('lane') || q.has('back')) {
        const back = q.has('back'), at = (Number(q.get('boat')) || 0) * 1000 + (back ? POST_MS : PRE_MS);
        trip.set({ lane: q.has('lane') ? Math.min(1, Math.max(0, Number(q.get('lane')) || 0)) : Math.random(), back, at: Math.max(0, Math.min(ALL_MS - 5000, at)), stamp: Date.now(), rate: 1 });
      }
    }
    if (!begun) run();
    // wind: the same voyage, sailed faster (the animation's rate, so the boat does not jump)
    effect(() => { const windy = this.windy(); if (!this.open()) untracked(() => setWind(windy)); });
    afterRenderEffect(() => {
      const t = trip(), el = this.host.nativeElement.querySelector('.voyage');
      if (!t || !el) { this.anim = undefined; return; }
      if (!this.anim || (this.anim.effect as KeyframeEffect).target !== el) this.anim = el.animate(course(t), { duration: ALL_MS, easing: 'linear', fill: 'both' });
      this.anim.playbackRate = t.rate;
      this.anim.currentTime = progress(t);
    });
    inject(DestroyRef).onDestroy(() => this.anim?.cancel());
  }
}
