import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, signal, viewChild } from '@angular/core';

const W = 1670, H = 200, CQW = 100 / 1670;
/** The cloud sprites (code/public/sky/cloud-<n>.png, from artifacts/make-cloud-sprites.py): [w, h] scene px. */
const SETS: Record<string, [number, number][]> = {
  // the mid-day photo's clouds above the monitor
  cloud: [[140, 40], [142, 63], [216, 57], [86, 27]],
  // the same clouds in evening light (make-cloud-sprites.py)
  'cloud-e': [[140, 40], [142, 63], [216, 57], [86, 27]],
  'cloud-d': [[140, 40], [142, 63], [216, 57], [86, 27]],
  // Each scene's OWN clouds, the photo's pixels untouched (artifacts/make-scene-clouds.py):
  // morning: the one long soft bank in the left window
  'cloud-m': [[194, 42]],
  // morning's moving clouds: 0-7 wisps, 8-10 small puffs, 11 the long soft bank (artifacts/make-morning-clouds.py)
  'cloud-w': [[190, 85], [210, 95], [240, 105], [270, 115], [300, 120], [340, 130], [370, 125], [410, 150], [140, 40], [86, 27], [148, 45], [194, 42], [100, 55], [125, 65], [150, 70], [175, 80]],   // (12-15: feathery tufts, the other kind of wispy)
  // mid-day: the pair, the bank's two halves, the small one, the WHOLE bank, the left window's cumulus
  // (6, 7: the DISTANT clouds, left and right, cut from the picture of the scene Robb made with them in it and told me
  //  to use: artifacts/make-distant-cloud-cutouts.py. Everything built in code read as a cartoon; no stock photo is used)
  'cloud-a': [[140, 40], [142, 63], [216, 57], [86, 27], [420, 66], [148, 45], [203, 161], [276, 111], [395, 108]],   // (8 = the LEFT window's cloud, from the picture Robb sent for it)
  // evening: the cluster, the long bank, the cloud right of it, the small top one, the lower cluster, two sets of low streaks
  'cloud-v': [[119, 62], [240, 63], [141, 35], [90, 32], [96, 34], [206, 24], [126, 18]],
};

/** One deck of clouds: `gap` px between clouds on average (sparse = large),
 *  the band of heights their TOPS may take, their size range, how solid
 *  they are, and how fast the deck goes relative to the weather's speed
 *  (high, near clouds pass quicker than the far ones low over the hills). */
interface Deck { gap: number; y: [number, number]; scale: [number, number]; alpha: [number, number]; speed: number; seed: number;
  /** Which sprites of the set this deck may use (default: all): the big banks stay far, the low streaks low. */
  ids?: number[];
  /** Extra softening for this deck (px blur on top of the sky's): distance. */
  soft?: number;
  /** Re-shaping for this deck only (px), in place of the sky's `warp`. */
  warp?: number;
  /** Stand the cloud ON this y (its foot; scene px) instead of hanging it from `y`: banks on the horizon. No swelling. */
  base?: number;
  /** Its own speed in px/s, whatever the weather's (the far banks barely move, even in wind). */
  abs?: number;
  /** Draw this deck only left of this x (scene px; put it behind a frame). Every slot gets a cloud. */
  clipX?: number;
  /** ONE cloud, standing with its centre at this x (scene px): it does not travel, it only sways a few px. */
  at?: number;
  /** This deck's clouds fade out between these two x (their centre; scene px), in place of the sky's `fade`. */
  fade?: [number, number];
  /** Where the deck's drift starts (scene px), so a cloud is in view at first load. */
  start?: number;
  /** As it crosses between these two x (its centre) the cloud ROLLS BACK on itself (its top left further and further
   *  behind its foot), and a lower mass trails behind it (the sprite mirrored), so its back is never a bare cut edge. */
  spread?: [number, number];
  /** A filler layer: drawn in one piece (no inner rolling), cheaply. */
  plain?: boolean;
  /** Which way the slow re-shaping travels through this layer's clouds: 1 forward (default), -1 backward. */
  /** Each cloud's own speed: the deck's, give or take this fraction. */
  vary?: number;
  /** How far a cloud may sit from its even place in the row, as a fraction of `gap` (default 0.7; smaller = more evenly spread). */
  jit?: number;
  /** Its re-shaping never bends it: it only gets a little thicker and thinner along its length. */
  straight?: boolean;
  /** Over its crossing the cloud's size and proportions change by up to this fraction (each cloud its own way) ... */
  reshape?: number;
  /** ... and it turns into another shape of its deck on the way. */
  into?: boolean;
  /** A wisp is drawn out as it crosses: up to this many times longer, and correspondingly thinner. */
  thin?: number;
  /** Each cloud's own length and thickness: [min, max] multipliers on its width and on its height (drawn separately). */
  len?: [number, number];
  tall?: [number, number];
  dir?: number;
  /** Draw the cloud mirrored. */
  flip?: boolean;
  /** Turn the cloud by this much (radians, clockwise) about the foot of its back end. */
  tilt?: number;
  /** Fade this deck's clouds out toward the mountain ridge of the left window, over this many px above it. */
  ridgeFade?: number; }
