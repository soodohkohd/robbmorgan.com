import { ChangeDetectionStrategy, Component, isDevMode, DestroyRef, ElementRef, afterNextRender, effect, inject, input, signal, viewChild } from '@angular/core';
import { followScene, layerReady, mountLayer, onSceneMix, sceneShare, unmountLayer } from '../scene-fade';
import { deskRests, onTick, steady, wakeLayers } from '../scene-clock';
import { sizeOf } from '../view-size';

const W = 1670, H = 200, CQW = 100 / 1670;
/** 'tall' (the balcony's rail, no roof over it): this much more sky above the desk's 200 rows (sky/high-<time>.webp, coast/build.py). */
const UP = 206, LEFT = 520;
/** The curtain's part of the sky, and a bell curve of 1.67 px (5 scene px at a third of the size). */
const CUR_W = 304, BELL = (b => b.map(v => v / b.reduce((p, q) => p + q)))([-4, -3, -2, -1, 0, 1, 2, 3, 4].map(i => Math.exp(-i * i / (2 * 1.67 ** 2))));
/** How far the sky goes on past the scene's right edge for the window beside the desk. */
const VW = 2090;
/** The music room's window (view 'south'): how far behind the desk's its clouds are, and how much larger they are drawn. */
const UPWIND = 2600, SOUTH_K = 1.5;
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
  'cloud-we': [[190, 85], [210, 95], [240, 105], [270, 115], [300, 120], [340, 130], [370, 125], [410, 150], [140, 40], [86, 27], [148, 45], [194, 42], [100, 55], [125, 65], [150, 70], [175, 80]],   // (the same shapes in evening light)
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
  /** Drawn LIVE by the wisp shader (see WISP_FRAG): the cloud is generated every frame and really changes shape. */
  live?: boolean;
  /** A cut-out cloud whose OUTLINE slowly grows and erodes (soft bites round its edge that swell and shrink, each on its
   *  own clock). The picture is never bent, slid or wobbled. */
  erode?: boolean;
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
/** The moving sky Robb signed off for the morning (Dec 21): wisps high, small defined puffs low. Shared by the morning
 *  and the evening, which draws the same shapes in sunset colours (set 'cloud-we'). */
const WISP_DECKS: Deck[] = [
      // UPPER LEVEL (Robb's boxes: from the top of the scene down to just above the monitor's top, y ~0-138): the wisps.
      // Short ones and somewhat long ones, nearly straight; each on its own speed; they re-shape slightly and fade
      // out between the monitor's right side and the first palm.
      // (ONE row of them, spread out, Robb: at least ~260 px from one to the next: several in the sky at once is fine (Robb), as long as they are spread out, each at its own height in the level.
      //  Two rows at once put wisps on top of each other.)
      // (VARIED, Robb: short to LONG, 0.6-2.1 x the picture's length; thin to thick, 0.6-1.35 x; anywhere in the level,
      //  top to just above the monitor; two rows, so they are never all at one height or one size)
      { gap: 560, y: [-40, 30], scale: [0.8, 1.1], alpha: [0.85, 1], speed: 2, seed: 29, ids: [0, 1, 2, 3, 4, 5, 6, 7], fade: [860, 1230], vary: 0.1, jit: 0.6, live: true, reshape: 0.35, thin: 1.9, len: [0.6, 2.1], tall: [0.6, 1.35] },
      { gap: 760, y: [10, 64], scale: [0.7, 1.0], alpha: [0.8, 1], speed: 2, seed: 43, ids: [0, 1, 2, 3, 4, 5, 6, 7], fade: [840, 1210], vary: 0.12, jit: 0.7, live: true, reshape: 0.35, thin: 1.9, len: [0.6, 2.1], tall: [0.6, 1.35] },
      // ... and the small feathery TUFTS, a row of their own: SMALL separate clouds, each on its own speed and
      // re-shaping on its own (Robb: never one big tuft crossing as a single thing: that looked fake).
      { gap: 360, y: [-8, 74], scale: [0.8, 1.2], alpha: [0.85, 1], speed: 2, seed: 37, ids: [12, 13, 14, 15], fade: [860, 1230], vary: 0.14, jit: 0.5, live: true, reshape: 0.35 },
      // LOWER LEVEL (y ~145-240, down behind the hills and the monitor): the DEFINED, puffy clouds, the picture's own,
      // bigger than first set and with their own shading; they re-shape slightly and fade out in the same place.
      { gap: 380, y: [112, 140], scale: [0.85, 1.05], alpha: [1, 1], speed: 0.5, seed: 11, ids: [8, 9, 10], fade: [860, 1230], jit: 0.4, vary: 0.2, reshape: 0.3, erode: true },   // (at their own size: enlarged, they went soft; a gentler re-shaping keeps their edges)   // (tops at y 112-138: any lower and the hills and the monitor hide them)
];

