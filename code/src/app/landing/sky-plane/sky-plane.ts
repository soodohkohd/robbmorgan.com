import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';

/**
 * A distant airplane crossing the high sky above the monitor,
 * trailing a contrail that thins out and fades behind it.
 *
 * Layering: landing.html mounts this AFTER (above) the .palm-breeze-* layers;
 * fronds-only copies of the swaying crowns (.palm-frond-cover, masks from
 * artifacts/make-palm-frond-covers.py) are painted back over it, so it hides
 * behind real fronds only and still shows through every sky gap. The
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
 * Routes: two planes share this component via the `route` input. 'east'
 * flies left -> right (the big one); 'west' flies right -> left, higher and
 * further away (smaller, thinner/fainter trail, slower across the sky).
 * They strictly alternate (see ROUTES): each is queued only when the other
 * one FINISHES, so both are never on screen at once.
 *
 * Timestamps live at module scope (per route) so a desk -> content -> desk
 * round-trip resumes mid-flight instead of restarting (same idea as the
 * DeskStateService timers); a flight that ended while away is settled on
 * return, so the hand-off still happens.
 */

interface Route {
  dir: 'ltr' | 'rtl';
  /** one crossing, ms (bound as animation-duration) */
  ms: number;
  /** First pass after page load, ms — only the route that opens the cycle. */
  first?: [number, number];
  /** When this flight ENDS, queue `then.route` to take off `then.after` ms
   *  later. The two routes hand off to each other, so only one plane is
   *  ever in the sky. */
  then: { route: string; after: [number, number] };
  top: string;               // altitude: .flight top, % of scene height
  plane: string;             // plane length (cqw)
  len: string;               // visible contrail length (cqw)
  trailH: string;            // contrail width at its widest (cqw)
  fade: number;              // contrail opacity multiplier
}

/* One plane at a time, alternating:
     page load -> EAST right away (big, L->R, 2 min), like the birds
     EAST ends -> 23-33 s -> WEST (small, R->L, higher, 5 min)
     WEST ends -> 1.5-2.5 min -> EAST ... */
const ROUTES: Record<string, Route> = {
  east: {
    dir: 'ltr', ms: 120_000, first: [0, 0],
    then: { route: 'west', after: [23_000, 33_000] },
    top: '3.6%', plane: '1cqw', len: '26cqw', trailH: '0.55cqw', fade: 1,
  },
  west: {
    dir: 'rtl', ms: 300_000,
    then: { route: 'east', after: [90_000, 150_000] },
    top: '1.8%', plane: '0.7cqw', len: '19cqw', trailH: '0.4cqw', fade: 0.7,
  },
};

/** Per-route wall-clock state: current flight start (0 = none) and the
 *  next scheduled flight. Module scope = survives component remounts. */
const STATE: Record<string, { started: number; next: number }> = {};

/** Live instances, so a leader's take-off can queue its followers. */
const INSTANCES = new Set<SkyPlane>();

const rand = ([lo, hi]: [number, number]) => lo + Math.random() * (hi - lo);