/** Per time of day: the decks, and how much the sprites are softened (px blur). */
const SKIES: Record<string, { decks: Deck[]; soft: number; stretch: number; sprite?: string; use?: number; lit?: string; moon?: [number, number, number]; mask?: string; stars?: number; fade?: [number, number]; morph?: boolean; age?: [number, number]; warp?: number; moving?: boolean }> = {
  // MORNING, CLEAR (Robb's brief, Dec 21, second go at moving clouds, one scene at a time; set 'cloud-w',
  // artifacts/make-morning-clouds.py):
  //  - HIGH (from the top of the monitor up): thin WISPS. 2 px/s. They slowly fade away as they cross.
  //  - LOW (over the horizon): small soft PUFFS, the picture's own clouds. 0.5 px/s. They re-shape a little
  //    (`warp`) and then fade away.
  //  - wind: twice as fast (the `speed` input). TEST_SPEED multiplies everything while Robb reviews it.
  // `speed` on a deck is px/s here (the input is 1 clear / 2 wind).
  morning: {
    soft: 0, stretch: 1, sprite: 'cloud-w', moving: true,
    decks: [
      // UPPER LEVEL (Robb's boxes: from the top of the scene down to just above the monitor's top, y ~0-138): the wisps.
      // Short ones and somewhat long ones, nearly straight; each on its own speed; they re-shape slightly and fade
      // out between the monitor's right side and the first palm.
      // (ONE row of them, spread out, Robb: at least ~260 px from one to the next: several in the sky at once is fine (Robb), as long as they are spread out, each at its own height in the level.
      //  Two rows at once put wisps on top of each other.)
      // (VARIED, Robb: short to LONG, 0.6-2.1 x the picture's length; thin to thick, 0.6-1.35 x; anywhere in the level,
      //  top to just above the monitor; two rows, so they are never all at one height or one size)
      { gap: 560, y: [-40, 30], scale: [0.8, 1.1], alpha: [0.85, 1], speed: 2, seed: 29, ids: [0, 1, 2, 3, 4, 5, 6, 7], fade: [860, 1230], warp: 3, vary: 0.1, jit: 0.6, straight: true, reshape: 0.35, into: true, thin: 1.9, len: [0.6, 2.1], tall: [0.6, 1.35] },
      { gap: 760, y: [10, 64], scale: [0.7, 1.0], alpha: [0.8, 1], speed: 2, seed: 43, ids: [0, 1, 2, 3, 4, 5, 6, 7], fade: [840, 1210], warp: 3, vary: 0.12, jit: 0.7, straight: true, reshape: 0.35, into: true, thin: 1.9, len: [0.6, 2.1], tall: [0.6, 1.35] },
      // ... and the small feathery TUFTS, a row of their own: SMALL separate clouds, each on its own speed and
      // re-shaping on its own (Robb: never one big tuft crossing as a single thing: that looked fake).
      { gap: 360, y: [-8, 74], scale: [0.8, 1.2], alpha: [0.85, 1], speed: 2, seed: 37, ids: [12, 13, 14, 15], fade: [860, 1230], warp: 3, vary: 0.14, jit: 0.5, reshape: 0.35, into: true },
      // LOWER LEVEL (y ~145-240, down behind the hills and the monitor): the DEFINED, puffy clouds, the picture's own,
      // bigger than first set and with their own shading; they re-shape slightly and fade out in the same place.
      { gap: 380, y: [112, 140], scale: [0.85, 1.05], alpha: [1, 1], speed: 0.5, seed: 11, ids: [8, 9, 10], fade: [860, 1230], warp: 3, jit: 0.4, vary: 0.2, reshape: 0.3 },   // (at their own size: enlarged, they went soft; a gentler re-shaping keeps their edges)   // (tops at y 112-138: any lower and the hills and the monitor hide them)
    ],
  },
  // Mid-day (Robb's brief, Dec 21): the photo's OWN clouds (cloud-a), in THREE layers.
  //  - DISTANT: cumulus banks on the horizon (see the deck).
  //  - CLOSER, like the original, in TWO layers that pass each other: one at the
  //    picture's own size and the base speed, one a little bigger, higher and faster.
  //  - nothing re-shapes or is softened: the close clouds are defined, as in the original.
  //  - no cloud wears the sky it was cut from as an edge: the sprites' soft edges are
  //    un-mixed from that sky (make-scene-clouds.py), so they blend into whatever sky
  //    is behind them wherever they are.
  afternoon: {
    // (CLOSE clouds are DEFINED, as in the original: no softening, no re-shaping. Only the distant ones are soft, puffy and shifting. Robb)
    soft: 0, stretch: 1, sprite: 'cloud-a', mask: 'afternoon-low',   // (the mask carried down to the skyline, artifacts/make-low-sky-mask.py: the distant clouds stand ON the horizon)
    decks: [
      // DISTANT (Robb's reference, Dec 21): towering cumulus banks sitting LOW ON THE HORIZON, bright billowed
      // tops, the body greying into the haze; they barely move, even in wind (0.1 px/s, always). Before: the
      // photo's clouds enlarged and blurred (rejected).
      // (ONLY in the left window, behind the mountains and rising from them; bigger and softer. Robb)
      // DISTANT, two standing cumulus (they do not travel, they only sway a few px), placed as in Robb's picture:
      //  left: from the curtain's edge down toward the window frame, behind the hills; right: at the far right over the sea.
      // LEFT (Robb, Dec 21, after every billowing bank there was thrown away): a STATIC cloud in the same style as the
      // right-hand one, from the picture he sent for it (cloud-a-8), at 75%. Its tall end stands at the curtain's edge,
      // on the top of the mountain, and it comes down the mountain to the window frame; a second, mirrored copy carries
      // it on behind the curtain to the scene's left edge. It stands where it is (a few px of sway).
      { gap: 300, y: [0, 0], scale: [1.5, 1.5], alpha: [0.75, 0.75], speed: 0.019, abs: 0, seed: 67, ids: [8], base: 226, soft: 0, warp: 0, clipX: 545, at: -6, flip: true, ridgeFade: 42 },
      // (and the cloud carries on, lower, from its front end to BEHIND the window frame: the same cloud again, smaller, behind the main one. Robb's red circle)
      { gap: 300, y: [0, 0], scale: [0.72, 0.72], alpha: [0.75, 0.75], speed: 0.0195, abs: 0, seed: 69, ids: [8], base: 228, soft: 0, warp: 0, clipX: 545, at: 508, tilt: 0.14, ridgeFade: 42 },
      { gap: 300, y: [0, 0], scale: [1.5, 1.5], alpha: [0.75, 0.75], speed: 0.02, abs: 0, seed: 71, ids: [8], base: 224, soft: 0, warp: 0, clipX: 545, at: 336, tilt: 0.19, ridgeFade: 42 },   // (Robb: the front tilted down and the back up, ~11 deg)
      // (RIGHT: none. The standing cloud there, cloud-a-7 at x 1632, was removed at Robb's word, Dec 21.)
      { gap: 520, y: [30, 62], scale: [0.95, 1.05], alpha: [1, 1], speed: 1, seed: 83, ids: [4, 2, 1, 5, 0] },
      { gap: 600, y: [2, 34], scale: [1.0, 1.12], alpha: [1, 1], speed: 1.4, seed: 97, ids: [0, 3, 5, 2] },
    ],
  },
  // Evening: the evening photo's OWN clouds (cloud-v: lit rims, dusky
  // bodies, as painted), each kept near the height it was cut from, where
  // its light is right: the cluster and the small one high, the bank in the
  // middle, the streaks low over the horizon.
  evening: {
    soft: 0, stretch: 1, sprite: 'cloud-v',
    decks: [
      { gap: 310, y: [0, 22], scale: [0.9, 1.12], alpha: [1, 1], speed: 1.25, seed: 131, ids: [0, 3] },
      { gap: 270, y: [26, 46], scale: [0.92, 1.15], alpha: [1, 1], speed: 0.95, seed: 149, ids: [1, 2, 0] },
      { gap: 230, y: [62, 84], scale: [0.9, 1.1], alpha: [1, 1], speed: 0.7, seed: 167, ids: [4, 2] },
      { gap: 190, y: [92, 104], scale: [0.9, 1.15], alpha: [0.95, 1], speed: 0.5, seed: 181, ids: [5, 6] },
    ],
  },
  // Night (Robb: "I won't notice or hardly see the clouds until they get close
  // to the moon and then are highlighted by the light of the moon"). The
  // night sky is EMPTY (base-night.png: the painted clouds taken out, the moon kept); over it drift
  // clouds barely lighter than the dark (cloud-d), and within `moon`'s radius
  // (x, y, radius, scene px) the same clouds are drawn moonlit (cloud-n),
  // strongest right beside the moon and falling away from it.
  // NIGHT HAS NO CLOUDS (Robb, Dec 21: final). The decks below are never drawn (MOVING_CLOUDS is off and night is not
  // a `moving` sky); only the stars and the moon show. Do not turn clouds on for night.
  night: {
    // (fewer and fainter than first shown: Robb, "too much"; and a low deck, so there is movement under the moon too)
    soft: 0.3, stretch: 1.15, sprite: 'cloud-d', lit: 'cloud-n', morph: true, moon: [1574.5, 126, 230], mask: 'evening', stars: 260,
    decks: [
      { gap: 620, y: [6, 50], scale: [1.1, 1.6], alpha: [0.95, 1], speed: 1.25, seed: 211 },
      { gap: 560, y: [56, 104], scale: [1.0, 1.45], alpha: [0.95, 1], speed: 0.9, seed: 223 },
      { gap: 520, y: [118, 152], scale: [0.75, 1.1], alpha: [0.9, 1], speed: 0.6, seed: 239 },
    ],
  },
};

/** Night: how much of a cloud's moonlit copy shows far from the moon (Robb: the
 *  clouds come in from the left like in every other scene, just darker until
 *  they near the moon). 0 = unseen until the moon's window. */
const FAR_LIT = 0.24;

/** Robb's billowing cloud (Dec 21): TEN round, puffy parts, each a round piece of the cloud picture (cloud-a-6) taken
 *  from a different place in it: [centre x, centre y, radius], fractions of the picture's width / height / width. */
const PUFFS: [number, number, number][] = [[0.27, 0.14, 0.13], [0.34, 0.27, 0.14], [0.4, 0.4, 0.14], [0.36, 0.54, 0.14], [0.26, 0.4, 0.12],
  [0.13, 0.62, 0.12], [0.2, 0.72, 0.13], [0.28, 0.78, 0.11], [0.55, 0.63, 0.11], [0.6, 0.7, 0.1]];
