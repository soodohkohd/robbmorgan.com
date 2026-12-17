import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';

/**
 * A distant airplane crossing the sky left -> right, high above the monitor,
 * trailing a contrail that thins out and fades behind it.
 *
 * Layering: landing.html mounts this AFTER (above) the .palm-breeze-* layers;
 * a per-time frond mask (public/sky-plane/, from make-sky-plane-masks.py)
 * hides it behind real fronds only, so it still shows through sky gaps. The
 * static occluders (sheer curtain on the left, the two dark window frames,
 * the monitor top) are cut out by the #sky-plane-mask clipPath below, in
 * objectBoundingBox units of the full scene (1670 x 941 scene px).
 *
 * Motion is one compositor-only transform animation on .flight (translate +
 * a hair of climb). The contrail is a CSS-gradient wedge whose near end
 * starts a short gap behind the plane (contrails condense a little aft of
 * the engines) and whose far end widens and fades to nothing, so the visible
 * trail is a constant length that "dissipates" as the plane moves on.
 *
 * Look per time of day (`time` input): day = dark silhouette + white trail;
 * evening = warm sunset-tinted trail; night = blinking nav lights + faint
 * moonlit trail.
 *
 * Scheduling: first pass a few seconds after the first desk visit, then every
 * FLIGHT_GAP_MS. Timestamps live at module scope so a desk -> content -> desk
 * round-trip resumes mid-flight instead of restarting (same idea as the
 * DeskStateService timers).
 */

const FLIGHT_MS = 120_000;                      // one crossing
const FIRST_DELAY_MS: [number, number] = [5_000, 12_000];
const FLIGHT_GAP_MS: [number, number] = [90_000, 3 * 60_000];

let flightStartedAt = 0;   // wall-clock ms of the current flight, 0 = none
let nextFlightAt = 0;      // wall-clock ms of the next scheduled flight

const rand = ([lo, hi]: [number, number]) => lo + Math.random() * (hi - lo);