/** Per time of day: the decks, and how much the sprites are softened (px blur). */
const SKIES: Record<string, { decks: Deck[]; soft: number; stretch: number; sprite?: string; use?: number; lit?: string; moon?: [number, number, number]; mask?: string; stars?: number; fade?: [number, number]; morph?: boolean; age?: [number, number]; warp?: number; moving?: boolean; bank?: boolean; toward?: [number, number]; tint?: [number[], number[], number[], number[]] }> = {
  // MORNING, CLEAR (Robb's brief, Dec 21, second go at moving clouds, one scene at a time; set 'cloud-w',
  // artifacts/make-morning-clouds.py):
  //  - HIGH (from the top of the monitor up): thin WISPS. 2 px/s. They slowly fade away as they cross.
  //  - LOW (over the horizon): small soft PUFFS, the picture's own clouds. 0.5 px/s. They re-shape a little
  //    (`warp`) and then fade away.
  //  - wind: twice as fast (the `speed` input). TEST_SPEED multiplies everything while Robb reviews it.
  // `speed` on a deck is px/s here (the input is 1 clear / 2 wind).
  morning: { soft: 0, stretch: 1, sprite: 'cloud-w', moving: true, decks: WISP_DECKS },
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
    soft: 0, stretch: 1, sprite: 'cloud-a', mask: 'afternoon-low', bank: true,   // (the mask carried down to the skyline, artifacts/make-low-sky-mask.py: the distant clouds stand ON the horizon)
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
  // (Dec 21, a TRIAL Robb asked to see: the morning's clouds in the evening's colouring. Before: the evening photo's
  //  own clouds, set 'cloud-v', never shown since the moving clouds were switched off.)
  // (ALL THE WAY ACROSS, Robb: from behind the curtain to the right edge of the scene. No fade-out part-way as in the
  //  morning, whose right-hand sky is white haze; they leave past the edge, and take the whole width to change shape.)
  evening: { soft: 0, stretch: 1, sprite: 'cloud-we', lit: 'cloud-wy', toward: [1380, 1520], moving: true,
    // (the live wisps' colours: [top, underside] on the left, [top, underside] in the right window, where they yellow)
    tint: [[112, 72, 74], [244, 138, 58], [238, 186, 104], [255, 222, 128]],   // (the right-hand pair is a soft yellow all through: no dark top there) 
    // (MORE of them than in the morning, Robb: about twice as many and a little bigger. They keep every bit of the morning's
    //  morphing: each turns into another shape, is drawn out or fills in, and re-shapes slightly, over the whole width.)
    decks: WISP_DECKS.map(dk => ({ ...dk, gap: dk.gap * 0.5, scale: [dk.scale[0] * 1.15, dk.scale[1] * 1.3] as [number, number], fade: [1720, 1900] as [number, number] })) },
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
    soft: 0.3, stretch: 1.15, sprite: 'cloud-d', lit: 'cloud-n', morph: true, moon: [1574.5, 126, 230], mask: 'evening', stars: 900,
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

/**
 * THE LIVE WISPS (Robb, Dec 21: clouds must really MORPH, and must never be WAVY).
 * A wisp is not a picture. Every frame each one is generated from a noise pattern, inside its own soft boundary:
 *  - STRAIGHT by construction: the pattern is sampled in plain, level coordinates, stretched ~15:1 along the horizontal,
 *    so it comes out as fine level strands. The coordinates are never displaced or warped, and there is no sine in the
 *    shape: nothing can bend, curl or ripple.
 *  - MORPHING from time, not from movement: the pattern is 3D and time runs through its third axis. At any fixed spot of
 *    the cloud the density slowly rises or falls: a strand thickens while its neighbour thins, a new one comes up at
 *    one end as another dissolves, the edge grows here and erodes there. Nothing travels up or down.
 *  - the cloud's own boundary (length, thickness) is drawn out or filled in by the deck logic over its crossing, and as
 *    it leaves it DISSOLVES (the threshold rises: it frays away from its edges) instead of fading as one thing.
 * Up to 14 wisps a frame, one pass. cl: centre x, y, half-length, half-thickness (scene px); cm: strength, its own
 * place in the pattern, threshold, how far toward the second colouring.
 */
const WISP_FRAG = `
precision highp float;
uniform vec2 res; uniform float t; uniform int count;
uniform vec4 cl[14]; uniform vec4 cm[14];
uniform vec3 top1, low1, top2, low2;
uniform vec2 tow;
uniform vec4 bk[96]; uniform int bcount; uniform float bstr, bt, bmode, bdrift, bfoot, bopen; uniform vec2 over;      // the evening: from tow.x to tow.y (scene px) a cloud turns to its second, yellow colouring
varying vec2 uv;
float hash(vec3 p) { p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float bil(vec3 v) { return 1.0 - abs(2.0 * n3(v) - 1.0); }
// Robb's red line (Dec 21, third version): the GENERAL TOP of the mid-day bank, from the top of the scene behind the
// curtain down to the window frame just above the ridge. (BANK_TOP in the script is the same line.)
// ROUND LUMPS (Robb's cumulus photos: cauliflower, lumps on lumps): a cell pattern, one dome per cell with a sharp
// crease where two meet. Every dome's centre circles slowly on its own, so lumps crowd, part and change places.
vec2 h22(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
float lump(vec2 p, float t) {
  vec2 i = floor(p), f = fract(p); float d = 1.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), o = h22(i + g);
    o = 0.5 + 0.4 * sin(t * (0.6 + 0.8 * o.yx) + 6.2831 * o);
    vec2 r = g + o - f; d = min(d, dot(r, r));
  }
  return clamp(1.0 - 1.15 * d, 0.0, 1.0);
}
// The mountain ridge as it really is in the mid-day picture (traced every 6 px, x 298-516; a straight slope behind
// the curtain): the cloud's foot and its soft band follow this outline, not a straight line. (RIDGE_PTS in the script.)
float ridgeY(float x) {
  float y = 163.0 - max(0.0, 298.0 - x) * 0.15;
  y += -1.0 * clamp((x - 298.0) / 6.0, 0.0, 1.0);
  y += 2.0 * clamp((x - 316.0) / 6.0, 0.0, 1.0);
  y += 1.0 * clamp((x - 322.0) / 6.0, 0.0, 1.0);
  y += 1.0 * clamp((x - 328.0) / 6.0, 0.0, 1.0);
  y += -1.0 * clamp((x - 340.0) / 6.0, 0.0, 1.0);
  y += 2.0 * clamp((x - 358.0) / 6.0, 0.0, 1.0);
  y += 2.0 * clamp((x - 364.0) / 6.0, 0.0, 1.0);
  y += 2.0 * clamp((x - 370.0) / 6.0, 0.0, 1.0);
  y += 1.0 * clamp((x - 376.0) / 6.0, 0.0, 1.0);
  y += 1.0 * clamp((x - 382.0) / 6.0, 0.0, 1.0);
  y += 1.0 * clamp((x - 388.0) / 6.0, 0.0, 1.0);
  y += 1.0 * clamp((x - 406.0) / 6.0, 0.0, 1.0);
  y += 2.0 * clamp((x - 412.0) / 6.0, 0.0, 1.0);
  y += 2.0 * clamp((x - 418.0) / 6.0, 0.0, 1.0);
  y += 2.0 * clamp((x - 424.0) / 6.0, 0.0, 1.0);
  y += 1.0 * clamp((x - 430.0) / 6.0, 0.0, 1.0);
  y += 1.0 * clamp((x - 436.0) / 6.0, 0.0, 1.0);
  y += 2.0 * clamp((x - 442.0) / 6.0, 0.0, 1.0);
  y += 1.0 * clamp((x - 454.0) / 6.0, 0.0, 1.0);
  y += 1.0 * clamp((x - 460.0) / 6.0, 0.0, 1.0);
  y += 1.0 * clamp((x - 466.0) / 6.0, 0.0, 1.0);
  y += 2.0 * clamp((x - 472.0) / 6.0, 0.0, 1.0);
  y += 1.0 * clamp((x - 484.0) / 6.0, 0.0, 1.0);
  return y;
}
float topLine(float x) {
  float y = 2.0 - max(0.0, 195.0 - x) * 0.3;
  y += 16.0 * clamp((x - 195.0) / 30.0, 0.0, 1.0);
  y += 10.0 * clamp((x - 225.0) / 25.0, 0.0, 1.0);
  y += 14.0 * clamp((x - 250.0) / 25.0, 0.0, 1.0);
  y += 13.0 * clamp((x - 275.0) / 25.0, 0.0, 1.0);
  y += 20.0 * clamp((x - 300.0) / 20.0, 0.0, 1.0);
  y += 5.0 * clamp((x - 320.0) / 35.0, 0.0, 1.0);
  y += 17.0 * clamp((x - 355.0) / 25.0, 0.0, 1.0);
  // (from x 380 on the line comes down EVENLY to the frame, 97 -> 150. It used to drop steeply to 155 by x 455: no
  //  cloud could stand past there, and the bank looked walled off at that point. Robb's second red line, Dec 22 2026.)
  y += 15.0 * clamp((x - 380.0) / 40.0, 0.0, 1.0);
  y += 14.0 * clamp((x - 420.0) / 35.0, 0.0, 1.0);
  y += 14.0 * clamp((x - 455.0) / 35.0, 0.0, 1.0);
  y += 10.0 * clamp((x - 490.0) / 30.0, 0.0, 1.0);
  return y;
}
// BANK 2 (dev: ?bank2): the cloud as a SURFACE, not a flat shape. Its height above the sky at a point: a dome, a few
// big round heads on it, medium knobs on those, small knobs on those (each a ball, so the creases between are steep).
// Above 0 there is cloud. Lit in main() from the slope of this surface.
float bankF(vec2 l, float R, vec4 k, float z) {
  vec2 p = l / R; float zt = z * 5.0;
  float q = length(vec2(p.x * 0.86, p.y + max(p.y, 0.0) * 1.6));
  // (the balls are pulled out of round by a slow bend of the ground they sit on, and each is a soft mound, not a
  //  perfect sphere: perfect spheres with sharp creases read as bubble wrap, not cloud)
  vec2 w = l + (vec2(n3(vec3(l / (R * 0.4) + k.w, z)), n3(vec3(l / (R * 0.4) + k.w + 17.0, z))) - 0.5) * R * 0.2;
  // MORE MOVEMENT ALONG THE TOP (Robb: it should fold in on itself): the lumps RISE through the cloud, the small
  // ones quickest. At the top one pushes up over the edge and is taken back in as the next comes up under it.
  // (Straight up only, and from a small clock: fanned sideways by the distance risen, the whole cloud was drawn out
  //  into upright streaks.)
  float rise = mod(zt, 400.0) * R * 0.3;
  vec2 wb = w + vec2(0.0, rise * 0.45), wm = w + vec2(0.0, rise), ws = w + vec2(0.0, rise * 1.5);
  float g0 = (1.0 - q) + 0.44 * pow(lump(mat2(0.28, -0.96, 0.96, 0.28) * wb / (R * 0.62) + k.w, zt * 0.7), 0.7) - 0.4;
  float on = smoothstep(-0.14, 0.05, g0);                       // (knobs only where there is cloud to sit on: no free bubbles)
  float s2 = pow(lump(mat2(0.8, -0.6, 0.6, 0.8) * wm / (R * 0.3) + k.w * 1.7, zt), 0.7);
  float s3 = pow(lump(mat2(0.6, 0.8, -0.8, 0.6) * ws / (R * 0.14) + k.w, zt * 1.2), 0.7);
  // ROLLING FORWARD AND DOWN as well (Robb): on the FRONT of each head (its right, lower side) the lumps travel
  // forward and down the face instead of up, as a cloud spilling down the mountain does. Two sets of lumps, one
  // rising, one rolling down the front, each moving evenly; the cloud changes from one to the other across the head.
  float front = smoothstep(-0.15, 0.55, p.x * 0.9 + p.y * 0.5);
  if (front > 0.0) {
    vec2 fm = w - vec2(rise, rise * 0.75), fs = w - vec2(rise, rise * 0.75) * 1.5;
    s2 = mix(s2, pow(lump(mat2(0.8, -0.6, 0.6, 0.8) * fm / (R * 0.3) + k.w * 1.7 + 23.0, zt), 0.7), front);
    s3 = mix(s3, pow(lump(mat2(0.6, 0.8, -0.8, 0.6) * fs / (R * 0.14) + k.w + 41.0, zt * 1.2), 0.7), front);
  }
  float s4 = lump(mat2(0.96, 0.28, -0.28, 0.96) * ws / (R * 0.065) + k.w * 2.9, zt * 1.3);
  // (and how far the knobs stand out varies too: here the outline is nearly smooth, there it is thrown up in turrets)
  float kn = mix(0.45, 1.7, smoothstep(0.2, 0.8, n3(vec3(l / (R * 0.9) + k.w * 5.3, z * 2.0))));
  return g0 + on * kn * (0.22 * s2 + 0.11 * s3 + 0.026 * s4) - 0.16 - 0.1 * (kn - 1.0);
}
float bankZ(float f) { return sqrt(max(f, 0.0) + 0.03); }       // (the surface turns away steeply at its edge, like a ball)
void main() {
  vec2 px = uv * res - over;
  vec3 acc = vec3(0.0); float A = 0.0;
  // SEEN FROM THE BALCONY (bopen) no window frame hides the bank's far end: there the clouds go on along Robb's red line,
  // smaller and smaller and lower, into the horizon (wideShrink), and the last of them are lost in the haze over the sea.
  float gone = bopen > 0.5 ? smoothstep(730.0, 840.0, px.x + 50.0 * (n3(vec3(px / 40.0, bt * 1.5 + 3.0)) - 0.5)) : 0.0;
  // THE MID-DAY BANK (see BANK): clouds GENERATED here, every frame (Robb: no static picture; create them). bk: centre
  // x, y, radius, its own place in the noise.
  for (int i = 0; i < 96; i++) {
    if (i >= bcount) break;
    vec4 k = bk[i];
    float R = k.z; vec2 l = px - k.xy, p = l / R;
    if (abs(p.x) > 2.1 || p.y < -1.6 || p.y > 0.95) continue;     // (a wide box: a tighter one cut billows off on a straight line)
    float z = bt + k.w;
    // a cumulus: a dome, flat underneath, whose surface is pushed out and in by BILLOWS (round lumps, creased between,
    // three sizes: the cauliflower). The billows are 3D noise with time through it, so they swell, sink and change
    // places all the time: the cloud's outline and its inside never hold still, and no two clouds are alike.
    float zt = z * 5.0;
    float b2 = lump(mat2(0.8, -0.6, 0.6, 0.8) * l / (R * 0.36) + k.w * 1.7, zt);
    // (a lump only counts where there is cloud beside it to sit on: without that, single lumps stood free of the
    //  edge as round bubbles in the sky)
    float g0 = (1.0 - length(vec2(p.x * 0.86, p.y * 1.0 + max(p.y, 0.0) * 1.6))) + 0.4 * bil(vec3(l / (R * 0.6) + k.w, z)) - 0.06;
    float g = g0 + 0.23 * b2 * smoothstep(0.1, 0.24, g0) - 0.03;
    float b3 = lump(mat2(0.6, 0.8, -0.8, 0.6) * l / (R * 0.17) + k.w, zt * 1.2);
    // DEFINITION (Robb: too blobby): two finer sizes of billow crimp the outline into small firm knobs, and the edge
    // itself is crisp. The fine ones change no faster than the big ones, or the edge would flicker.
    float f = g + 0.62 * (0.26 * b3 * smoothstep(0.27, 0.39, g) + 0.04 * bil(vec3(mat2(0.28, -0.96, 0.96, 0.28) * l / (R * 0.065) + k.w * 2.3, z * 1.2)) - 0.59);
    // ... and a part that is on its way out FADES (Robb: transitions fade in / out): where the cloud is thin it is
    // also fainter, so a billow that sinks away dims as it goes and a new one comes up out of nothing
    float al = smoothstep(0.1, 0.15, f) * mix(0.55, 1.0, smoothstep(0.1, 0.28, f));
    float f2 = 0.0;
    if (bmode > 0.5) { f2 = bankF(l, R, k, z) - gone * 0.35; // THE EDGE VARIES (Robb: no variation in the top edge line): how soft it is wanders along the cloud and over
      // time, firm and clear on one head, melting away into the sky on the next
      float sw = mix(0.06, 0.5, smoothstep(0.25, 0.75, n3(vec3(px / 34.0, bt * 3.0 + 5.0))));
      al = smoothstep(0.0, sw, f2) * mix(0.4, 1.0, smoothstep(0.0, sw + 0.2, f2)); }   // (a SOFT edge, Robb: the crisp one read as a drawn line round the cloud)
    // THE FOOT OF THE CLOUD, the band between it and the mountain (Robb's red outline): solid and SOFT, no billows,
    // no sky showing through. Under each cloud a plain smooth skirt goes down to the ridge; the definition stays on
    // the top, the inside and the front.
    float ry = ridgeY(px.x);
    float foot = smoothstep(ry - 40.0, ry - 14.0, px.y) * smoothstep(-1.0, -0.7, p.y);
    float skirt = foot * smoothstep(0.0, 0.45, 1.0 - abs(p.x) * 0.8);
    // (not quite solid, Robb: the sky far off is faintly seen through this low band, like haze over the hills)
    al = max(al, skirt * (1.0 - smoothstep(0.0, 0.5, gone))) * (1.0 - 0.85 * gone) * (1.0 - smoothstep(0.75, 1.0, gone));
    if (al <= 0.0) continue;
    // DEFINITION INSIDE (Robb's reference photo of cumulus tops: every lump has a bright crown and a blue-grey shaded
    // side, with deeper blue in the hollows between lumps; and the inner movement only shows if the inside has form).
    // The billows are read as a relief, three sizes of lump, and lit from the upper left: a slope facing the light is
    // white, a slope facing away goes blue-grey, a hollow goes deeper. They swell, sink and change places all the
    // time, so the whole face of the cloud is seen to move, not only its edge.
    // (the relief is SMOOTH round lumps, each size turned to its own angle: read from the creased billows themselves
    //  it came out as square blue blocks on the noise's grid, and far too blue.)
    // VARIED (Robb): three sizes of lump, and how much each counts changes from place to place: here a few big
    // smooth heads, there a crowd of small knobs on a big one.
    float mixv = smoothstep(0.3, 0.7, n3(vec3(l / (R * 0.8) + k.w * 3.1, z * 0.7)));
    float wa = mix(0.62, 0.3, mixv), wb = mix(0.3, 0.4, mixv), wc = mix(0.08, 0.3, mixv);
    vec2 l2 = l + vec2(-0.55, -0.83) * R * 0.05;
    float h = wa * lump(mat2(0.28, -0.96, 0.96, 0.28) * l / (R * 0.7) + k.w, zt * 0.8) + wb * b2 + wc * b3;
    float h2 = wa * lump(mat2(0.28, -0.96, 0.96, 0.28) * l2 / (R * 0.7) + k.w, zt * 0.8) + wb * lump(mat2(0.8, -0.6, 0.6, 0.8) * l2 / (R * 0.36) + k.w * 1.7, zt)
      + wc * lump(mat2(0.6, 0.8, -0.8, 0.6) * l2 / (R * 0.17) + k.w, zt * 1.2);
    float sh = clamp(0.8 + (h - h2) * 4.2 - 0.75 * (0.5 - h), 0.0, 1.0) * (1.0 - 0.1 * smoothstep(0.0, 0.7, p.y));
    // EACH HEAD IS A VOLUME (Robb: it read as a mountain of snow, one even white slope): the side of a head away
    // from the light is in soft shade, so a head stands off the one behind it and the bank reads as stacked clouds.
    sh -= 0.2 * smoothstep(-0.2, 0.9, dot(p, vec2(0.62, 0.5)));
    // LESS DEFINITION THE LOWER YOU GO (Robb): the lumps are modelled from about the middle of the bank up to its
    // top; toward the bottom they smooth away into plain soft white. How far down they reach is itself uneven:
    // it wanders from place to place and over time.
    float up = (ry - px.y) / max(ry - topLine(px.x), 46.0);
    float defn = smoothstep(0.12, 0.62, up + 0.34 * (n3(vec3(px / 60.0, bt * 0.5 + 7.0)) - 0.5));
    sh = mix(0.92, sh, defn * mix(0.7, 1.0, n3(vec3(px / 90.0 + 31.0, bt * 0.4))));
    // (Robb: not so blue, softer: the shade is a pale blue-grey, the hollows only a little deeper)
    vec3 c = mix(vec3(0.80, 0.85, 0.94), mix(vec3(0.90, 0.93, 0.98), vec3(1.0), smoothstep(0.5, 0.84, sh)), smoothstep(0.05, 0.55, sh));
    // (the flat, hazy colouring is ONLY the last 3 px over the ridge, Robb: over the whole 40 px foot it read as a
    //  wide pale band under the cloud. Above that the foot is cloud like the rest, lumps and shading included.)
    if (bmode > 0.5) {
      // REAL LIGHT on the surface (Robb's cumulus photo: about half of it is shade, and the shade is the definition):
      // which way the surface faces here, lit from the upper left and a little from the front. A face toward the
      // light is warm white, a face turned away is soft grey with a little blue, a crease is darkest.
      float e = max(1.0, R * 0.035), z0 = bankZ(f2);
      vec3 nrm = normalize(vec3(-(bankZ(bankF(l + vec2(e, 0.0), R, k, z)) - z0), -(bankZ(bankF(l + vec2(0.0, e), R, k, z)) - z0), e / (R * 0.85)));
      float d = clamp(dot(nrm, normalize(vec3(-0.56, -0.62, 0.5))), 0.0, 1.0);
      // (no shaded rim at the edge, Robb: the top edge was too crisp. The surface turns away there, so it took the
      //  shade colour and drew a thin blue line round the cloud; toward the edge it now goes to plain soft white.)
      d = mix(0.92, d, smoothstep(0.02, 0.4, f2));
      d = mix(0.8, d, 0.375 * (0.25 + 0.75 * defn));              // (Robb: three quarters, then half of that)
      // (the shade is a BLUISH grey, Robb: the scene's own sky and hills are blue; a neutral grey sat apart from it)
      // (Robb's swatch: the scene's own soft sky blue, deepest shade (166,201,232), half shade (214,226,238))
      c = mix(vec3(0.65, 0.79, 0.91), mix(vec3(0.84, 0.89, 0.935), vec3(1.0, 0.998, 0.99), smoothstep(0.5, 0.9, d)), smoothstep(0.1, 0.55, d));
    }
    c = mix(c, vec3(0.94, 0.965, 1.0), foot * 0.85 * smoothstep(ry - 6.0, ry - 1.0, px.y + 2.0 * (n3(vec3(px / 16.0, bt)) - 0.5)));                      // (the foot: one even, soft white, a touch of haze)
    // it meets the ridge of the hills softly, over a few px ...
    al *= smoothstep(ry + 1.0, ry - 3.0, px.y);
    // ... it does not go far past Robb's line: a billow may stand a little above it, then it melts away
    // (NOT a cut along the line, Robb: that cropped the top to a straight edge. The clouds are SIZED to stay under
    //  the line, so their own billows make the top; only something far past it, 30-60 px, is let go, and unevenly.)
    al *= smoothstep(-62.0, -34.0, px.y - topLine(px.x) + 26.0 * (n3(vec3(px / 46.0, bt * 0.6)) - 0.5));
    // ... and is gone once it is behind the window frame
    // (NO fade toward the frame, Robb: a cloud goes on whole until the window frame and the monitor hide it; the
    //  sky mask is what takes it away)
    al *= bstr;
    acc = acc * (1.0 - al) + c * al; A = A * (1.0 - al) + al;
  }
  // THE LOW BAND over the mountain tops is not solid (Robb: the far sky is faintly seen through it, like haze). Done
  // here, once, for the whole bank: capped inside the loop, the overlapping clouds added back up to solid white.
  { float ry = ridgeY(px.x);
    float thin = 1.0 - 0.36 * smoothstep(ry - 6.0, ry - 1.0, px.y + 2.0 * (n3(vec3(px / 16.0, bt)) - 0.5));   // (5 px, Robb)   // (no line, Robb: it comes on gradually and unevenly, the cloud's lumps thinning into it)   // (a narrow band, Robb: a quarter of the first try)
    // THE CLOUD'S FOOT THINS INTO THE HAZE (Robb, Dec 22 2026: where it meets the mountains it should be more
    // see-through, or not so white, but never a defined line). Over the last ~45 px above the ridge the bank grows
    // gradually thinner and takes on the pale blue of the air over the hills; the ramp starts slowly (squared) and
    // its height wanders by a dozen px along the range on two sizes of noise, so no level can be picked out.
    // bfoot: 1 = on, 0 = as before (dev: ?foot=0), until he has approved it.
    float gf = smoothstep(ry - 46.0, ry - 2.0, px.y + 12.0 * (n3(vec3(px / 42.0, bt * 0.7)) - 0.5) + 5.0 * (n3(vec3(px / 14.0, bt)) - 0.5));
    gf = gf * gf * bfoot;
    acc = mix(acc, A * vec3(0.78, 0.85, 0.93), 0.55 * gf);
    thin *= 1.0 - 0.5 * gf;
    acc *= thin; A *= thin; }
  // REMNANTS OF THE BANK right of the monitor (Robb's red box): very little, low on the water's horizon. What is left
  // of the cloud after it has passed behind the frame and the monitor comes out thin, drifts on, spreads out, breaks
  // up and is gone before the second palm (trunk at x ~1275). Level shreds only: no curl, no wave.
  if (bcount > 0 && bopen < 0.5 && px.x > 1075.0 && px.x < 1250.0 && px.y > 165.0) {
    float hz = 191.5, u = clamp((px.x - 1083.0) / 150.0, 0.0, 1.0);
    // Small ROUND puffs, the same lump pattern as the bank, white on top, the bank's soft blue underneath. (Built
    // from the grid noise they came out pixelated and blocky, Robb: square steps along every edge. Round lumps with a
    // soft edge have no steps.) LOW: by here the cloud lies along the top of the water, 8-15 px off the horizon.
    vec2 p2 = vec2((px.x - bdrift) / 13.0, (hz - px.y) / 10.0);
    float shape = 0.6 * lump(mat2(0.96, 0.28, -0.28, 0.96) * p2 * 0.55 + 3.0, bt * 9.0) + 0.4 * lump(mat2(0.8, -0.6, 0.6, 0.8) * p2 * 1.1 + 11.0, bt * 11.0);
    float there = smoothstep(0.18 + 0.36 * u, 0.62 + 0.3 * u, n3(vec3((px.x - bdrift) / 64.0, 0.5, bt * 2.0)));   // one strip that parts further along
    float hgt = (hz - px.y) / (15.0 - 7.0 * u);
    float f = shape * 0.9 + there * 1.0 - hgt * 1.25 - 0.42;
    float a = smoothstep(0.0, 0.2, f) * smoothstep(hz + 0.5, hz - 2.0, px.y) * (1.0 - smoothstep(0.4, 1.0, u)) * 0.9;
    // (white all over, a little soft blue only along its foot on the water: tied to the edge, the blue drew an
    //  outline round every puff, and a thin puff came out all blue, like an island)
    // (Robb: not this white; a bluish hue all over, far-off cloud seen through the haze over the water)
    vec3 c = mix(vec3(0.74, 0.83, 0.93), vec3(0.87, 0.92, 0.975), smoothstep(hz - 0.5, hz - 6.0, px.y));
    acc = acc * (1.0 - a) + c * a; A = A * (1.0 - a) + a;
  }
  for (int i = 0; i < 14; i++) {
    if (i >= count) break;
    vec4 a = cl[i], b = cm[i];
    vec2 p = px - a.xy;
    float u = p.x / a.z, v = p.y / a.w;
    if (abs(u) > 1.0 || abs(v) > 1.5) continue;
    float env = pow(1.0 - u * u, 1.3) * exp(-v * v * 3.2);          // the soft boundary: long, thin, melting away at both ends
    float z = t * 0.02 + b.y;                                        // time, through the pattern's third axis
    float patch = n3(vec3(p.x / 150.0 + b.y, p.y / 26.0, z * 0.7)); // where the veil is thicker and thinner
    float fib = 0.6 * n3(vec3(p.x / 85.0, p.y / 5.5 + b.y, z)) + 0.4 * n3(vec3(p.x / 40.0 + b.y, p.y / 2.6, z * 1.3));   // level strands
    // (per PIXEL, not per cloud: the part of a long cloud that is already in the right window is yellow and SOFT while
    //  the rest of it is still dusky. Decided by the cloud's centre, a wide cloud stayed dark half-way across. Robb)
    float ty = tow.y > tow.x ? smoothstep(tow.x, tow.y, px.x) : 0.0;
    float d = env * smoothstep(b.z, b.z + 0.42 + 0.35 * ty, 0.5 * patch + 0.5 * fib + 0.35 * env - 0.1);
    float al = clamp(d * b.x * 1.25 * (1.0 - 0.3 * ty), 0.0, 1.0);
    float g = clamp(0.25 + 0.75 * (v * 0.5 + 0.5), 0.0, 1.0) * (0.55 + 0.45 * d);   // lit from below (the evening): underside bright
    // (LESS orange and MORE yellow, not all yellow, Robb: the cloud goes a little over half-way to the yellow colouring)
    vec3 c = mix(mix(top1, low1, g), mix(top2, low2, g), 0.55 * ty);
    acc = acc * (1.0 - al) + c * al; A = A * (1.0 - al) + al;
  }
  gl_FragColor = vec4(acc, A);
}`;
const WISP_VERT = `attribute vec2 p; varying vec2 uv; void main() { uv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5); gl_Position = vec4(p, 0.0, 1.0); }`;

/**
 * THE MID-DAY BANK (Robb, Dec 21): the only cloud of the mid-day sky. The cloud of the left window (cloud-a-8, cut from
 * the picture he supplied) no longer stands still: a CONTINUOUS STREAM of it comes out from behind the curtain, slides
 * down the mountain along its own slope, and is gone once it is behind the window frame; the next is always already
 * on its way, overlapping the one ahead, so the mountain is never bare. Each one morphs as it goes (the shader eats
 * into its outline with a slow noise, see WISP_FRAG). Needs WebGL; without it the three standing clouds are drawn.
 * (The first versions slid copies of a cloud PICTURE down the slope and ate at their outline: rejected, Dec 21: it
 *  must not be a static image.)
 */
// MANY clouds, all GENERATED (the shader makes each one; nothing is a picture): three lanes of them along the ridge, the
// big ones behind and slowest, the small ones in front and quickest, so they pass one another. Every cloud has its own
// size, which grows and shrinks on its own irregular rhythm, and its billows change faster than it travels.
//  speed: px/s forward (clear; wind is 2.5 x: 2 and 5 px/s, Robb's numbers); morph: how fast the billows change;
//  lanes: off = how far above the ridge its clouds ride (in radii), gap = px between them, k = how much of the room
//  under Robb's line its clouds take (the back lane reaches the line, the front ones are smaller).
// (speed 1 since Dec 22 2026, was 0.3125: at that rate a head took minutes to move its own width while its billows
//  changed many times over, so the clouds read as CHANGING IN PLACE. Robb: the change must come WITH movement forward.
//  Wind keeps its old pace: 0.3125 x 4 = 1 x 1.25.)
const BANK = { speed: 1, wind: 1.25, morph: 0.0075, windMorph: 4, alpha: 0.92,
  lanes: [{ off: 0.62, gap: 105, speed: 0.7, k: 1 }, { off: 0.42, gap: 88, speed: 1, k: 0.72 }, { off: 0.3, gap: 70, speed: 1.3, k: 0.48 }] };
/** The general top of the bank (Robb's red line), scene px: x, y pairs. The same line as topLine() in the shader. */
const BANK_TOP = [[195, 2], [225, 18], [250, 28], [275, 42], [300, 55], [320, 75], [355, 80], [380, 97], [420, 112], [455, 126], [490, 140], [520, 150]];
/** The real mountain ridge of the mid-day picture, scene px (the same line as ridgeY() in the shader). */
const RIDGE_PTS = [[298, 163], [304, 162], [310, 162], [316, 162], [322, 164], [328, 165], [334, 166], [340, 166], [346, 165], [352, 165], [358, 165], [364, 167], [370, 169], [376, 171], [382, 172], [388, 173], [394, 174], [400, 174], [406, 174], [412, 175], [418, 177], [424, 179], [430, 181], [436, 182], [442, 183], [448, 185], [454, 185], [460, 186], [466, 187], [472, 188], [478, 190], [484, 190], [490, 191], [496, 191], [502, 191], [508, 191], [514, 191]];
const ridgeAt = (x: number): number => { let y = RIDGE_PTS[0][1] - Math.max(0, RIDGE_PTS[0][0] - x) * 0.15; for (let q = 0; q < RIDGE_PTS.length - 1; q++) y += (RIDGE_PTS[q + 1][1] - RIDGE_PTS[q][1]) * Math.max(0, Math.min(1, (x - RIDGE_PTS[q][0]) / (RIDGE_PTS[q + 1][0] - RIDGE_PTS[q][0]))); return y; };
const bankTop = (x: number): number => { let y = BANK_TOP[0][1] - Math.max(0, BANK_TOP[0][0] - x) * 0.3; for (let q = 0; q < BANK_TOP.length - 1; q++) y += (BANK_TOP[q + 1][1] - BANK_TOP[q][1]) * Math.max(0, Math.min(1, (x - BANK_TOP[q][0]) / (BANK_TOP[q + 1][0] - BANK_TOP[q][0]))); return y; };
/** Smooth, never-repeating 1D noise, 0..1 (for a cloud's growing and shrinking over time). */
const drift1 = (x: number, seed: number): number => { const i = Math.floor(x), f = x - i, t = f * f * (3 - 2 * f); return rnd(i, seed) * (1 - t) + rnd(i + 1, seed) * t; };
/** How far the bank has travelled (px), module scope: it keeps its place across page trips. */
/** A different bank on EVERY page load (Robb: nothing pre-canned): the clouds' sizes, places, shapes and the moment
 *  in their morphing all start from this random number. Without it every load replayed the same clouds. */
/** Dev only: `?bank=<px>` starts the bank that far along, with the same clouds every load (to step it through time). */
const DEV_BANK = typeof location !== 'undefined' && isDevMode() ? new URLSearchParams(location.search).get('bank') : null;
const BANK_VISIT = DEV_BANK != null ? 4242 : Math.floor(Math.random() * 90000);
let bankDrift = DEV_BANK != null ? Number(DEV_BANK) || 0 : Math.random() * 4000;
/** A CLOUD GETS SMALLER AS IT ROLLS DOWN THE MOUNTAIN (Robb, Dec 22 2026: not flatter, smaller; and the big one behind
 *  it a little smaller too, still as big as the one that was in front). Its size is its size at the curtain times
 *  bankShrink(x): how much room there is between the ridge and his line at x, against the room at x 300, never under
 *  0.42. And it SLOWS as it shrinks (bankX: its even travel mapped to where it is, dx = shrink), so the clouds close
 *  up in step with their size and the bank stays whole, without holding every cloud at one size to cover the gaps
 *  (which is what made two big heads stand in the same two places with a dip between them). */
const BANK_X0 = 300;
// (an EVEN shrink, 1 at x 300 to 0.45 at the frame, x 520. Tied to the room under the line it fell to its floor by x 455:
//  the clouds were crushed and all but stopped there, a wall they never got past. Robb.)
const bankShrink = (x: number): number => x <= BANK_X0 ? 1 : Math.max(0.45, 1 - 0.55 * (x - BANK_X0) / 220);
const BANK_MAP: number[] = (() => { const m = [BANK_X0]; for (let i = 1; i <= 500; i++) m.push(m[i - 1] + 2 * bankShrink(m[i - 1])); return m; })();
const bankX = (s: number): number => { if (s <= BANK_X0) return s; const u = Math.min(499.999, (s - BANK_X0) / 2), i = Math.floor(u); return BANK_MAP[i] + (BANK_MAP[i + 1] - BANK_MAP[i]) * (u - i); };
/** The balcony's view of the same bank: on past the desk's window frame, along Robb's red line (Dec 30: "smaller and taper into
 *  the horizon"): the room between that line and the horizon, scene px: x, px above the horizon. Up to the frame it is the
 *  desk's own bank, cloud for cloud. */
const TAPER = [[520, 57], [606, 51], [653, 40], [688, 24], [713, 17], [751, 14], [783, 6], [830, 3]];
const taper = (x: number): number => { for (let q = 1; q < TAPER.length; q++) if (x <= TAPER[q][0]) { const [a, u] = TAPER[q - 1], [b, v] = TAPER[q]; return u + (v - u) * Math.max(0, x - a) / (b - a); } return 3; };
const wideShrink = (x: number): number => x <= 520 ? bankShrink(x) : 0.45 * taper(x) / 57;
const WIDE_MAP: number[] = (() => { const m = [BANK_X0]; for (let i = 1; i <= 1400; i++) m.push(m[i - 1] + 2 * Math.max(0.2, wideShrink(m[i - 1]))); return m; })();
const wideX = (s: number): number => { if (s <= BANK_X0) return s; const u = Math.min(1399.999, (s - BANK_X0) / 2), i = Math.floor(u); return WIDE_MAP[i] + (WIDE_MAP[i + 1] - WIDE_MAP[i]) * (u - i); };
let bankMorph = 0;
/** When the bank was last moved on (one clock, however many windows draw it). */
let bankAt = 0;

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
/** The night stars' travel (see draw()): the pattern's size (a little wider than the scene, so a star wraps out of
 *  sight), the direction they move in (up and to the LEFT, ~30 deg above level) and how fast, px a second. */
const STAR_W = W + 40, STAR_H = 184, STAR_DIR = [0.545, 0.839] as const;
// (DIRECTION: the window looks WEST over the Pacific (the sun sets there in the evening scene), from 33 deg north. Stars
//  in the west are SETTING: they slide down and to the right, at 90 - 33 = 57 deg from level. That is what a real sky
//  does here; Robb asked for a suggestion after trying up-right and up-left. Real rate: 15 deg an hour, ~0.1 px/s.)
/** Seconds to add to UTC seconds-of-day to get San Diego's (worked out once; the stars' live clock). */
const SD_SHIFT = (() => {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' }).formatToParts(new Date());
    const n = (t: string) => Number(parts.find(p => p.type === t)?.value ?? 0);
    return (n('hour') % 24) * 3600 + n('minute') * 60 + n('second') - Math.floor(Date.now() / 1000) % 86400;
  } catch { return -8 * 3600; }
})();
const STAR_SPEED = 0.1;   // the REAL rate: the sky turns 15 deg an hour; the scene is ~25 px a degree, so ~375 px an hour. (18, the big plane's speed, was used to judge the motion.)