/** ONE CLOUD (Robb's two pictures, Dec 21: the overall shape, and the parts he outlined on it): tall and full at the
 *  back, running down into a long low tail at the front. 18 parts, each [x from the cloud's back edge, height of its
 *  centre above the cloud's foot, radius, width/height] in units of the cloud's HEIGHT (the cloud is 2.2 heights long).
 *  A part stays where it is in its cloud. It only grows and shrinks, turns forward or backward and changes shape,
 *  each at its own pace: that is what reshapes the cloud. Only the layout is taken from his picture, no pixels. */
const PUFF_AT: [number, number, number, number][] = [[0.616, 0.808, 0.203, 1.34], [0.315, 0.800, 0.068, 1.06], [0.163, 0.744, 0.056, 1.00], [0.093, 0.584, 0.064, 0.95], [0.400, 0.608, 0.191, 1.26], [0.296, 0.344, 0.199, 1.08], [0.760, 0.488, 0.176, 1.22], [1.032, 0.568, 0.151, 1.11], [0.533, 0.128, 0.134, 1.17], [0.816, 0.248, 0.112, 1.35], [1.037, 0.272, 0.134, 1.17], [1.256, 0.197, 0.084, 1.24], [1.347, 0.352, 0.103, 1.11], [1.419, 0.456, 0.098, 1.11], [1.523, 0.312, 0.062, 1.04], [1.656, 0.224, 0.087, 1.14], [1.840, 0.192, 0.075, 1.17], [2.032, 0.184, 0.067, 1.20]];
const PUFF_ORDER = PUFF_AT.map((_, q) => q).sort((a, b) => PUFF_AT[b][2] - PUFF_AT[a][2]);   // (the big parts first, the small ones over them)
/** The ridge of the hills in the left window: its y every 10 px from x 290 to 540 (measured in the mid-day original). */
const RIDGE = [160, 162, 163, 163, 165, 165, 165, 165, 169, 172, 173, 174, 175, 177, 181, 182, 185, 185, 187, 190, 190, 191, 191, 192, 192, 192];
/** Robb's red line (scene px), second version (Dec 21): the edge the bank's tops keep to. It starts high, near the top
 *  of the window behind the curtain, and runs down in one long slope to the window frame just above the water. (His
 *  first line started much lower, y 73: the clouds had no room.) */
const LINE_TOP = 19;
const lineY = (x: number): number => {
  // (third version: TAPERED. It drops away sooner through the middle and then runs low and nearly level to the frame)
  const LX = [288, 308, 346, 380, 412, 445, 478, 515], LY = [LINE_TOP, 22, 44, 76, 110, 134, 148, 158];
  for (let q = 0; q < LX.length - 1; q++) if (x < LX[q + 1]) return LY[q] + (LY[q + 1] - LY[q]) * Math.max(0, (x - LX[q]) / (LX[q + 1] - LX[q]));
  return LY[LY.length - 1];
};

/** The drifting clouds, in every scene: OFF (Robb, Dec 21: remove them all, 'horrific at the moment'). The decks stay
 *  defined above; only the clouds that stand still (abs: 0: mid-day's two distant ones) are drawn. true brings them back. */
const MOVING_CLOUDS = false;
/** While Robb reviews a scene's clouds they travel this many times too fast, to see the whole run quickly. 1 = real speed. */
const TEST_SPEED = 1;
/** Different on every page load: the moving skies' clouds (which shape, size, height, speed, where) are drawn from it,
 *  so no two visits open on the same sky. */
const VISIT = Math.floor(Math.random() * 9000);