@Component({
  selector: 'app-sky-plane',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (route() === 'east') {
    <!-- Shared defs, rendered once (by the 'east' instance) so the two
         planes don't emit duplicate ids. -->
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
    }
    <!-- Two synchronized copies of the same flight (same keyframes, same
         delay): "curtain" is visible only behind the sheer curtain, blurred
         and faded; "clear" only in open sky. They cross-fade over the
         curtain's soft edge, so the jet comes into focus as it clears it. -->
    @for (layer of layers; track layer) {
      <div class="sky-plane-area" [class]="'sky-plane-area is-' + layer"
           [attr.data-time]="time()" [attr.data-storm]="storm() ? '1' : null" aria-hidden="true">
        @if (flying()) {
          <div class="flight" [class.rtl]="cfg.dir === 'rtl'"
               [style.animation-delay.ms]="-elapsed()"
               [style.animation-duration.ms]="cfg.ms"
               [style.top]="cfg.top"
               [style.--len]="cfg.len"
               [style.--plane-w]="cfg.plane"
               [style.--trail-h]="cfg.trailH"
               [style.--fade]="cfg.fade"
               (animationend)="layer === 'clear' && onFlightEnd()">
            <!-- .craft is mirrored for right-to-left so the trail stays
                 behind the jet and the jet faces its direction of travel. -->
            <div class="craft">
            <span class="trail"></span>
            <svg class="plane" viewBox="0 0 20 8">
              <!-- side-on silhouette: fuselage, swept wing, tail fin -->
              <path class="body" d="M1 4.2 L15.5 3.6 Q19.5 3.9 15.5 4.6 L1 4.6 Z" />
              <path class="body" d="M7.5 4.2 L11 4.2 L6.5 7 L5.2 7 Z" />
              <path class="body" d="M1 4.3 L0.2 1 L1.4 1 L3.4 3.9 Z" />
              <circle class="nav nav-red" [class.on]="lit() === 'red'" cx="1" cy="1.6" r="0.7" />
              <circle class="nav nav-white" [class.on]="lit() === 'white'" cx="9" cy="4.9" r="0.7" />
            </svg>
            </div>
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
      transition: opacity 1.2s ease;
      /* per-time look */
      --trail: 255, 255, 255;
      --trail-a: 0.75;
      --plane: #3b4250;
    }
    /* a storm: no planes to be seen (Robb, Dec 22 2026; like the birds, the dove and the sailboat). The flights keep their timetable. */
    .sky-plane-area[data-storm='1'] { opacity: 0; }
    /* evening: contrail lit by the low sun — warm gold, a touch softer */
    .sky-plane-area[data-time='evening'] { --trail: 255, 206, 138; --trail-a: 0.6; --plane: #2c2a33; }
    .sky-plane-area[data-time='night']   { --trail: 196, 206, 230; --trail-a: 0.09; --plane: transparent; }

    /* Open sky: window-frame clip + fade in across the curtain's soft edge
       (at the trail's height the curtain edge sits at 298-302 scene px =
       17.9-18.1%, measured from the scenes; a tight 8 px hand-off right on it,
       so the crisp trail neither shows over the fabric nor leaves a gap). */
    .is-clear {
      clip-path: url(#sky-plane-mask);
      /* The palm fronds are NOT masked here: the plane flies above the
         palm-breeze layers, and fronds-only copies of the swaying crowns
         (.palm-frond-cover, landing.html) are painted back on top of it, so
         it hides behind real fronds and shows in every sky gap. */
      -webkit-mask-image: linear-gradient(to right, transparent 17.9%, #000 18.4%);
      mask-image: linear-gradient(to right, transparent 17.9%, #000 18.4%);
    }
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
    .is-curtain .trail { opacity: calc(0.12 * var(--fade)); }

    /* The plane + its trail travel as one unit. Width = trail length; the
       plane sits at its right end. Starts fully off the left edge, ends past
       the right edge, climbing a touch (perspective of a distant jet). */
    .flight {
      /* --len / --plane-w / --trail-h / --fade / top / duration are bound
         per route from ROUTES. */
      position: absolute;
      left: 0;
      width: var(--len);
      height: 1.2cqw;
      transform: translate(calc(-1 * var(--len) - 2cqw), 0) rotate(-0.9deg);
      animation: sky-plane-fly 120s linear both;
      will-change: transform;
    }
    @keyframes sky-plane-fly {
      from { transform: translate(calc(-1 * var(--len) - 2cqw), 1.1cqw) rotate(-0.9deg); }
      to   { transform: translate(102cqw, -0.4cqw) rotate(-0.9deg); }
    }
    /* Right to left: enter past the right edge, exit past the left (behind
       the curtain), climbing gently as it goes. */
    .flight.rtl { animation-name: sky-plane-fly-rtl; }
    @keyframes sky-plane-fly-rtl {
      from { transform: translate(102cqw, 0.5cqw) rotate(0.5deg); }
      to   { transform: translate(calc(-1 * var(--len) - 2cqw), -0.3cqw) rotate(0.5deg); }
    }
    .craft { position: absolute; inset: 0; }
    .flight.rtl .craft { transform: scaleX(-1); }

    .trail {
      position: absolute;
      top: 50%;
      right: 1.5cqw;              /* gap between the jet and the condensed trail */
      width: calc(100% - 1.5cqw);
      height: var(--trail-h);
      translate: 0 -50%;
      opacity: var(--fade);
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
      width: var(--plane-w);      /* far off: ~17 scene px nose to tail (east) */
      translate: 0 -55%;
      overflow: visible;
    }
    .body { fill: var(--plane); }
    /* The nav lights are ALWAYS on the plane and always blinking (Robb, Dec 21); by day they are simply lost in the
       daylight. They are seen at night, and under a storm's dark sky at any hour (a little weaker by day). */
    .nav { display: none; opacity: 0; }
    .nav.on { opacity: 1; }          /* (switched by a timer, see blink below) */
    .nav-red { fill: #ff4a3a; }
    .nav-white { fill: #fff; }
    .sky-plane-area[data-time='night'] .nav, .sky-plane-area[data-storm='1'] .nav { display: inline; }
    .sky-plane-area[data-storm='1']:is([data-time='morning'], [data-time='afternoon']) .nav { fill-opacity: 0.75; }
    @media (prefers-reduced-motion: reduce) {
      .sky-plane-area { display: none; }
    }
  `,
})
export class SkyPlane {
  /** 'morning' | 'afternoon' | 'evening' | 'night' — picks the look. */
  readonly time = input.required<string>();
  /** A storm: the sky is dark enough for the nav lights to be seen, whatever the hour. */
  readonly storm = input(false);
  /** Which route this instance flies: 'east' (L->R) or 'west' (R->L). */
  readonly route = input<string>('east');
  readonly layers = ['curtain', 'clear'] as const;

  readonly flying = signal(false);
  /** ms already flown when (re)mounting mid-flight → negative animation-delay. */
  readonly elapsed = signal(0);
  /** Which nav light is on: each flashes for 168 ms every 1.4 s, the white one half-way between the red one's flashes.
   *  A timer, not a CSS animation: inside an SVG that cannot run on the compositor, so two dots that change four times
   *  in 1.4 s had the browser restyle and repaint the page on every refresh of the screen, all night long. */
  readonly lit = signal<'red' | 'white' | ''>('');
  private readonly blink = effect(onCleanup => {
    if (!this.flying() || !(this.time() === 'night' || this.storm())) return;
    let id: ReturnType<typeof setTimeout>;
    const turn = () => {
      const p = Date.now() % 1400;
      this.lit.set(p < 168 ? 'red' : p >= 700 && p < 868 ? 'white' : '');
      id = setTimeout(turn, [168, 700, 868, 1400].find(t => t > p)! - p);
    };
    turn();
    onCleanup(() => clearTimeout(id));
  });
  cfg: Route = ROUTES['east'];
  private st = { started: 0, next: 0 };
  private timer?: number;

  constructor() {
    if (typeof window === 'undefined') return;
    // Inputs aren't available in the constructor; start on the next tick.
    queueMicrotask(() => this.init());
    INSTANCES.add(this);
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timer);
      INSTANCES.delete(this);
    });
  }

  private init(): void {
    const key = this.route();
    this.cfg = ROUTES[key] ?? ROUTES['east'];
    this.st = STATE[key] ??= { started: 0, next: 0 };
    const now = Date.now();
    if (this.st.started) {
      if (now - this.st.started < this.cfg.ms) {
        this.elapsed.set(now - this.st.started);    // resume mid-flight
        this.flying.set(true);
        return;
      }
      // Ended while the desk wasn't mounted: settle it as of when it ended.
      this.finish(this.st.started + this.cfg.ms);
      return;
    }
    if (this.st.next) {
      this.schedule();                              // already queued
    } else if (this.cfg.first && !Object.values(STATE).some(v => v.started || v.next)) {
      this.st.next = now + rand(this.cfg.first);    // opens the cycle
      this.schedule();
    }
  }

  /** Queue this route to take off at `at` (wall-clock ms). */
  private queueAt(at: number): void {
    clearTimeout(this.timer);
    this.st.next = at;
    this.schedule();
  }

  private schedule(): void {
    this.timer = window.setTimeout(() => {
      this.st.next = 0;
      this.st.started = Date.now();
      this.elapsed.set(0);
      this.flying.set(true);
    }, Math.max(0, this.st.next - Date.now()));
  }

  onFlightEnd(): void {
    this.finish(Date.now());
  }

  /** This flight is over (at `endedAt`): hand off to the other route. */
  private finish(endedAt: number): void {
    this.flying.set(false);
    this.st.started = 0;
    this.st.next = 0;
    const { route, after } = this.cfg.then;
    const at = endedAt + rand(after);
    const target = [...INSTANCES].find(i => i.route() === route);
    if (target) target.queueAt(at);
    else (STATE[route] ??= { started: 0, next: 0 }).next = at;   // picked up by its init()
  }
}