/** The sky masks as canvases whose ALPHA is the mask (sky/cut-<name>.png, artifacts/make-sky-cuts.py), made once each. */
const MASKS = new Map<string, HTMLCanvasElement>();
const maskName = (time: string) => SKIES[time]?.mask ?? time;
function maskCanvas(name: string, img: HTMLImageElement): void {
  if (MASKS.has(name)) return;
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  c.getContext('2d')!.drawImage(img, 0, 0);
  MASKS.set(name, c);
}

/** A cloud's picture softened by `r` of its own px, made ONCE for each step of softness: a canvas `filter` is worked out on the PROCESSOR in Safari, and it was
 *  asked for cloud by cloud, fifteen times a second. */
const SOFT = new Map<string, HTMLCanvasElement>();
function softened(im: HTMLImageElement, r: number): HTMLCanvasElement | HTMLImageElement {
  const q = Math.round(r * 2) / 2; if (!q || !im.naturalWidth) return im;
  const key = im.src + q; let c = SOFT.get(key);
  if (!c) { c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d')!; g.filter = `blur(${q}px)`; g.drawImage(im, 0, 0); if (SOFT.size > 60) SOFT.clear(); SOFT.set(key, c); }
  return c;
}

@Component({
  selector: 'app-sky-sprites',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #cv class="sky" aria-hidden="true"></canvas><canvas #wg class="sky wg" width="1670" height="200" aria-hidden="true"></canvas><canvas #was class="was" aria-hidden="true"></canvas><canvas #cur class="cur" aria-hidden="true"></canvas>`,
  host: { '[class.on]': 'ready() && !hidden()', '[class.free]': "view() !== 'desk'", '[style.width.cqw]': 'vw() / 16.7', '[style.height.cqw]': 'high() / 16.7', '[style.--m]': 'maskUrl()', '[style.--gm]': 'glassUrl()' },
  styles: `
    :host { position: absolute; left: 0; top: 0; width: 100%; height: ${H * CQW}cqw; pointer-events: none; opacity: 0; }
    /* (in and out on the weather's own 1.2 s: it used to be cut off at once when a storm or fog came in) */
    :host { transition: opacity 1.2s ease; }
    /* (its own stacking context: the live clouds' canvas has a z-index, to sit above the fading snapshot. Without this
       that z-index lifted the clouds out of the sky and ABOVE everything after it in the scene, the hour's light
       included: at 16:30 the sky was warm and the cloud bank still plain white. Robb's screenshot.) */
    :host { isolation: isolate; }
    :host(.on) { opacity: 1; }
    /* the sky as it WAS, faded out over the sky as it is now: a change of time of day or of rain's cloudless sky is a
       dissolve, in step with the scene's own, never a cut (the canvas is opaque: redrawn at once it jumped ahead) */
    /* the live wisps (WebGL), over the 2D sky */
    .wg { position: absolute; inset: 0; }
    .was { position: absolute; inset: 0; opacity: 0; }
    canvas { display: block; width: 100%; height: 100%; }
    :host(.free) .cur { display: none; }
    /* THE SKY'S MASK IS DRAWN INTO THE CANVAS (draw(), destination-in), not set as a CSS mask. A CSS mask image that
       changes with the time of day is decoded when it is first painted: in a real, GPU-drawn browser the sky canvas
       was masked by a picture not yet there and vanished for a few frames at every change of scene, the photo's own
       sky flashing through (Robb, many times; never seen in a software-drawn test browser). Only the thin live
       wisps (WebGL) still take theirs from CSS. */
    .wg {
      /* (ABOVE the old sky's fading snapshot: under it, the live clouds were dimmed by the snapshot everywhere except in
         the strip at the skyline that the snapshot does not reach, and stood out there as a white band during a change) */
      z-index: 1;
      -webkit-mask: var(--m) 0 0 / 100% 100% no-repeat; mask: var(--m) 0 0 / 100% 100% no-repeat;
      /* (an ALPHA mask: an iPhone does not apply a luminance one to a WebGL canvas, and the clouds lay over the monitor) */
    }
    /* The far banks seen THROUGH the sheer curtain (Robb: they are behind the curtains too): the same clouds, softened by the fabric and at the strength the glass mask
       gives the view behind it. Lightens the fabric (screen), so the weave's threads stay. It is drawn small, softened and cut to the fabric already (veil, below): as the
       whole sky behind a CSS blur and three masks it was the dearest thing on the desk in Safari, which did all of that on the processor. */
    .cur { position: absolute; left: 0; top: 0; width: ${CUR_W / 16.7}cqw; height: 100%; mix-blend-mode: screen; opacity: 0.38; }
    :host(.free) .wg { -webkit-mask: none; mask: none; }
    @media (prefers-reduced-motion: reduce) { :host { display: none; } }
  `,
})
export class SkySprites {
  readonly time = input.required<string>();
  /** The time of day that is coming next (Landing names it before it changes the scene): got ready out of sight. */
  readonly next = input('');
  /** The picker's time, minutes after midnight, or null = live: the night stars stand where that hour puts them. */
  readonly starMinutes = input<number | null>(null);
  readonly hidden = input(false);
  /** Scene px / s: very slow on a clear or rainy day, quicker in wind. */
  readonly speed = input(2.2);
  /** Rain (Robb): the clear sky with NO clouds and no stars; the greyish hue over it is weather.ts's `.wet`. */
  readonly overcast = input(false);
  /** Another window onto the same sky (landing/rooms/outside.ts). 'wide': all of it, nothing of the desk's in front.
   *  'south': only the clouds, for the music room's window along the hillside: the stretch of them that is still on its way to the
   *  desk's own window (UPWIND px behind), drawn SOUTH_K times as large.
   *  'tall': 'wide', with UP rows more of it overhead.
   *  'before': only the clouds of 'tall', the piece before the desk's left edge (LEFT px), for the view round that corner.
   *  'beyond': only the clouds, over VW px instead of the scene's 1670: the piece past the desk's right edge. */
  readonly view = input<'desk' | 'wide' | 'tall' | 'before' | 'beyond' | 'south'>('desk');
  /** The bank as the balcony has it, on past the desk's window frame. */
  private get far(): boolean { return this.view() === 'wide' || this.view() === 'tall' || this.view() === 'before' || this.view() === 'south'; }
  private get up(): number { return this.view() === 'tall' || this.view() === 'before' ? UP : 0; }
  /** Where this window begins, px before the desk's left edge. */
  private get off0(): number { return this.view() === 'before' ? LEFT : 0; }
  protected high(): number { return H + this.up; }
  protected vw(): number { return this.view() === 'beyond' ? VW : this.view() === 'before' ? LEFT : W; }
  readonly ready = signal(false);
  private readonly cv = viewChild.required<ElementRef<HTMLCanvasElement>>('cv');
  private readonly cur = viewChild.required<ElementRef<HTMLCanvasElement>>('cur');
  private readonly was = viewChild.required<ElementRef<HTMLCanvasElement>>('was');
  private readonly wg = viewChild.required<ElementRef<HTMLCanvasElement>>('wg');
  private gl: WebGLRenderingContext | null = null;
  private glU: Record<string, WebGLUniformLocation | null> = {};
  /** This frame's live wisps: [cx, cy, half-length, half-thickness, strength, place in the pattern, threshold, colour mix]. */
  private wisps: number[][] = [];
  private bankReady = false;
  /** The live bank is being drawn this frame: the standing clouds of its sky are not. */
  private bankOn = false;
  /** When the current time of day's sky took over (0 = it was there from the start), and how present its clouds are, 0..1. */
  private arrivedAt = 0;
  private pres = 1;
  private initWisps(): void {
    const big = this.view() === 'south' ? SOUTH_K : 1;
    this.wg().nativeElement.width = this.vw() * big; this.wg().nativeElement.height = this.high() * big;
    const gl = this.wg().nativeElement.getContext('webgl', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false });
    if (!gl) return;
    const sh = (type: number, src: string) => { const o = gl.createShader(type)!; gl.shaderSource(o, src); gl.compileShader(o); return o; };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, WISP_VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, WISP_FRAG)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;                 // no shader: the wisps fall back to pictures
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['res', 't', 'count', 'cl', 'cm', 'top1', 'low1', 'top2', 'low2', 'tow', 'bk', 'bcount', 'bstr', 'bt', 'bmode', 'bdrift', 'bfoot', 'bopen']) this.glU[n] = gl.getUniformLocation(prog, n);
    gl.uniform2f(this.glU['res'], this.vw(), this.high()); gl.uniform2f(gl.getUniformLocation(prog, 'over'), this.off0, this.up); gl.viewport(0, 0, this.vw() * big, this.high() * big);
    if (big > 1) { gl.enable(gl.SCISSOR_TEST); gl.scissor(220 * big, 0, 470 * big, H * big); }      // (only what that window shows)
    gl.uniform1f(this.glU['bstr'], BANK.alpha);
    gl.uniform1f(this.glU['bfoot'], isDevMode() && /[?&]foot=0/.test(location.search) ? 0 : 1);
    gl.uniform1f(this.glU['bopen'], this.view() === 'desk' ? 0 : 1);   // (1: the scraps that come out from behind the monitor are not drawn: no monitor)
    gl.uniform1f(this.glU['bmode'], 1);   // the lit-surface bank (was dev-only behind ?bank2; the default since Robb signed it off)
    this.gl = gl;
    this.bankReady = true;
  }
  private drawWisps(sky: (typeof SKIES)[string], ts: number): void {
    const gl = this.gl; if (!gl) return;
    const list = this.wisps.slice(0, 14), cl = new Float32Array(56), cm = new Float32Array(56);
    list.forEach((w, i) => { cl.set(w.slice(0, 4), i * 4); cm.set(w.slice(4, 8), i * 4); });
    const tn = sky.tint ?? [[255, 255, 255], [255, 255, 255], [255, 255, 255], [255, 255, 255]];
    (['top1', 'low1', 'top2', 'low2'] as const).forEach((n, i) => gl.uniform3f(this.glU[n], tn[i][0] / 255, tn[i][1] / 255, tn[i][2] / 255));
    gl.uniform2f(this.glU['tow'], sky.toward?.[0] ?? 0, sky.toward?.[1] ?? 0);
    gl.uniform1f(this.glU['t'], ts % 100000); gl.uniform1i(this.glU['count'], list.length);
    gl.uniform4fv(this.glU['cl'], cl); gl.uniform4fv(this.glU['cm'], cm);
    // the mid-day bank: where each of its clouds is now
    const bk = new Float32Array(384); let bn = 0;
    if (sky.bank && this.bankReady && !this.overcast()) {
      const nowS = performance.now() / 1000, dtb = bankAt ? Math.min(2, nowS - bankAt) : 0; bankAt = nowS;
      bankDrift += dtb * BANK.speed * (this.speed() > 1 ? BANK.wind : 1);
      const ridge = ridgeAt;
      const cand: number[][] = [];
      BANK.lanes.forEach((ln, li) => {
        const dl = (bankDrift + (this.view() === 'south' ? UPWIND : 0)) * ln.speed;
        // (every cloud from well behind the curtain to well behind the frame. This range used to stop at x 420: every
        //  cloud was dropped there, in plain view, all at once: the parts Robb saw suddenly vanish at the front.)
        for (let n = Math.floor((dl - (this.far ? 2300 : 1040)) / ln.gap); n <= Math.ceil((dl + (this.up ? 420 + this.off0 : 260)) / ln.gap); n++) {
          const sd = n * 7 + li * 1009 + BANK_VISIT, sx = 120 + dl - n * ln.gap - ln.gap * 0.45 * rnd(sd, 613);
          if (sx < (this.up ? -280 - this.off0 : -120) || sx > (this.far ? 2400 : 1150)) continue;
          const far = this.far, cx = far ? wideX(sx) : bankX(sx), xr = Math.min(cx, BANK_X0), sh = far ? wideShrink(cx) : bankShrink(cx);
          if (cx > (this.far ? 850 : 700)) continue;                                      // (from behind the curtain to the frame)                                      // (only where they can be seen: curtain's edge to the frame)
          // its size now: its own, swelling and shrinking between 70% and 130% of it, a full swing in ~20-45 s
          // ITS SIZE IS SET BY WHERE IT IS: as tall as the room between the ridge and Robb's line there (so big at the
          // curtain, small by the window frame: it ends nothing like it began), times its lane's share, and swelling
          // and shrinking by 15% either way on its own slow rhythm. Its billows change many times over on the way.
          // (never smaller than its lane's spacing can cover, Robb: the leading edge must NEVER break up and leave open
          //  sky before the frame: the back lane's clouds always overlap, so the bank is whole until the frame hides it)
          const R = sh * Math.max(60 * ln.k, (ridge(xr) - bankTop(xr)) / (ln.off + 1.1) * ln.k * (0.55 + 0.8 * rnd(sd, 651)) * (0.94 + 0.12 * drift1(nowS / (10 + 13 * rnd(sd, 641)) + 40 * rnd(sd, 643), sd + 0.5)));
          // (near the frame the room under the line is smaller than a cloud: there it sits LOWER, sunk behind the ridge,
          //  with only its crest over the mountain, so it stays a whole cloud right up to the frame)
          cand.push([li * 1e6 - n, cx, Math.max((cx > 520 ? 193 : ridge(cx)) - ln.off * R, (cx > 520 ? 193 - taper(cx) : bankTop(cx)) - 8 * (cx > 520 ? taper(cx) / 57 : 1) + R * 0.95) + 6 * (cx > 520 ? taper(cx) / 57 : 1) * (rnd(sd, 617) - 0.5), R, rnd(sd, 631) * 53]);
        }
      });
      // (drawn in a FIXED order, back lane first, each lane from the frame back to the curtain: sorted by size, two
      //  clouds swapped places whenever one outgrew the other, and a chunk vanished in plain view)
      cand.sort((a, b) => a[0] - b[0]);
      // EVERY cloud is drawn, always (room for 64; there are never more than ~45). The list used to be cut at 40, and
      // since the clouds were made to close up toward the frame there were 44: the cut took the back lane's clouds
      // nearest the curtain, and which ones changed as others came and went, so a whole cloud VANISHED in plain view
      // and another APPEARED from nowhere (Robb). A cloud only ever comes in from behind the curtain, far left, and
      // only ever leaves behind the window frame.
      for (const c of cand.slice(0, 96)) { bk.set(c.slice(1), bn * 4); bn++; }
      // (the morphing runs at HALF rate in wind, Robb. Its clock is added up, not read off the time, so the change of
      //  rate never makes the shapes jump.)
      gl.uniform1f(this.glU['bdrift'], bankDrift % 100000);
      bankMorph += dtb * BANK.morph * (this.speed() > 1 ? BANK.windMorph : 1);
      gl.uniform1f(this.glU['bt'], (bankMorph + BANK_VISIT % 37) % 10000);
    }
    this.bankOn = bn > 0;
    gl.uniform4fv(this.glU['bk'], bk); gl.uniform1i(this.glU['bcount'], bn);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (list.length || bn) gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  /** Keep the sky as it is now on top, and fade it away over `ms`: call just before the picture underneath changes. */
  private dissolve(ms: number, ease: string, scene = false): void {
    if (!this.ready()) return;
    const c = this.cv().nativeElement, w = this.was().nativeElement;
    if (!c.width) return;
    w.width = c.width; w.height = c.height;
    const wc = w.getContext('2d');
    if (wc) {
      wc.globalCompositeOperation = 'source-over'; wc.clearRect(0, 0, w.width, w.height);
      const mk = this.view() === 'desk' ? MASKS.get(this.shownMask) : null;
      wc.drawImage(c, 0, 0);
      if (this.gl) wc.drawImage(this.wg().nativeElement, 0, 0, c.width, c.height);
      // (ALWAYS cut to the mask here, whatever state the canvas was in: this copy has no mask of its own)
      if (mk) { wc.globalCompositeOperation = 'destination-in'; wc.drawImage(mk, 0, 0, c.width, c.height); }
      else if (this.view() === 'desk') wc.clearRect(0, 0, w.width, w.height);
      wc.globalCompositeOperation = 'source-over';
    }
    this.unfollow?.(); this.unfollow = undefined;
    // (a change of time of day: the old sky goes exactly as the old scene picture goes, frame by frame: scene-fade.ts)
    if (scene) {
      const host = this.hostEl.nativeElement;
      void host;
      // (while the old sky goes, the new one is cut to the old sky's mask too: see draw())
      this.swapMask = this.shownMask;
      // (the live clouds' own canvas comes in WITH the scene: at full strength from the start it stood, uncovered, in
      //  the strip under the old sky's snapshot wherever the new mask reaches lower: a white band along the skyline)
      const wg = this.wg().nativeElement, to = this.time();
      wg.style.opacity = '0';
      const offWg = onSceneMix(() => { wg.style.opacity = String(sceneShare(to)); });
      const stop = followScene(w, to, () => { this.swapMask = ''; offWg(); wg.style.opacity = ''; });
      this.unfollow = () => { stop(); offWg(); wg.style.opacity = ''; this.swapMask = ''; };
      return;
    }
    w.style.transition = 'none'; w.style.opacity = '1'; void w.offsetWidth;
    w.style.transition = `opacity ${ms}ms ${ease}`; w.style.opacity = '0';
  }
  private unfollow?: () => void;
  private readonly hostEl = inject<ElementRef<HTMLElement>>(ElementRef);
  private shownMask = '';   // the NAME of the mask the sky on screen is cut to
  private swapMask = '';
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
  glassUrl(): string { return 'url(/glass/mask-afternoon.png)'; }   // (one file: the four are identical)
  maskUrl(): string { return `url(/sky/cut-${SKIES[this.time()]?.mask ?? this.time()}.png)`; }
  private halt?: () => void;
  private load = 0;
  private unseen = false;
  private turnOf = 0;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const vis = () => (document.hidden ? this.stop() : this.start());
      document.addEventListener('visibilitychange', vis);
      destroyRef.onDestroy(() => { document.removeEventListener('visibilitychange', vis); this.stop(); if (this.view() === 'desk') unmountLayer('sky'); this.gl?.getExtension('WEBGL_lose_context')?.loseContext(); this.gl = null; });
      if (this.view() === 'desk') mountLayer('sky');
      this.initWisps();
      this.fetch(this.time());
    });
    effect(() => { const t = this.time(); if (this.sprites.length) this.fetch(t); });
    effect(() => { const t = this.next(); if (t && this.sprites.length) this.prepare(t); });
    effect(stop => {
      if (!this.hidden()) { this.unseen = false; wakeLayers(); return; }
      const t = setTimeout(() => { this.unseen = true; }, 1300); stop(() => clearTimeout(t));      // (it fades out first)
    });
  }

  private told(time: string): void { if (this.view() === 'desk') layerReady('sky', time); }
  /** The pictures of a time of day's sky, loaded and decoded. */
  private loadSky(time: string): Promise<HTMLImageElement[]> {
    const img = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => { (i.decode ? i.decode() : Promise.resolve()).then(() => ok(i), () => ok(i)); }; i.onerror = no; i.src = src; });
    const sk = SKIES[time], set = sk.sprite ?? 'cloud';
    return Promise.all([img(`/sky/cut-${maskName(time)}.png`).then(m => { maskCanvas(maskName(time), m); }, () => undefined).then(() => img(this.up ? `/sky/high-${time}.webp` : this.view() === 'wide' ? `/sky/open-${time}.webp` : `/sky/base-${time}.png`)), ...SETS[set].map((_, i) => img(`/sky/${set}-${i}.png`)), ...(sk.lit ? SETS[set].map((_, i) => img(`/sky/${sk.lit}-${i}.png`)) : [])]);
  }
  private held: { time: string; pics: HTMLImageElement[] } | null = null;
  /** The time of day that is COMING: its sky is got ready out of sight, and Landing is told (scene-fade.ts). */
  private prepare(time: string): void {
    if (!SKIES[time] || this.held?.time === time) { this.told(time); return; }
    void this.loadSky(time).then(pics => { this.held = { time, pics }; this.told(time); }, () => this.told(time));
  }

  private fetch(time: string): void {
    const id = ++this.load;
    if (!SKIES[time]) { this.ready.set(false); return; }
    // (got ready beforehand: the swap happens NOW, in the same frame as the scene image's)
    if (this.held?.time === time) { this.apply(time, this.held.pics); return; }
    void this.loadSky(time).then(pics => {
      if (id !== this.load) return;
      this.held = { time, pics };
      this.apply(time, pics);
    }, () => { /* no assets: the still sky shows */ });
  }

  /** Show `time`'s sky, dissolving from the one that is up. */
  private apply(time: string, [b, ...s]: HTMLImageElement[]): void {
    const sk = SKIES[time], set = sk.sprite ?? 'cloud', n = SETS[set].length;
    {
      if (this.loadedFor && this.loadedFor !== time) this.dissolve(700, 'var(--ease-soft)', true);
      this.base = b; this.sprites = (s as HTMLImageElement[]).slice(0, n); this.lit = (s as HTMLImageElement[]).slice(n);
      // (a change of time of day: the old time's clouds go with the old sky, quickly, over the scene's 700 ms; the NEW
      //  time's clouds are not there yet. They grow in afterwards, from 0.5 s on, over 1.3 s: see `pres` in draw.)
      if (this.loadedFor && this.loadedFor !== time) this.arrivedAt = performance.now();
      this.loadedFor = time; this.shownMask = maskName(time);
      this.draw(); this.ready.set(true); this.start();
    }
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
    const vw = this.vw(), south = this.view() === 'south', ox = this.off0, beyond = this.view() === 'beyond' || ox > 0 || south, k = Math.min(devicePixelRatio || 1, 2) * (south ? SOUTH_K : 1) * sizeOf(c).w / vw;
    const w = Math.max(1, Math.round(vw * k)), up = this.up, h = Math.max(1, Math.round((H + up) * k));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const g = c.getContext('2d')!;
    (g as CanvasRenderingContext2D & { reset?: () => void }).reset?.();   // (and no state can leak from one frame to the next)
    const now = performance.now(), sec = driftAt ? Math.min(2, (now - driftAt) / 1000) : 0, dt = sec * this.speed();
    driftAt = now;
    // (a moving sky starts somewhere different on every visit: each deck a random way along its endless row. Robb)
    const own = (drift[this.time()] ??= sky.decks.map(dk => (dk.start ?? 0) + (sky.moving ? Math.random() * 60000 : 0)));
    const d = south ? own.map((v, i) => v + UPWIND * (sky.decks[i].abs != null ? 0 : sky.decks[i].speed)) : own;
    const ts = now / 1000;
    g.setTransform(k, 0, 0, k, ox * k, up * k);
    g.globalAlpha = 1; g.filter = 'none'; g.imageSmoothingQuality = 'high';
    const oc = this.overcast();
    // (rain's sky comes and goes over the weather's 1.2 s. The snapshot is taken HERE, before anything is drawn: the
    //  canvas still holds the last finished frame, stars and all. Taken after the base was laid, as it used to be, it
    //  caught a bare, uncut sky: a dark slab across the curtain, the frames and the monitor at every change to or from rain.)
    if (oc !== this.wasOvercast) { this.wasOvercast = oc; if (this.loadedFor) this.dissolve(1200, 'ease'); }
    if (base && !beyond) g.drawImage(base, 0, -up, W, H + up); else g.clearRect(-ox, -up, vw, H + up);
    if (sky.stars && !oc && !beyond) {
      // STARS, drawn UNDER the clouds (a passing cloud hides the ones behind it). Robb, Dec 22 2026: more realistic.
      // What a real sky over a lit coast under a full moon looks like, and the evenly sized white dots did not:
      //  - BRIGHTNESS falls off steeply: a handful of bright stars, a few dozen middling ones, and a great many at the
      //    edge of sight (most of the count is those). Size goes with brightness; the faint ones are sub-pixel points.
      //  - the bright ones have a small soft GLOW round a tight core, not a hard disc;
      //  - they are not spread evenly: the sky has richer and emptier patches;
      //  - MOONLIGHT washes them out, gradually, over a wide area round the moon; HAZE dims and warms them toward
      //    the horizon, where only the brighter ones get through;
      //  - COLOUR is mostly white to faintly blue, a few warm ones;
      //  - they TWINKLE quickly and slightly, not on a slow pulse: hardly at all overhead, clearly low down, and the
      //    bright ones most (two unrelated rhythms each, so none looks like a blinking light).
      const [mx, my] = sky.moon ?? [-999, -999];
      const ss = (a: number, b: number, v: number) => { const u = Math.max(0, Math.min(1, (v - a) / (b - a))); return u * u * (3 - 2 * u); };
      // THE SKY TURNS (Robb, Dec 22 2026): through the night the stars travel up and to the LEFT (bottom right to
      // top left, about 30 deg above level), very slowly. Each star keeps its own place in the pattern; the whole pattern
      // slides and wraps: one that leaves at the top or the left comes back in at the skyline or the right. Everything
      // that depends on WHERE a star is (haze, the moon's glow, brightness with height) is worked out from where it is
      // now and changes smoothly, so a small faint star low down grows brighter as it climbs and new faint ones come
      // in behind it; nothing pops on or off. STAR_SPEED is px a second along that line: 18 for now, the big plane's
      // speed, so the motion can be judged; to be slowed to the real rate once he has agreed it.
      // THE STARS FOLLOW THE SCENE'S CLOCK (Robb): where they stand is a function of the time of night. Live, that is
      // San Diego's clock, running; with the picker's slider moved it is the slider's time, so dragging it through
      // the night turns the sky with it (an hour of clock = 360 px along their line). Counted from noon, so the
      // pattern's wrap falls in daylight.
      const pick = this.starMinutes();
      const clock = pick != null ? pick * 60 : (Date.now() / 1000 + SD_SHIFT) % 86400;
      const travel = ((clock + 43200) % 86400) * STAR_SPEED;
      // THE PATTERN (Robb's reference photo, Dec 22 2026: a clear dark sky over hills): stars spread EVENLY over the
      // whole sky, a great many small ones, a fair number of middling ones, a few bright; all the way down, only
      // dimmed by the haze in the last stretch above the skyline. No left / right bias, no patches, no brightening
      // with height (all tried earlier the same day). Round the moon its glow still takes the small ones: only a few
      // brighter stars show there (his rule).
      for (let n = 0; n < sky.stars * (1 + Math.ceil(up / STAR_H)); n++) {
        const r = (j: number) => rnd(n % sky.stars!, 900 + j);
        const x0 = r(0) * STAR_W, y0 = r(1) * STAR_H;
        const x = (((x0 + travel * STAR_DIR[0]) % STAR_W) + STAR_W) % STAR_W - 20;
        const y = (((y0 + travel * STAR_DIR[1]) % STAR_H) + STAR_H) % STAR_H - Math.floor(n / sky.stars) * STAR_H;   // (overhead: the same pattern's next tile, so one that comes down out of it is the one that comes in)
        if (y < -up) continue;
        let mag = Math.pow(r(4), 3.4);                                                    // many faint, some middling, few bright
        // (Robb: HALF as many bright ones, nothing else changed. Every second star that would be bright is a small
        //  one instead, so the total stays the same.)
        if (mag > 0.45 && r(13) < 0.5) mag *= 0.25;
        const low = ss(118, STAR_H, y);
        const dMoon = Math.hypot(x - mx, y - my);
        const wash = ss(70, 330, dMoon);                                                  // the moon's glow: 0 beside it .. 1 well away
        const holds = ss(0.45, 0.6, mag) * ss(40, 70, dMoon);                             // a brighter star holds its own in the glow
        const b = (0.36 + 0.64 * mag) * Math.max(wash, 0.85 * holds) * (1 - 0.85 * low) * (1 - ss(STAR_H - 12, STAR_H, y));
        if (b < 0.02) continue;
        const amp = (0.05 + 0.25 * low) * (0.45 + 0.55 * Math.sqrt(mag));
        const tw = 1 + amp * (0.6 * Math.sin(ts * (2.2 + r(5) * 5) + r(6) * 6.283) + 0.4 * Math.sin(ts * (5.5 + r(2) * 7) + r(3) * 6.283));
        const c = r(7), warm = c < 0.1 + 0.2 * low;
        g.fillStyle = warm ? (c < 0.05 ? '#ffd2a6' : '#ffeedd') : c < 0.72 ? '#f3f6ff' : '#cddcff';
        const rad = 0.4 + 0.55 * Math.pow(mag, 1.4), al = Math.min(1, b * tw);
        if (mag > 0.6) {                                                                  // the glow of a bright one
          g.globalAlpha = al * 0.07; g.beginPath(); g.arc(x, y, rad * 3, 0, 6.283); g.fill();
          g.globalAlpha = al * 0.16; g.beginPath(); g.arc(x, y, rad * 1.8, 0, 6.283); g.fill();
        }
        g.globalAlpha = al;
        g.beginPath(); g.arc(x, y, rad, 0, 6.283); g.fill();
      }
      g.globalAlpha = 1;
    }
    g.filter = 'none';
    // far decks first, so the nearer clouds pass in front of them
    let cover = 0;
    const paint = (g: CanvasRenderingContext2D, sprites: HTMLImageElement[], move: boolean, only?: (dk: Deck) => boolean) => sky.decks.map((deck, i) => ({ deck, i })).filter(e => (MOVING_CLOUDS || sky.moving || e.deck.abs === 0) && !(this.bankOn && e.deck.at != null) && (!only || only(e.deck))).sort((a, b) => a.deck.speed - b.deck.speed).forEach(({ deck, i }) => {
      if (move) own[i] += deck.abs != null ? sec * deck.abs : dt * deck.speed * (sky.moving ? TEST_SPEED : 1);
      const dsoft = sky.soft + (deck.soft ?? 0);
      g.filter = 'none';                                           // (a soft sky's pictures are softened once: `soft`)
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
      for (let n = one ? 0 : Math.floor((d[i] - (vw + span) / (1 - vy)) / deck.gap); n <= (one ? 0 : Math.floor((d[i] + span / (1 - vy)) / deck.gap)); n++) {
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
          const u0 = Math.max(0, Math.min(1, (x + sw / 2 - 280) / ((deck.fade?.[1] ?? 1140) - 280 - 90))); turn = u0 * u0 * (3 - 2 * u0);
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
        if (x > vw + 10 || x + sw < -10) continue;
        const fd = deck.fade ?? sky.fade, gone = fd ? Math.max(0, Math.min(1, (x + sw / 2 - fd[0]) / (fd[1] - fd[0]))) : 0;
        const a = (1 - gone * gone * (3 - 2 * gone)) * (deck.alpha[0] + r(4) * (deck.alpha[1] - deck.alpha[0])) * (0.84 + 0.16 * (0.5 + 0.5 * Math.sin(ts * w2 / 2.3 + ph * 5)));   // (gently: thinned further, the signed-off morning clouds went faint)
        if (move && sky.moon) {
          // how much of the moon this cloud covers (its solid middle taken as an ellipse)
          const ex = (sky.moon[0] - (x + sw / 2)) / (sw * 0.27), ey = (sky.moon[1] - (y + sh / 2)) / (sh * 0.27), e = ex * ex + ey * ey;
          cover = 1 - (1 - cover) * (1 - a * Math.max(0, Math.min(1, (1.15 - e) / 0.8)));
        }
        // (`put`: one picture of the cloud. Where the sky has a second colouring, `sky.toward`, each picture is drawn in
        //  both and cross-faded by where the cloud is: the evening's clouds are orange and dusky on the left and turn
        //  yellower the nearer they get to the sun on the right. Robb.)
        const put = (k2: number, al: number, flip: boolean) => {
          if (sky.toward && this.lit.length && sprites === this.sprites) {
            const tq = Math.max(0, Math.min(1, (x + sw / 2 - sky.toward[0]) / (sky.toward[1] - sky.toward[0]))), ty = tq * tq * (3 - 2 * tq);
            put1(this.sprites, k2, al * (1 - 0.55 * ty), flip); put1(this.lit, k2, al * 0.55 * ty, flip);
          } else put1(sprites, k2, al, flip);
        };
        const put1 = (src: HTMLImageElement[], k2: number, al: number, flip: boolean) => {
          if (sky.moving) al *= this.pres;
          if (al < 0.02) return;
          // the second shape at its OWN size, on the same centre (stretched to the first one's width, a small
          // cloud turning into the bank was drawn three times too big: a huge soft blob)
          const w2 = k2 === id ? sw : sw * SPRITES[k2][0] / SPRITES[id][0], h2 = k2 === id ? sh : sh * SPRITES[k2][1] / SPRITES[id][1];
          const x2 = x + (sw - w2) / 2, y2 = y + (sh - h2) / 2;
          if (deck.erode) {
            const im = src[k2], tc = (this.tmp ??= document.createElement('canvas')), W2 = Math.ceil(w2 * k) + 2, H2 = Math.ceil(h2 * k) + 2;
            if (tc.width < W2 || tc.height < H2) { tc.width = Math.max(tc.width, W2); tc.height = Math.max(tc.height, H2); }
            const tx = tc.getContext('2d')!;
            tx.setTransform(1, 0, 0, 1, 0, 0); tx.globalCompositeOperation = 'source-over'; tx.globalAlpha = 1; tx.filter = 'none'; tx.clearRect(0, 0, tc.width, tc.height);
            if (flip) { tx.translate(W2, 0); tx.scale(-1, 1); }
            tx.drawImage(im, 0, 0, W2, H2);
            tx.setTransform(1, 0, 0, 1, 0, 0); tx.globalCompositeOperation = 'destination-out';
            for (let q = 0; q < 7; q++) {
              const rq = (j: number) => rnd(n * 31 + q, deck.seed + 700 + j), th = q / 7 * 6.283 + rq(0) * 0.9;
              const bx = (0.5 + 0.5 * Math.cos(th)) * W2, by = (0.5 + 0.46 * Math.sin(th)) * H2;
              const br = Math.min(W2, H2) * (0.16 + 0.34 * (0.5 + 0.5 * Math.sin(ts * 6.283 / (38 + 50 * rq(1)) + rq(2) * 6.283)));
              const bg = tx.createRadialGradient(bx, by, br * 0.25, bx, by, br);
              bg.addColorStop(0, 'rgba(0,0,0,0.95)'); bg.addColorStop(1, 'rgba(0,0,0,0)');
              tx.fillStyle = bg; tx.fillRect(bx - br, by - br, 2 * br, 2 * br);
            }
            g.filter = 'none'; g.globalAlpha = Math.min(1, al);
            g.drawImage(tc, 0, 0, W2, H2, x2, y2, w2, h2);
            return;
          }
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
            const tmp = (this.tmp ??= document.createElement('canvas')), im = src[k2];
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
          const pic = dsoft > 0.01 ? softened(src[k2], dsoft * src[k2].naturalWidth / w2) : src[k2];
          if (flip) { g.save(); g.translate(x2 + w2, y2); g.scale(-1, 1); g.drawImage(pic, 0, 0, w2, h2); g.restore(); }
          else if (deck.tilt) {
            // (tilted about a point on its foot 62% along: the front end comes down AND the back, at the curtain, goes up)
            g.save(); g.translate(x2 + w2 * 0.62, y2 + h2); g.rotate(deck.tilt); g.drawImage(pic, -w2 * 0.62, -h2, w2, h2); g.restore();
          } else g.drawImage(pic, x2, y2, w2, h2);
        };
        // ... and for the soft, wispy kinds it turns into ANOTHER shape of its kind on the way (a slow dissolve from one
        // to the other: fine for thin cloud, where two half-shapes just read as one changing wisp)
        if (deck.live && this.gl) {
          // a LIVE wisp: handed to the shader with its boundary (as the deck logic has drawn it out by now), its strength,
          // its own place in the pattern, how far it has dissolved, and how yellow the evening has made it
          if (move) {
            const tq = sky.toward ? Math.max(0, Math.min(1, (x + sw / 2 - sky.toward[0]) / (sky.toward[1] - sky.toward[0]))) : 0;
            this.wisps.push([x + sw / 2, y + sh / 2, sw / 2, Math.max(9, sh * 0.36), (a > 0.02 ? Math.min(1, a / Math.max(0.3, 1 - gone)) : 0) * Math.min(1, this.pres * 1.6), r(20) * 97, 0.4 + 0.5 * Math.max(gone, 1 - this.pres), tq * tq * (3 - 2 * tq)]);
          }
        }
        else if (deck.reshape && deck.into && id2 !== id) { put(id, a * (1 - turn), r(8) < 0.5); put(id2, a * turn, r(12) < 0.5); }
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
    this.wisps.length = 0;
    this.bankOn = !!sky.bank && this.bankReady && !!this.gl && !oc;   // (decided before the 2D pass, so the standing clouds are never drawn together with the bank)
    { const u = this.arrivedAt ? Math.max(0, Math.min(1, (now - this.arrivedAt - 500) / 1300)) : 1; this.pres = u * u * (3 - 2 * u); }
    if (!oc) paint(g, this.sprites, true);
    else if (sky.moon && !beyond) {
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
      g.fillStyle = hide; g.fillRect(mx - 212, -up, 424, H + up);
      const br = 0.8 + 0.2 * Math.sin(ts / 9) * Math.sin(ts / 23 + 1.3);
      g.save(); g.translate(mx - 6, my + 3); g.scale(1.7, 1);
      const glow = g.createRadialGradient(0, 0, 0, 0, 0, 62);
      glow.addColorStop(0, `rgba(112,126,156,${(0.7 * br).toFixed(3)})`); glow.addColorStop(0.35, `rgba(84,98,128,${(0.36 * br).toFixed(3)})`); glow.addColorStop(1, 'rgba(60,72,100,0)');
      g.fillStyle = glow; g.fillRect(-64, -64, 128, 128); g.restore();
      cover = 1.1;                                              // (past 1 on purpose: night-sky's shade tops out at 86% of it)
    }
    this.drawWisps(sky, ts);
    {
      // the far banks once more, for the view through the curtain (.cur): every fourth time, they go a pixel a second
      if (this.view() !== 'desk') return;
      if (this.turnOf++ % 4 === 0) this.veil(oc, sky, paint);
    }
    if (sky.moon && this.view() === 'desk' && Math.abs(cover - this.cover) > 0.02) {
      // told to the scene: the moon's path on the water dims with it (night-sky.ts .moon-shade)
      this.cover = cover;
      (c.closest('.scene') as HTMLElement | null)?.style.setProperty('--moon-cover', cover.toFixed(2));
    }
    if (sky.moon && this.lit.length && !oc) {
      // the moonlit copies, kept only round the moon (a soft radial window)
      const off = (this.off ??= document.createElement('canvas'));
      if (off.width !== w || off.height !== h) { off.width = w; off.height = h; }
      const o = off.getContext('2d')!;
      o.setTransform(k, 0, 0, k, 0, up * k); o.globalCompositeOperation = 'source-over'; o.globalAlpha = 1; o.clearRect(0, -up, W, H + up);
      paint(o, this.lit, false);
      o.filter = 'none'; o.globalAlpha = 1; o.globalCompositeOperation = 'destination-in';
      const [mx, my, mr] = sky.moon, gr = o.createRadialGradient(mx, my, 0, mx, my, mr);
      gr.addColorStop(0, 'rgba(0,0,0,0.95)'); gr.addColorStop(0.3, 'rgba(0,0,0,0.7)'); gr.addColorStop(0.65, 'rgba(0,0,0,0.36)'); gr.addColorStop(1, `rgba(0,0,0,${FAR_LIT})`);   // (the last stop carries on past the radius: the rest of the sky)
      o.fillStyle = gr; o.fillRect(0, -up, W, H + up);
      g.filter = 'none'; g.globalAlpha = 1; g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(off, 0, 0);
    }
    // the sky's mask, drawn in (see the note on .wg in the styles); during a change of scene the old sky's too
    const mk = this.view() === 'desk' ? MASKS.get(maskName(this.time())) : null;
    if (mk) {
      g.setTransform(1, 0, 0, 1, 0, 0); g.filter = 'none'; g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in';
      g.drawImage(mk, 0, 0, c.width, c.height);
      const m2 = this.swapMask ? MASKS.get(this.swapMask) : null;
      if (m2 && m2 !== mk) g.drawImage(m2, 0, 0, c.width, c.height);
      g.globalCompositeOperation = 'source-over';
    }
  }

  private veilMask?: { of: HTMLCanvasElement | undefined; c: HTMLCanvasElement };
  private veilTmp?: HTMLCanvasElement;
  /** The clouds behind the curtain, a third of the scene's size: laid down softened (a bell curve of 5 scene px, across and then down, as sums of shifted copies), then
   *  cut to the fabric (left of its leaning edge, not the open sky, not below the ridge). */
  private veil(oc: boolean, sky: (typeof SKIES)[string], paint: (g: CanvasRenderingContext2D, sprites: HTMLImageElement[], move: boolean, only?: (dk: Deck) => boolean) => void): void {
    const cc = this.cur().nativeElement, S = 1 / 3, w = Math.round(CUR_W * S), h = Math.round(H * S); if (cc.width !== w || cc.height !== h) { cc.width = w; cc.height = h; }
    const g = cc.getContext('2d')!; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h);
    if (this.bankOn) g.drawImage(this.wg().nativeElement, 0, 0, CUR_W * this.wg().nativeElement.width / this.vw(), this.wg().nativeElement.height, 0, 0, w, h);
    else if (!oc && sky.decks.some(dk => dk.clipX != null)) { g.setTransform(S, 0, 0, S, 0, 0); paint(g, this.sprites, false, dk => dk.clipX != null); g.setTransform(1, 0, 0, 1, 0, 0); }
    else return;
    const t = (this.veilTmp ??= document.createElement('canvas')); if (t.width !== w || t.height !== h) { t.width = w; t.height = h; } const x = t.getContext('2d')!;
    const sum = (to: CanvasRenderingContext2D, from: HTMLCanvasElement, across: boolean) => {
      to.globalCompositeOperation = 'source-over'; to.globalAlpha = 1; to.clearRect(0, 0, w, h); to.globalCompositeOperation = 'lighter';
      BELL.forEach((a, i) => { to.globalAlpha = a; to.drawImage(from, across ? i - 4 : 0, across ? 0 : i - 4); });
    };
    sum(x, cc, true); sum(g, t, false);
    const own = MASKS.get(this.shownMask);
    if (this.veilMask?.of !== own) {
      const c = document.createElement('canvas'); c.width = w; c.height = h; const m = c.getContext('2d')!, l = m.createLinearGradient(0, 0, 0, h); l.addColorStop(0.48, '#000'); l.addColorStop(0.8, 'transparent');
      m.fillStyle = l; m.beginPath(); m.moveTo(0, 0); m.lineTo(w, 0); m.lineTo(0.16 * W * S, h); m.lineTo(0, h); m.fill();
      if (own) { m.globalCompositeOperation = 'destination-out'; m.drawImage(own, 0, 0, own.width * CUR_W / W, own.height, 0, 0, w, h); }
      this.veilMask = { of: own, c };
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; g.drawImage(this.veilMask!.c, 0, 0); g.globalCompositeOperation = 'source-over';
  }

  private start(): void {
    if (this.halt || !this.ready() || document.hidden) return;
    // (and NOT while it cannot be seen: in a storm or fog it was drawn, blurred and all, behind them. Robb's iPad grew hot)
    const rests = deskRests(this.hostEl.nativeElement);
    this.halt = onTick(() => this.draw(), steady(15), () => rests() || this.unseen);
  }
  private stop(): void { this.halt?.(); this.halt = undefined; }
}
/** Dev only: `?clouds=<px>` starts every deck that far along. */
export function devDrift(time: string, px: number): void { const s = SKIES[time]; if (s) drift[time] = s.decks.map(k => (k.start ?? 0) + px * (k.abs ?? k.speed)); }