/** How far each deck has drifted (scene px), module scope: the sky keeps its place across page trips. */
const drift: Record<string, number[]> = {};
let driftAt = 0;
const rnd = (k: number, s: number) => { const v = Math.sin(k * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };

/**
 * The drifting sky, version 2 (Dec 2026): an EMPTY sky (sky/base-<time>.png,
 * the photo's sky with its clouds taken out) and, over it, real clouds as
 * sprites, each a whole cloud with its own soft edge. Every cloud that
 * comes by is its own draw: its own sprite, size, height, mirroring and
 * strength (all from a hash of its index, so the sky is the same for every
 * visitor but never a repeating reel), and the decks go at different
 * speeds, so they pass one another. Nothing is cut from behind frames or
 * filled in: that is what every earlier version got wrong.
 * A 2D canvas (a handful of images), masked to the open sky by
 * sky/mask-<time>.png; mounted after the palm clean plate. Off under
 * reduced motion.
 */
@Component({
  selector: 'app-sky-sprites',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #cv class="sky" aria-hidden="true"></canvas><canvas #was class="was" aria-hidden="true"></canvas><canvas #cur class="cur" aria-hidden="true"></canvas>`,
  host: { '[class.on]': 'ready() && !hidden()', '[style.--m]': 'maskUrl()', '[style.--gm]': 'glassUrl()' },
  styles: `
    :host { position: absolute; left: 0; top: 0; width: 100%; height: ${H * CQW}cqw; pointer-events: none; opacity: 0; }
    /* (in and out on the weather's own 1.2 s: it used to be cut off at once when a storm or fog came in) */
    :host { transition: opacity 1.2s ease; }
    :host(.on) { opacity: 1; }
    /* the sky as it WAS, faded out over the sky as it is now: a change of time of day or of rain's cloudless sky is a
       dissolve, in step with the scene's own, never a cut (the canvas is opaque: redrawn at once it jumped ahead) */
    .was { position: absolute; inset: 0; opacity: 0; -webkit-mask: var(--wm) 0 0 / 100% 100% no-repeat; mask: var(--wm) 0 0 / 100% 100% no-repeat; -webkit-mask-mode: luminance; mask-mode: luminance; }
    canvas { display: block; width: 100%; height: 100%; }
    .sky {
      -webkit-mask: var(--m) 0 0 / 100% 100% no-repeat; mask: var(--m) 0 0 / 100% 100% no-repeat;
      -webkit-mask-mode: luminance; mask-mode: luminance;
    }
    /* The far banks seen THROUGH the sheer curtain (Robb: they are behind the curtains too): the same
       clouds, softened by the fabric and at the strength the glass mask gives the view behind it (32%).
       Mask: the glass mask, minus the open sky the main canvas already draws, left of the frame only. */
    .cur {
      position: absolute; inset: 0; filter: blur(0.3cqw);
      /* (the fabric only: its leaning edge, a touch inside it; not below the ridge. Lightens the fabric
         (screen), so the weave's threads stay; at the glass mask's 32% the cloud could not be seen at all) */
      clip-path: polygon(0 0, 18.2% 0, 16% 100%, 0 100%);
      mix-blend-mode: screen; opacity: 0.38;
      -webkit-mask-image: linear-gradient(to bottom, #000 48%, transparent 80%), linear-gradient(#000, #000), var(--m);
      mask-image: linear-gradient(to bottom, #000 48%, transparent 80%), linear-gradient(#000, #000), var(--m);
      -webkit-mask-size: 100% 100%; mask-size: 100% 100%;
      -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat;
      mask-mode: alpha, alpha, luminance;
      -webkit-mask-composite: source-in, source-out; mask-composite: intersect, subtract;
    }
    @media (prefers-reduced-motion: reduce) { :host { display: none; } }
  `,
})
export class SkySprites {
  readonly time = input.required<string>();
  readonly hidden = input(false);
  /** Scene px / s: very slow on a clear or rainy day, quicker in wind. */
  readonly speed = input(2.2);
  /** Rain (Robb): the clear sky with NO clouds and no stars; the greyish hue over it is weather.ts's `.wet`. */
  readonly overcast = input(false);
  readonly ready = signal(false);
  private readonly cv = viewChild.required<ElementRef<HTMLCanvasElement>>('cv');
  private readonly cur = viewChild.required<ElementRef<HTMLCanvasElement>>('cur');
  private readonly was = viewChild.required<ElementRef<HTMLCanvasElement>>('was');
  /** Keep the sky as it is now on top, and fade it away over `ms`: call just before the picture underneath changes. */
  private dissolve(ms: number, ease: string): void {
    if (!this.ready()) return;
    const c = this.cv().nativeElement, w = this.was().nativeElement;
    if (!c.width) return;
    w.width = c.width; w.height = c.height; w.getContext('2d')?.drawImage(c, 0, 0);
    w.style.setProperty('--wm', this.shownMask);
    w.style.transition = 'none'; w.style.opacity = '1'; void w.offsetWidth;
    w.style.transition = `opacity ${ms}ms ${ease}`; w.style.opacity = '0';
  }
  private shownMask = '';
  private wasOvercast = false;
  private base: HTMLImageElement | null = null;
  private sprites: HTMLImageElement[] = [];
  private lit: HTMLImageElement[] = [];
  private off: HTMLCanvasElement | null = null;
  private loadedFor = '';
  private bank: HTMLCanvasElement | null = null;
  private ridge: HTMLCanvasElement | null = null;
  private tmp: HTMLCanvasElement | null = null;
  private cover = 0;
  glassUrl(): string { return `url(/glass/mask-${this.time()}.png)`; }
  maskUrl(): string { return `url(/sky/mask-${SKIES[this.time()]?.mask ?? this.time()}.png)`; }
  private raf = 0;
  private load = 0;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const vis = () => (document.hidden ? this.stop() : this.start());
      document.addEventListener('visibilitychange', vis);
      destroyRef.onDestroy(() => { document.removeEventListener('visibilitychange', vis); this.stop(); });
      this.fetch(this.time());
    });
    effect(() => { const t = this.time(); if (this.sprites.length) this.fetch(t); });
  }

  private fetch(time: string): void {
    const id = ++this.load;
    // (not hidden while the new time's pictures arrive: the landing has them loaded before it changes the time, so this
    //  takes a moment, and the old sky stays up for it, under the scene's crossfade, instead of blinking off and fading back)
    if (!SKIES[time]) { this.ready.set(false); return; }
    const img = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
    const sk = SKIES[time], set = sk.sprite ?? 'cloud', n = SETS[set].length;
    Promise.all([img(`/sky/base-${time}.png`), ...SETS[set].map((_, i) => img(`/sky/${set}-${i}.png`)), ...(sk.lit ? SETS[set].map((_, i) => img(`/sky/${sk.lit}-${i}.png`)) : [])]).then(([b, ...s]) => {
      if (id !== this.load) return;
      if (this.loadedFor && this.loadedFor !== time) this.dissolve(700, 'var(--ease-soft)');
      this.base = b; this.sprites = (s as HTMLImageElement[]).slice(0, n); this.lit = (s as HTMLImageElement[]).slice(n);
      this.loadedFor = time; this.shownMask = this.maskUrl();
      this.draw(); this.ready.set(true); this.start();
    }, () => { /* no assets: the still sky shows */ });
  }

  private draw(): void {
    const sky = SKIES[this.time()], c = this.cv().nativeElement, base = this.base;
    if (!sky || (!base && !sky.moon)) return;
    // (only with THIS time's pictures in hand. Between a change of time and their arrival the old time's were drawn
    //  with the new time's layout: a missing picture threw half-way through a clipped layer, the clip was never
    //  undone, and from then on only the left 545 px of the sky were ever redrawn: the night sky and its moon stayed
    //  in the middle and right windows after switching to day. Found Dec 21.)
    if (this.loadedFor !== this.time()) return;
    const SPRITES = SETS[sky.sprite ?? 'cloud'].slice(0, sky.use ?? 99), ALL = SPRITES.map((_, n) => n);
    const k = Math.min(devicePixelRatio || 1, 2) * c.clientWidth / W;
    const w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const g = c.getContext('2d')!;
    (g as CanvasRenderingContext2D & { reset?: () => void }).reset?.();   // (and no state can leak from one frame to the next)
    const now = performance.now(), sec = driftAt ? Math.min(2, (now - driftAt) / 1000) : 0, dt = sec * this.speed();
    driftAt = now;
    // (a moving sky starts somewhere different on every visit: each deck a random way along its endless row. Robb)
    const d = (drift[this.time()] ??= sky.decks.map(dk => (dk.start ?? 0) + (sky.moving ? Math.random() * 60000 : 0)));
    const ts = now / 1000;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.globalAlpha = 1; g.filter = 'none'; g.imageSmoothingQuality = 'high';
    if (base) g.drawImage(base, 0, 0, W, H); else g.clearRect(0, 0, W, H);
    const oc = this.overcast();
    if (oc !== this.wasOvercast) { this.wasOvercast = oc; if (this.loadedFor) this.dissolve(1200, 'ease'); }   // (rain's sky comes and goes over the weather's 1.2 s)
    if (sky.stars && !oc) {
      // STARS, drawn UNDER the clouds (Robb: realism): the whole sky has them
      // now that it is clear, a passing cloud hides the ones behind it, and
      // they come back out as it moves on. More of the faint ones than the
      // bright; thinned out toward the moon (its glow drowns them) and toward
      // the horizon (haze); each twinkles on its own slow rhythm.
      const [mx, my] = sky.moon ?? [-999, -999];
      for (let n = 0; n < sky.stars; n++) {
        const r = (j: number) => rnd(n, 900 + j);
        const x = r(0) * W, y = Math.pow(r(1), 1.25) * 176;
        const near = Math.hypot(x - mx, y - my);
        if (near < 60 + r(2) * 150 || r(3) < (y - 120) / 90) continue;
        const mag = Math.pow(r(4), 2.6);                          // few bright, many faint
        const tw = 0.78 + 0.22 * Math.sin(ts * (0.5 + r(5) * 1.4) + r(6) * 6.283);
        g.globalAlpha = Math.min(1, (0.28 + 0.72 * mag) * tw);
        g.fillStyle = r(7) < 0.2 ? '#ffe9cf' : r(7) < 0.5 ? '#cfe0ff' : '#f2f6ff';
        const rad = 0.42 + 0.75 * mag;
        g.beginPath(); g.arc(x, y, rad, 0, 6.283); g.fill();
      }
      g.globalAlpha = 1;
    }
    g.filter = `blur(${(sky.soft * k).toFixed(2)}px)`;
    // far decks first, so the nearer clouds pass in front of them
    let cover = 0;
    const paint = (g: CanvasRenderingContext2D, sprites: HTMLImageElement[], move: boolean, only?: (dk: Deck) => boolean) => sky.decks.map((deck, i) => ({ deck, i })).filter(e => (MOVING_CLOUDS || sky.moving || e.deck.abs === 0) && (!only || only(e.deck))).sort((a, b) => a.deck.speed - b.deck.speed).forEach(({ deck, i }) => {
      if (move) d[i] += deck.abs != null ? sec * deck.abs : dt * deck.speed * (sky.moving ? TEST_SPEED : 1);
      const dsoft = sky.soft + (deck.soft ?? 0);
      g.filter = `blur(${(dsoft * k).toFixed(2)}px)`;
      if (deck.clipX != null) { g.save(); g.beginPath(); g.rect(0, 0, deck.clipX, H); g.clip(); }
      // (a SOFTENED billowing bank, Robb: the whole layer is drawn on a canvas of its own and laid down once through a blur.
      //  Blurring each of its ~100 parts separately would cost far too much.)
      const real = g, softBank = !!deck.ridgeFade;
      if (softBank) {
        const bc = (this.bank ??= document.createElement('canvas'));
        if (bc.width !== w || bc.height !== h) { bc.width = w; bc.height = h; }
        g = bc.getContext('2d')!; g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = 1; g.filter = 'none'; g.clearRect(0, 0, W, H);
      }
      const span = 1500;                                           // widest a cloud can be drawn
      const one = deck.at != null;
      // (`vary`: every cloud of the deck has its own speed, so the range of clouds that can be in view is a little wider)
      const vy = deck.vary ?? 0;
      for (let n = one ? 0 : Math.floor((d[i] - (W + span) / (1 - vy)) / deck.gap); n <= (one ? 0 : Math.floor((d[i] + span / (1 - vy)) / deck.gap)); n++) {
        const r = (j: number) => rnd(n, deck.seed + (sky.moving ? VISIT : 0) + j);
        if (r(7) < 0.18 && deck.clipX == null && !one) continue;                                // now and then no cloud at all: a longer clear stretch
        const ids = deck.ids ?? ALL, id = ids[Math.floor(r(1) * ids.length)], sc = deck.scale[0] + r(2) * (deck.scale[1] - deck.scale[0]);
        // Clouds CHANGE as they go (Robb): each one slowly turns into another
        // shape and back (a cross-fade between two real clouds, on its own
        // period of 1-3 minutes), swells and flattens a little, and thins
        // and thickens. All of it slow and smooth: seen at a glance nothing
        // moves but the drift; look back a minute later and the formation
        // is not the one that came in.
        const ph = r(9) * 6.283, per = 45 + r(10) * 60, w2 = 6.283 / per;
        // (held near one shape or the other most of the time: half-way between two shapes a cloud is a double image, a smear)
        const m0 = 0.5 - 0.5 * Math.cos(ts * w2 + ph), m1 = m0 * m0 * (3 - 2 * m0), mix = m1 * m1 * (3 - 2 * m1);
        const id2 = ids[(ids.indexOf(id) + 1 + Math.floor(r(11) * (ids.length - 1))) % ids.length];
        const lenK = deck.len ? deck.len[0] + r(18) * (deck.len[1] - deck.len[0]) : 1, tallK = deck.tall ? deck.tall[0] + r(19) * (deck.tall[1] - deck.tall[0]) : 1;
        let sw = SPRITES[id][0] * sc * lenK * sky.stretch * (0.9 + r(5) * 0.3) * (1 + 0.13 * Math.sin(ts * w2 / 1.3 + ph * 2));
        let sh = SPRITES[id][1] * sc * tallK * (0.85 + r(6) * 0.3) * (1 + 0.16 * Math.sin(ts * w2 / 0.9 + ph * 3));
        // EACH CLOUD ON ITS OWN (Robb): its own speed, the deck's give or take `vary` (2 px/s +-0.2 for the wisps), so
        // clouds at any height drift apart and catch one another up instead of travelling as a fixed row
        // (measured from where the cloud COMES IN: its own speed then moves it at most a tenth of the way it has
        //  travelled from its even place in the row. Applied to the whole drift since the page opened, the row's
        //  spacing was lost after a while and the wisps bunched together: Robb's picture of three in a clump.)
        const fs = 1 + vy * (2 * r(15) - 1);
        let x = (d[i] - (n * deck.gap + r(0) * deck.gap * (deck.jit ?? 0.7))) * fs - sw / 2, y = deck.y[0] + r(3) * (deck.y[1] - deck.y[0]) + 3 * Math.sin(ts * w2 / 1.7 + ph);
        if (deck.base != null) { sw = SPRITES[id][0] * sc * (one ? 1 : 0.9 + r(5) * 0.3); sh = SPRITES[id][1] * sc; x = one ? deck.at! - sw / 2 + 5 * Math.sin(ts / 75) : d[i] - (n * deck.gap + r(0) * deck.gap * 0.7) - sw / 2; y = deck.base - sh; }
        let lean = 0;
        if (deck.spread) {
          // (Robb: the top gets shorter as it moves out, the front edge is pulled forward)
          const pr = Math.max(0, Math.min(1, (x + sw / 2 - deck.spread[0]) / (deck.spread[1] - deck.spread[0])));
          // lower and lower as it goes (to 40% of its height), leaning further forward, sinking with the ridge
          // (the cloud as a whole only leans forward and sinks a little; what gets smaller and fades is each PART, by where IT is: see put)
          y = deck.base! - sh + 16 * pr; lean = 0.34 * pr;
        }
        // A REAL CHANGE OF SHAPE over the crossing (Robb: start and finish must differ; a small wobble is not morphing).
        // `turn`: how far along its way the cloud is, 0 where it comes out from behind the curtain .. 1 where it fades.
        let turn = 0;
        if (deck.reshape) {
          const u0 = Math.max(0, Math.min(1, (x + sw / 2 - 280) / 860)); turn = u0 * u0 * (3 - 2 * u0);
          const cxm = x + sw / 2, cym = y + sh / 2;
          if (deck.thin) {
            // HOW a wisp changes on its way across is its own (Robb: variety). One of three, by its thickness and by chance:
            //  - a THICK one is drawn out: it ends longer and thinner, as the wind pulls it apart;
            //  - a THIN one stretches out and FILLS a little near the end, before it fades;
            //  - some simply lengthen a little and keep their thickness.
            const amt = 0.45 + 0.55 * r(16), kind = tallK > 1.05 ? 0 : tallK < 0.82 ? 1 : (r(17) < 0.5 ? 0 : r(17) < 0.8 ? 1 : 2);
            if (kind === 0) { const pull = 1 + (deck.thin - 1) * amt * turn; sw *= pull; sh /= Math.sqrt(pull) * (1 + 0.25 * turn); }
            else if (kind === 1) { sw *= 1 + (deck.thin - 1) * 0.8 * amt * turn; sh *= 1 + 0.55 * amt * turn * turn; }
            else sw *= 1 + 0.35 * amt * turn;
          } else {
            // it grows or shrinks, and gets longer or flatter, by up to ~30%, its own way
            sw *= 1 + deck.reshape * (2 * r(16) - 1) * turn; sh *= 1 + deck.reshape * (2 * r(17) - 1) * turn;
          }
          x = cxm - sw / 2; y = cym - sh / 2;
        }
        if (x > W + 10 || x + sw < -10) continue;
        const fd = deck.fade ?? sky.fade, gone = fd ? Math.max(0, Math.min(1, (x + sw / 2 - fd[0]) / (fd[1] - fd[0]))) : 0;
        const a = (1 - gone * gone * (3 - 2 * gone)) * (deck.alpha[0] + r(4) * (deck.alpha[1] - deck.alpha[0])) * (0.84 + 0.16 * (0.5 + 0.5 * Math.sin(ts * w2 / 2.3 + ph * 5)));   // (gently: thinned further, the signed-off morning clouds went faint)
        if (move && sky.moon) {
          // how much of the moon this cloud covers (its solid middle taken as an ellipse)
          const ex = (sky.moon[0] - (x + sw / 2)) / (sw * 0.27), ey = (sky.moon[1] - (y + sh / 2)) / (sh * 0.27), e = ex * ex + ey * ey;
          cover = 1 - (1 - cover) * (1 - a * Math.max(0, Math.min(1, (1.15 - e) / 0.8)));
        }
        const put = (k2: number, al: number, flip: boolean) => {
          if (al < 0.02) return;
          // the second shape at its OWN size, on the same centre (stretched to the first one's width, a small
          // cloud turning into the bank was drawn three times too big: a huge soft blob)
          const w2 = k2 === id ? sw : sw * SPRITES[k2][0] / SPRITES[id][0], h2 = k2 === id ? sh : sh * SPRITES[k2][1] / SPRITES[id][1];
          const x2 = x + (sw - w2) / 2, y2 = y + (sh - h2) / 2;
          if (deck.spread) {
            // A cloud with MOVEMENT INSIDE IT (Robb): the cloud itself, and on it FIVE soft-edged parts of the same picture
            // (PUFFS: centre x, y and radius as fractions of the picture), each on its own clock: growing and shrinking,
            // turning forward or backward (rolling), shifting a little, all within its own space. Where a part swells
            // past the outline the cloud billows out there. Each part is one image draw, so a whole bank of these is
            // cheap (redrawing clouds row by row, tried first, took the page down to a few frames a second).
            // ONE BIG PUFFY CLOUD FROM THE TEN, changing as it goes (Robb's concept):
            //  - every part swells and shrinks as the cloud moves forward, each at ITS OWN speed and by its own amount,
            //    and ROLLS as it does, forward or backward, again at its own speed: nothing in a cloud moves in step;
            //  - coming down the mountains toward the window frame they all get smaller (the red line, `lineY`), and
            //    whatever its size, a part is TINY and faded away by the time it reaches the ocean at the frame;
            //  - each is lit from the upper left with a soft sky-blue shade round its lower right, so there is blue
            //    in the folds where parts overlap (the two large ones most of all): depth.
            g.filter = 'none';
            g.save();
            const base = deck.base!, Hc = 196 * sc, x0c = x2 + w2 / 2 - 1.1 * Hc;      // the cloud's back edge
            const p0 = Math.max(0, Math.min(1, (x2 + w2 / 2 - deck.spread[0]) / (deck.spread[1] - deck.spread[0])));
            for (const i5 of PUFF_ORDER) {
              // PARTS COME AND GO (Robb): each part lives 28-60 s on its own clock: it fades in, billows, and fades right out;
              // then a NEW part fades in in its place, with a new position, size, shape and texture (`gen` counts its lives).
              const r0 = (j: number) => rnd(n * 23 + i5, deck.seed + 500 + j), lt = ts / (28 + 32 * r0(18)) + r0(19), gen = Math.floor(lt), lf = lt - gen;
              const lk = Math.max(0, Math.min(1, Math.min(lf, 1 - lf) / 0.22)), life = lk * lk * (3 - 2 * lk);
              const rr = (j: number) => rnd(n * 23 + i5 + gen * 131, deck.seed + 500 + j);
              // (shapes kept NEAR ROUND: stretched into long ovals and turned, the enlarged cloud texture smeared into streaks,
              //  'a dirty ribbon' (Robb). Width/height held within 0.88-1.14, the reshaping within +-7%.)
              // NO TWO CLOUDS ALIKE (Robb: it looked like one video on repeat; every cloud had the same layout). Per cloud:
              // its own length and height. Per part, in every cloud: its own place (shifted up to ~11% of the cloud's
              // height sideways, 78-122% in height), its own size (75-135%), its own proportions, and its own piece
              // of the cloud texture (q, above). The overall idea (tall at the back, a long low tail) is all that stays.
              const cl = (j: number) => rnd(n, deck.seed + 900 + j), [ax0, up0, size0, asp0] = PUFF_AT[i5];
              const ax = 1.1 + (ax0 - 1.1) * (0.8 + 0.5 * cl(0)) + (rr(14) - 0.5) * 0.22, up = up0 * (0.82 + 0.4 * cl(1)) * (0.78 + 0.44 * rr(15));
              const size = size0 * (0.75 + 0.6 * rr(16)), asp = Math.max(0.86, Math.min(1.17, asp0 * (0.85 + 0.3 * rr(17))));   // (near round: stretched, every bump became a long oval, like scales)
              // Each PART by where IT is on the way down (never the cloud as one thing): as big as the red line allows
              // there, so the back of a cloud is still tall while its front is already low
              const px = x0c + ax * Hc;
              // (drawn from beyond the scene's LEFT EDGE on: the clouds are seen through the sheer curtain, so a part that
              //  first appeared at x 235 popped into view behind it. Robb: they are made off the far left and move in.)
              if (px < -90 || px > 560) continue;
              // (each pass draws only what it can show: the main canvas is masked to the open sky, from the curtain's edge
              //  on; the copy seen through the curtain only needs what is behind the fabric, and there only the parts'
              //  white bodies, soft as it is. Drawing everything twice halved the frame rate.)
              if (move ? px < 215 : px > 380) continue;
              const fit = Math.max(0.2, Math.min(1, (base - lineY(px)) / (base - LINE_TOP)));
              const end = Math.max(0, Math.min(1, (px - 462) / 56)), tiny = 1 - 0.4 * end * end * (3 - 2 * end);   /* (to 60%, not 30%: smaller than that the parts sank below the horizon before the frame, and the bank ended short of it) */   // tiny by the ocean
              const fo = Math.max(0, Math.min(1, (px - 545) / 12)), pa0   /* (Robb: NO fade at the ocean / window frame. Parts run on, solid, behind the frame, which hides them; this only ends them out of sight) */   /* (Robb: carried right TO the window frame, x ~512, fading only as it gets there; the frame hides the rest) */ = al * (1 - fo * fo * (3 - 2 * fo));          // ... and faded
              const pa = pa0 * life;
              if (pa < 0.02) continue;
              // its own growth: 1.2 to 3.4 swells over the crossing, by 18-38%, starting anywhere in its swing
              // BILLOWING (Robb: movement INSIDE the cloud, it must not travel as one object). Every part SWELLS and SUBSIDES
              // all the time, on its own clock (a swing every 8-17 s: FASTER than the cloud travels, Robb), between a small and a large size: the parts
              // outlined large START large and go small (to 45%), the ones outlined small START small and grow large
              // (to 2.1x), then back, for ever. So at any moment some are rising through the cloud as others sink back.
              const big0 = size0 > 0.13, swing = 0.5 - 0.5 * Math.cos(ts * 6.283 / (8 + 9 * rr(1)) + (big0 ? 0 : 3.1416) + (rr(2) - 0.5) * 2.2);   // 0 small .. 1 large
              // (slower and smaller than first set, 16-34 s and 60% / 1.7x: quick, deep swings drowned the travel, the bank
              //  looked as if it stood in one place pumping. Robb)
              const grow = big0 ? 0.6 + 0.4 * swing : 1 + 0.7 * swing;
              // (1.75 x the outlined size: his outlines mark the billows, the cloud between them is solid, so the parts must
              //  overlap deeply. At the outlined size they stood apart as loose puffs with sky between. They get lower
              //  faster than they get smaller, sqrt(fit), so the bank stays closed on its way down.)
              const rad = Hc * size * 1.35 * grow * Math.sqrt(fit) * tiny;
              // NO PART EVER STANDS APART (Robb). A part sinks toward the cloud's foot in step with how small it has become
              // (as the parts shrank near the frame but kept their height, one was left floating above the rest), and
              // its top is never more than a third of its own radius above the line.
              const py = Math.max(base - up * Hc * fit * tiny, lineY(px) + 0.67 * rad);
              // its own roll: 0.5 to 2.6 rad over the crossing, plus a slow rocking
              // ... and ROLLS as it does: forward for some, backward for others, with the swing (up to ~70 deg), plus a slow turn on the way down
              // ROLLING FORWARD ONLY (Robb: no part ever rolls backward): each part turns steadily forward, the way the bank
              // travels, at its own speed (a full turn every 35-80 s), a little faster while it is swelling
              const ang = ts * 6.283 / (35 + 45 * r0(5)) + 0.35 * swing + r0(6) * 6.283;
              // EVERY PART IS MADE ON THE FLY (Robb: no cut-out pictures; he could see their odd shapes). A part is a soft
              // white puff built from 6-8 round lobes of random size set round a centre: a lumpy, rounded, potato-like
              // shape, different for every part and every life of it. Each lobe is white, lit from the upper left, with
              // a pale sky-blue rim on its shaded side only, so there is a little shading in the folds between lobes
              // and parts, and no sky through the middle. Nothing is taken from any image.
              const ov = (0.03 + 0.04 * rr(8)) * Math.sin(ts * 6.283 / (13 + 12 * rr(9)) + rr(10) * 6.283);
              g.save(); g.translate(px, py); g.rotate(ang); g.scale(asp * (1 + ov), (1 - ov) / asp);
              g.globalAlpha = Math.min(1, pa);
              const lx = Math.cos(-ang) * -0.22 - Math.sin(-ang) * -0.78, ly = Math.sin(-ang) * -0.22 + Math.cos(-ang) * -0.78;   // (light mostly from ABOVE: the tops and the upper right edges are white against the sky, the shade is underneath)   // the light, in the part's own turned frame
              // CAULIFLOWER (Robb), not potatoes: a part is a solid white mass with MANY small round bumps crowding its
              // edge (10-14 of them, a quarter to a third of its size), so its outline is knobbly like a floret. And NO
              // shadow round each bump or each part: the whole part carries ONE smooth shade, white on its lit upper-left
              // running to a soft sky blue on its lower-right. Where a part lies in front of another, its bright side
              // meets the shaded side of the one behind: that is all the edge there is, as on a real cumulus.
              const sh = g.createLinearGradient(lx * rad * 1.15, ly * rad * 1.15, -lx * rad * 1.15, -ly * rad * 1.15);
              sh.addColorStop(0, '#fff'); sh.addColorStop(0.42, '#fff'); sh.addColorStop(0.72, 'rgb(221,234,250)'); sh.addColorStop(1, 'rgb(186,212,244)');   // (the RIGHT-hand cloud's colours: pure white, shading to 186,212,244)
              g.fillStyle = sh;
              g.beginPath(); g.arc(0, 0, rad * 0.7, 0, 6.283); g.fill();
              // DEFINITION INSIDE (Robb: they looked too solid). The bumps are florets in their own right: 10-14 round the
              // edge and 5-8 more across the face of the part, each white on top and shading to a pale blue underneath
              // (its own one-sided shade, never a ring). A bump's white top over the blue underside of the one above it
              // is what shows the billows inside the cloud.
              const nl = 10 + Math.floor(rr(30) * 5), ni = 5 + Math.floor(rr(29) * 4);
              for (let l = 0; l < nl + ni; l++) {
                const inner = l >= nl;
                const la = inner ? rr(31 + l) * 6.283 : l / nl * 6.283 + rr(31 + l) * 0.5;
                const ld = rad * (inner ? 0.08 + 0.4 * rr(51 + l) : 0.52 + 0.2 * rr(51 + l)), lr = rad * (inner ? 0.2 + 0.14 * rr(71 + l) : 0.24 + 0.14 * rr(71 + l));
                const cx = Math.cos(la) * ld, cy = Math.sin(la) * ld;
                const bg = g.createLinearGradient(cx + lx * lr * 1.25, cy + ly * lr * 1.25, cx - lx * lr * 1.25, cy - ly * lr * 1.25);
                bg.addColorStop(0, '#fff'); bg.addColorStop(0.58, '#fff'); bg.addColorStop(0.84, 'rgb(226,237,250)'); bg.addColorStop(1, 'rgb(198,220,246)');   // (gentle: stronger, with crisp edges, the bumps read as scales)
                g.fillStyle = bg; g.beginPath(); g.arc(cx, cy, lr, 0, 6.283); g.fill();
              }
              g.restore();
            }
            g.restore();
            return;
          }
          if (sky.age || (deck.warp ?? sky.warp)) {
            const A = deck.warp ?? sky.warp ?? 0, pa = sky.age ? Math.max(0, Math.min(1, (x + sw / 2 - sky.age[0]) / (sky.age[1] - sky.age[0]))) : 0, old = pa * pa * (3 - 2 * pa);
            const tmp = (this.tmp ??= document.createElement('canvas')), im = sprites[k2];
            const W2 = Math.ceil(w2 * k), H2 = Math.ceil((h2 + 2 * A) * k);
            if (tmp.width < W2 || tmp.height < H2) { tmp.width = Math.max(tmp.width, W2); tmp.height = Math.max(tmp.height, H2); }
            const t = tmp.getContext('2d')!;
            t.setTransform(1, 0, 0, 1, 0, 0); t.globalCompositeOperation = 'source-over'; t.globalAlpha = 1; t.clearRect(0, 0, tmp.width, tmp.height);
            if (flip) t.setTransform(-1, 0, 0, 1, W2, 0);
            // (strips on WHOLE device pixels, edge to edge: overlapped or on fractions, their joins showed as faint upright lines)
            // (a STRONG re-shaping, A > 4, uses thin strips and long, smooth waves across the cloud: with the fine waves of
            //  the subtle one, neighbouring strips moved apart and the cloud was shredded into upright slivers)
            const big = A > 4, sp = big ? Math.max(2, Math.round(1.5 * k)) : Math.max(3, Math.round(5 * k)), n = Math.ceil(W2 / sp), f = im.naturalWidth / W2;
            const u = big ? sp / k : 1, f1 = big ? 0.034 : 0.35, f2 = big ? 0.021 : 0.22, f3 = big ? 0.027 : 0.26;
            for (let q = 0; q < n; q++) {
              // (`straight`: NO bending, ever. Robb: no waving wisps. Such a cloud only swells and thins along its length.)
              const dy = (deck.straight ? 0 : 1) * A * k * (0.6 * Math.sin(ts * 0.11 + (big ? -(deck.dir ?? 1) : 1) * q * u * f1 + ph) + 0.4 * Math.sin(ts * 0.07 - q * u * f2 + ph * 2));   // (big: both waves travel FORWARD through the cloud)
              const vs = big ? 1 - 0.03 * A * (0.5 + 0.5 * Math.sin(ts * 0.09 - q * u * f3 + ph * 3)) : 1 + 0.03 * A * Math.sin(ts * 0.09 + q * u * f3 + ph * 3), hh = h2 * k * vs, dw = Math.min(sp, W2 - q * sp);
              t.drawImage(im, q * sp * f, 0, dw * f, im.naturalHeight, q * sp, big ? 2 * A * k + Math.abs(dy) * 0 + (dy + A * k) * 0.5 + (h2 * k - hh) : A * k + dy + (h2 * k - hh) / 2, dw, hh);
            }
            if (old > 0.01) {      // toward the haze's white, on the cloud's own pixels only
              t.setTransform(1, 0, 0, 1, 0, 0); t.globalCompositeOperation = 'source-atop';
              t.fillStyle = `rgba(240,243,246,${(0.9 * old).toFixed(3)})`; t.fillRect(0, 0, W2, H2);
            }
            g.filter = dsoft + old > 0.01 ? `blur(${((dsoft + 2.4 * old) * k).toFixed(2)}px)` : 'none';
            g.globalAlpha = Math.min(1, al);
            g.drawImage(tmp, 0, 0, W2, H2, x2, y2 - A, w2, h2 + 2 * A);
            return;
          }
          g.globalAlpha = Math.min(1, al);
          if (flip) { g.save(); g.translate(x2 + w2, y2); g.scale(-1, 1); g.drawImage(sprites[k2], 0, 0, w2, h2); g.restore(); }
          else if (deck.tilt) {
            // (tilted about a point on its foot 62% along: the front end comes down AND the back, at the curtain, goes up)
            g.save(); g.translate(x2 + w2 * 0.62, y2 + h2); g.rotate(deck.tilt); g.drawImage(sprites[k2], -w2 * 0.62, -h2, w2, h2); g.restore();
          } else g.drawImage(sprites[k2], x2, y2, w2, h2);
        };
        // ... and for the soft, wispy kinds it turns into ANOTHER shape of its kind on the way (a slow dissolve from one
        // to the other: fine for thin cloud, where two half-shapes just read as one changing wisp)
        if (deck.reshape && deck.into && id2 !== id) { put(id, a * (1 - turn), r(8) < 0.5); put(id2, a * turn, r(12) < 0.5); }
        else if (id2 === id || !sky.morph) put(id, a, deck.flip ?? (deck.base == null && r(8) < 0.5));   // (a designed bank is never mirrored: it was, and stood the wrong way round)                    // (real photo clouds do not cross-fade into one another: half-way it is a double exposure, the smear Robb circled. They change by swelling, flattening and thinning only)
        else { put(id, a * (1 - mix * (sky.stars ? 0.35 : 0.7)), r(8) < 0.5); put(id2, a * mix, r(12) < 0.5); }
      }
      if (softBank) {
        // THE FADE FOLLOWS THE MOUNTAINS (Robb): along the whole length of the range the cloud thins away toward the
        // ridge, gone at the ridge and whole `ridgeFade` px above it, wherever the cloud itself happens to sit or tilt.
        // (A fade on the cloud's own foot, tried first, followed the cloud, not the range.)
        let rm = this.ridge;
        if (!rm) {
          rm = this.ridge = document.createElement('canvas'); rm.width = 560; rm.height = H;
          const o = rm.getContext('2d')!;
          for (let x = 0; x < 560; x += 2) {
            const f = (x - 290) / 10, q = Math.max(0, Math.min(RIDGE.length - 2, Math.floor(f)));
            const ry = x < 290 ? RIDGE[0] - 0.15 * (290 - x) : RIDGE[q] + (RIDGE[q + 1] - RIDGE[q]) * Math.min(1, f - q);
            // (near the curtain, x ~285-400, Robb's red box: the top of the fade showed as a straight-ish line across the
            //  cloud. There, and only there, the fade is deeper, its depth wanders from column to column (two slow
            //  waves), and it eases in far more gradually, so no line is left: the cloud just thins, unevenly.)
            const wq = Math.max(0, Math.min(1, Math.min((x - 270) / 30, (415 - x) / 40))), wz = wq * wq * (3 - 2 * wq);
            const wob = 0.5 + 0.3 * Math.sin(x * 0.071 + 1.3) + 0.2 * Math.sin(x * 0.183 + 4.1);
            const len = deck.ridgeFade! * (1 + wz * (0.5 + 1.1 * wob));
            const gr = o.createLinearGradient(0, ry - len, 0, ry);
            gr.addColorStop(0, '#000'); gr.addColorStop(0.3, `rgba(0,0,0,${1 - 0.14 * wz})`); gr.addColorStop(0.55, `rgba(0,0,0,${0.5 + 0.08 * wz})`);
            gr.addColorStop(0.8, `rgba(0,0,0,${0.22 - 0.02 * wz})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
            o.fillStyle = gr; o.fillRect(x, 0, 2, H);
          }
        }
        g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in';
        g.drawImage(rm, 0, 0, 560, H, 0, 0, 560 * k, H * k); g.globalCompositeOperation = 'source-over';
        g = real; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.filter = 'none';
        g.drawImage(this.bank!, 0, 0); g.restore();
      }
      if (deck.clipX != null) g.restore();
    });
    if (!oc) paint(g, this.sprites, true);
    else if (sky.moon) {
      // Rain at night (Robb): the moon is BEHIND a thick layer of cloud. Its
      // disc is painted out with the sky's own dark, and what is left is a
      // dim, wide, shapeless glow in the cloud (wider than tall, off-centre,
      // breathing very slowly as the cloud passes); its path on the water
      // all but goes (--moon-cover).
      const [mx, my] = sky.moon;
      g.filter = 'none';
      // (the base sky carries the moon's wide halo too: a veil of the far sky's dark over all of it, solid over the disc; a small dark patch alone left a hole in the halo)
      const hide = g.createRadialGradient(mx, my, 0, mx, my, 210);
      hide.addColorStop(0, 'rgb(21,31,48)'); hide.addColorStop(0.1, 'rgb(21,31,48)'); hide.addColorStop(0.17, 'rgba(21,31,48,0.92)');
      hide.addColorStop(0.6, 'rgba(21,31,48,0.88)'); hide.addColorStop(1, 'rgba(21,31,48,0)');
      g.fillStyle = hide; g.fillRect(mx - 212, 0, 424, H);
      const br = 0.8 + 0.2 * Math.sin(ts / 9) * Math.sin(ts / 23 + 1.3);
      g.save(); g.translate(mx - 6, my + 3); g.scale(1.7, 1);
      const glow = g.createRadialGradient(0, 0, 0, 0, 0, 62);
      glow.addColorStop(0, `rgba(112,126,156,${(0.7 * br).toFixed(3)})`); glow.addColorStop(0.35, `rgba(84,98,128,${(0.36 * br).toFixed(3)})`); glow.addColorStop(1, 'rgba(60,72,100,0)');
      g.fillStyle = glow; g.fillRect(-64, -64, 128, 128); g.restore();
      cover = 1.1;                                              // (past 1 on purpose: night-sky's shade tops out at 86% of it)
    }
    {
      // the far banks once more, for the view through the curtain (.cur)
      const cc = this.cur().nativeElement;
      if (cc.width !== w || cc.height !== h) { cc.width = w; cc.height = h; }
      const cg = cc.getContext('2d')!;
      cg.setTransform(1, 0, 0, 1, 0, 0); cg.clearRect(0, 0, w, h);
      if (!oc && sky.decks.some(dk => dk.clipX != null)) { cg.setTransform(k, 0, 0, k, 0, 0); cg.globalAlpha = 1; paint(cg, this.sprites, false, dk => dk.clipX != null); }
    }
    if (sky.moon && Math.abs(cover - this.cover) > 0.02) {
      // told to the scene: the moon's path on the water dims with it (night-sky.ts .moon-shade)
      this.cover = cover;
      (c.closest('.scene') as HTMLElement | null)?.style.setProperty('--moon-cover', cover.toFixed(2));
    }
    if (sky.moon && this.lit.length && !oc) {
      // the moonlit copies, kept only round the moon (a soft radial window)
      const off = (this.off ??= document.createElement('canvas'));
      if (off.width !== w || off.height !== h) { off.width = w; off.height = h; }
      const o = off.getContext('2d')!;
      o.setTransform(k, 0, 0, k, 0, 0); o.globalCompositeOperation = 'source-over'; o.globalAlpha = 1; o.clearRect(0, 0, W, H);
      o.filter = `blur(${(sky.soft * k).toFixed(2)}px)`;
      paint(o, this.lit, false);
      o.filter = 'none'; o.globalAlpha = 1; o.globalCompositeOperation = 'destination-in';
      const [mx, my, mr] = sky.moon, gr = o.createRadialGradient(mx, my, 0, mx, my, mr);
      gr.addColorStop(0, 'rgba(0,0,0,0.95)'); gr.addColorStop(0.3, 'rgba(0,0,0,0.7)'); gr.addColorStop(0.65, 'rgba(0,0,0,0.36)'); gr.addColorStop(1, `rgba(0,0,0,${FAR_LIT})`);   // (the last stop carries on past the radius: the rest of the sky)
      o.fillStyle = gr; o.fillRect(0, 0, W, H);
      g.filter = 'none'; g.globalAlpha = 1; g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(off, 0, 0);
    }
  }

  private start(): void {
    if (this.raf || !this.ready() || document.hidden) return;
    let last = 0;
    const tick = (now: number) => { if (now - last > 66) { last = now; this.draw(); } this.raf = requestAnimationFrame(tick); };
    this.raf = requestAnimationFrame(tick);
  }
  private stop(): void { cancelAnimationFrame(this.raf); this.raf = 0; }
}
/** Dev only: `?clouds=<px>` starts every deck that far along. */
export function devDrift(time: string, px: number): void { const s = SKIES[time]; if (s) drift[time] = s.decks.map(k => (k.start ?? 0) + px * (k.abs ?? k.speed)); }