@Component({
  selector: 'app-sky-plane',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg width="0" height="0" aria-hidden="true" style="position:absolute">
      <defs>
        <!-- Visible high sky, scene px / (1670, 941). Left window (right of
             the curtain's slanted edge), the wide middle window (above the
             monitor top), and the right window past the mullion. -->
        <clipPath id="sky-plane-mask" clipPathUnits="objectBoundingBox">
          <!-- left window starts UNDER the curtain's edge (~255 px) so the
               clear copy can cross-fade in over the sheer fabric -->
          <polygon points="0.1527,0 0.3060,0 0.3060,0.1488 0.1527,0.1488" />
          <polygon points="0.3413,0 0.8287,0 0.8287,0.1190 0.3413,0.1190" />
          <polygon points="0.8557,0 1,0 1,0.1488 0.8557,0.1488" />
        </clipPath>
        <!-- Seen through the sheer curtain: a gentle weave ripple + softening.
             Applied to the moving .flight only (not the whole area), so the
             filtered raster is cached and just translated. -->
        <filter id="sky-plane-sheer" x="-10%" y="-200%" width="120%" height="500%">
          <feTurbulence type="fractalNoise" baseFrequency="0.015 0.22" numOctaves="1" seed="7" />
          <feDisplacementMap in="SourceGraphic" scale="7" xChannelSelector="R" yChannelSelector="G" />
          <feGaussianBlur stdDeviation="1.3" />
        </filter>
      </defs>
    </svg>
    <!-- Two synchronized copies of the same flight (same keyframes, same
         delay): "curtain" is visible only behind the sheer curtain, blurred
         and faded; "clear" only in open sky. They cross-fade over the
         curtain's soft edge, so the jet comes into focus as it clears it. -->
    @for (layer of layers; track layer) {
      <div class="sky-plane-area" [class]="'sky-plane-area is-' + layer"
           [attr.data-time]="time()" aria-hidden="true">
        @if (flying()) {
          <div class="flight" [style.animation-delay.ms]="-elapsed()"
               (animationend)="layer === 'clear' && onFlightEnd()">
            <span class="trail"></span>
            <svg class="plane" viewBox="0 0 20 8">
              <!-- side-on silhouette: fuselage, swept wing, tail fin -->
              <path class="body" d="M1 4.2 L15.5 3.6 Q19.5 3.9 15.5 4.6 L1 4.6 Z" />
              <path class="body" d="M7.5 4.2 L11 4.2 L6.5 7 L5.2 7 Z" />
              <path class="body" d="M1 4.3 L0.2 1 L1.4 1 L3.4 3.9 Z" />
              <circle class="nav nav-red" cx="1" cy="1.6" r="0.7" />
              <circle class="nav nav-white" cx="9" cy="4.9" r="0.7" />
            </svg>
          </div>
        }
      </div>
    }
  `,
  styles: `
    :host { display: contents; }
    .sky-plane-area {
      position: absolute;
      inset: 0;
      pointer-events: none;
      /* per-time look */
      --trail: 255, 255, 255;
      --trail-a: 0.75;
      --plane: #3b4250;
    }
    .sky-plane-area[data-time='evening'] { --trail: 255, 226, 214; --trail-a: 0.7; --plane: #2c2a33; }
    .sky-plane-area[data-time='night']   { --trail: 196, 206, 230; --trail-a: 0.09; --plane: transparent; }

    /* Open sky: window-frame clip + fade in across the curtain's soft edge
       (at the trail's height the curtain edge sits at 298-302 scene px =
       17.9-18.1%, measured from the scenes; a tight 8 px hand-off right on it,
       so the crisp trail neither shows over the fabric nor leaves a gap). */
    .is-clear {
      clip-path: url(#sky-plane-mask);
      /* Two mask layers, intersected: the curtain-edge fade, and the palm
         mask (sky = opaque, fronds = clear, grown a few px to cover the
         crowns' sway) from artifacts/make-sky-plane-masks.py. The plane
         flies ABOVE the palm-breeze layers, so this is what hides it behind
         real fronds while letting it show through the sky gaps. The mask
         PNG covers only the flight band (scene y 0-140 = 14.878%). */
      --palm-mask: url(/sky-plane/mask-afternoon.png);
      -webkit-mask-image: linear-gradient(to right, transparent 17.9%, #000 18.4%), var(--palm-mask);
      mask-image: linear-gradient(to right, transparent 17.9%, #000 18.4%), var(--palm-mask);
      -webkit-mask-size: 100% 100%, 100% 14.878%;
      mask-size: 100% 100%, 100% 14.878%;
      -webkit-mask-repeat: no-repeat;
      mask-repeat: no-repeat;
      -webkit-mask-composite: source-in;
      mask-composite: intersect;
    }
    .is-clear[data-time='morning'] { --palm-mask: url(/sky-plane/mask-morning.png); }
    .is-clear[data-time='evening'] { --palm-mask: url(/sky-plane/mask-evening.png); }
    .is-clear[data-time='night']   { --palm-mask: url(/sky-plane/mask-night.png); }
    /* Behind the sheer curtain: same high band, far left only, fading out
       across the same edge. */
    .is-curtain {
      clip-path: polygon(0 0, 18.4% 0, 18.4% 14.88%, 0 14.88%);
      -webkit-mask-image: linear-gradient(to right, #000 17.9%, transparent 18.4%);
      mask-image: linear-gradient(to right, #000 17.9%, transparent 18.4%);
    }
    .is-curtain .flight {
      filter: url(#sky-plane-sheer);
      opacity: 0.65;
    }
    /* Behind the fabric the trail should barely register (the jet is the
       thing you notice): ~8% of its open-sky strength overall. */
    .is-curtain .trail { opacity: 0.12; }

    /* The plane + its trail travel as one unit. Width = trail length; the
       plane sits at its right end. Starts fully off the left edge, ends past
       the right edge, climbing a touch (perspective of a distant jet). */
    .flight {
      --len: 26cqw;
      position: absolute;
      left: 0;
      top: 3.6%;
      width: var(--len);
      height: 1.2cqw;
      transform: translate(calc(-1 * var(--len) - 2cqw), 0) rotate(-0.9deg);
      animation: sky-plane-fly 120s linear both; /* = FLIGHT_MS */
      will-change: transform;
    }
    @keyframes sky-plane-fly {
      from { transform: translate(calc(-1 * var(--len) - 2cqw), 1.1cqw) rotate(-0.9deg); }
      to   { transform: translate(102cqw, -0.4cqw) rotate(-0.9deg); }
    }

    .trail {
      position: absolute;
      top: 50%;
      right: 1.5cqw;              /* gap between the jet and the condensed trail */
      width: calc(100% - 1.5cqw);
      height: 0.55cqw;
      translate: 0 -50%;
      /* tapered wedge: thin at the plane, widening as it disperses */
      clip-path: polygon(0 0, 100% 42%, 100% 58%, 0 100%);
      background: linear-gradient(
        to right,
        rgba(var(--trail), 0) 0%,
        rgba(var(--trail), calc(var(--trail-a) * 0.25)) 35%,
        rgba(var(--trail), calc(var(--trail-a) * 0.7)) 75%,
        rgba(var(--trail), var(--trail-a)) 94%,
        rgba(var(--trail), 0) 100%
      );
      filter: blur(0.06cqw);
    }

    .plane {
      position: absolute;
      right: 0;
      top: 50%;
      width: 1cqw;                /* far off: ~17 scene px nose to tail */
      translate: 0 -55%;
      overflow: visible;
    }
    .body { fill: var(--plane); }
    .nav { opacity: 0; }
    .sky-plane-area[data-time='night'] .nav-red {
      fill: #ff4a3a;
      animation: sky-plane-blink 1.4s steps(1) infinite;
    }
    .sky-plane-area[data-time='night'] .nav-white {
      fill: #fff;
      animation: sky-plane-blink 1.4s steps(1) 0.7s infinite;
    }
    @keyframes sky-plane-blink {
      0%  { opacity: 1; }
      12% { opacity: 0; }
    }
    @media (prefers-reduced-motion: reduce) {
      .sky-plane-area { display: none; }
    }
  `,
})
export class SkyPlane {
  /** 'morning' | 'afternoon' | 'evening' | 'night' — picks the look. */
  readonly time = input.required<string>();
  readonly layers = ['curtain', 'clear'] as const;

  readonly flying = signal(false);
  /** ms already flown when (re)mounting mid-flight → negative animation-delay. */
  readonly elapsed = signal(0);
  private timer?: number;

  constructor() {
    if (typeof window === 'undefined') return;
    const now = Date.now();
    if (flightStartedAt && now - flightStartedAt < FLIGHT_MS) {
      this.elapsed.set(now - flightStartedAt);     // resume mid-flight
      this.flying.set(true);
    } else {
      flightStartedAt = 0;
      if (!nextFlightAt) nextFlightAt = now + rand(FIRST_DELAY_MS);
      this.schedule();
    }
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  private schedule(): void {
    this.timer = window.setTimeout(() => {
      flightStartedAt = Date.now();
      this.elapsed.set(0);
      this.flying.set(true);
    }, Math.max(0, nextFlightAt - Date.now()));
  }

  onFlightEnd(): void {
    this.flying.set(false);
    flightStartedAt = 0;
    nextFlightAt = Date.now() + rand(FLIGHT_GAP_MS);
    this.schedule();
  }
}
