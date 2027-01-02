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
/** The shapes a cloud can take, [w, h] scene px (artifacts/make-morning-clouds.py): 0-7 long wisps, 8-10 small defined puffs, 11 (not used),
 *  12-15 feathery tufts. The wisps and tufts are made live by the shader, only their measure is used; the puffs are pictures
 *  (public/sky/cloud-<set>-<n>.png: w morning, we evening, wy the evening's yellower copy). */
const SHAPES: [number, number][] = [[190, 85], [210, 95], [240, 105], [270, 115], [300, 120], [340, 130], [370, 125], [410, 150], [140, 40], [86, 27], [148, 45], [194, 42], [100, 55], [125, 65], [150, 70], [175, 80]];
const PUFFS = [8, 9, 10];

/** One deck of clouds: `gap` px between clouds on average (sparse = large),
 *  the band of heights their TOPS may take, their size range, how solid
 *  they are, and how fast the deck goes relative to the weather's speed
 *  (high, near clouds pass quicker than the far ones low over the hills). */
interface Deck { gap: number; y: [number, number]; scale: [number, number]; alpha: [number, number]; speed: number; seed: number;
  /** Which SHAPES this deck uses. */
  ids: number[];
  /** Its clouds fade out between these two x (their centre; scene px). */
  fade: [number, number];
  /** Each cloud's own speed: the deck's, give or take this fraction. */
  vary: number;
  /** How far a cloud may sit from its even place in the row, as a fraction of `gap` (smaller = more evenly spread). */
  jit: number;
  /** Over its crossing the cloud's size and proportions change by up to this fraction (each cloud its own way). */
  reshape: number;
  /** Drawn LIVE by the wisp shader (see WISP_FRAG): the cloud is generated every frame and really changes shape. */
  live?: boolean;
  /** A wisp is drawn out as it crosses: up to this many times longer, and correspondingly thinner. */
  thin?: number;
  /** Each cloud's own length and thickness: [min, max] multipliers on its width and on its height (drawn separately). */
  len?: [number, number];
  tall?: [number, number]; }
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
      { gap: 380, y: [112, 140], scale: [0.85, 1.05], alpha: [1, 1], speed: 0.5, seed: 11, ids: [8, 9, 10], fade: [860, 1230], jit: 0.4, vary: 0.2, reshape: 0.3 },   // (at their own size: enlarged, they went soft; a gentler re-shaping keeps their edges)   // (tops at y 112-138: any lower and the hills and the monitor hide them)
];

/** Per time of day: what moves in it. (The versions that were tried and turned down are in artifacts/retired/sky-sprites/.) */
interface Sky { decks: Deck[];
  /** The puffs' pictures, and their second colouring (see `toward`). */
  puffs?: string; lit?: string;
  /** From this x to that (scene px) a cloud turns to its second, yellow colouring. */
  toward?: [number, number];
  /** The live wisps' colours: [top, underside] on the left, [top, underside] past `toward`. */
  tint?: [number[], number[], number[], number[]];
  /** The mid-day cloud bank rolls down the mountain (BANK). */
  bank?: boolean;
  /** Night: the moon (x, y) and how many stars. */
  moon?: [number, number]; stars?: number;
  /** The sky mask, where it is not the time's own. */
  mask?: string; }
const SKIES: Record<string, Sky> = {
  // MORNING (Robb's brief, Dec 21): HIGH, from the top of the monitor up, thin WISPS at 2 px/s that slowly fade away as they
  // cross; LOW, over the horizon, small soft PUFFS at 0.5 px/s. Faster in wind (the `speed` input). `speed` on a deck is px/s.
  morning: { puffs: 'cloud-w', decks: WISP_DECKS },
  // MID-DAY: the cloud bank on the mountain, and nothing else. (The mask is carried down to the skyline, artifacts/make-low-sky-mask.py.)
  afternoon: { mask: 'afternoon-low', bank: true, decks: [] },
  // EVENING: the morning's shapes in sunset colours.
  // (ALL THE WAY ACROSS, Robb: from behind the curtain to the right edge of the scene. No fade-out part-way as in the
  //  morning, whose right-hand sky is white haze; they leave past the edge, and take the whole width to change shape.)
  evening: { puffs: 'cloud-we', lit: 'cloud-wy', toward: [1380, 1520],
    tint: [[112, 72, 74], [244, 138, 58], [238, 186, 104], [255, 222, 128]],   // (the right-hand pair is a soft yellow all through: no dark top there)
    // (MORE of them than in the morning, Robb: about twice as many and a little bigger.)
    decks: WISP_DECKS.map(dk => ({ ...dk, gap: dk.gap * 0.5, scale: [dk.scale[0] * 1.15, dk.scale[1] * 1.3] as [number, number], fade: [1720, 1900] as [number, number] })) },
  // NIGHT HAS NO CLOUDS (Robb, Dec 21: final): only the stars and the moon. Do not turn clouds on for night.
  night: { moon: [1574.5, 126], mask: 'evening', stars: 900, decks: [] },
};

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
uniform vec4 bk[96]; uniform int bcount; uniform float bstr, bt, bdrift, bopen; uniform vec2 over;      // the evening: from tow.x to tow.y (scene px) a cloud turns to its second, yellow colouring
varying vec2 uv;
float hash(vec3 p) { p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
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
// THE BANK: the cloud as a SURFACE, not a flat shape. Its height above the sky at a point: a dome, a few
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
    float f2 = bankF(l, R, k, z) - gone * 0.35;
    // THE EDGE VARIES (Robb: no variation in the top edge line): how soft it is wanders along the cloud and over
    // time, firm and clear on one head, melting away into the sky on the next. A SOFT edge: a crisp one read as a drawn line.
    float sw = mix(0.06, 0.5, smoothstep(0.25, 0.75, n3(vec3(px / 34.0, bt * 3.0 + 5.0))));
    float al = smoothstep(0.0, sw, f2) * mix(0.4, 1.0, smoothstep(0.0, sw + 0.2, f2));
    // THE FOOT OF THE CLOUD, the band between it and the mountain (Robb's red outline): solid and SOFT, no billows,
    // no sky showing through. Under each cloud a plain smooth skirt goes down to the ridge; the definition stays on
    // the top, the inside and the front.
    float ry = ridgeY(px.x);
    float foot = smoothstep(ry - 40.0, ry - 14.0, px.y) * smoothstep(-1.0, -0.7, p.y);
    float skirt = foot * smoothstep(0.0, 0.45, 1.0 - abs(p.x) * 0.8);
    // (not quite solid, Robb: the sky far off is faintly seen through this low band, like haze over the hills)
    al = max(al, skirt * (1.0 - smoothstep(0.0, 0.5, gone))) * (1.0 - 0.85 * gone) * (1.0 - smoothstep(0.75, 1.0, gone));
    if (al <= 0.0) continue;
    // LESS DEFINITION THE LOWER YOU GO (Robb): the lumps are modelled from about the middle of the bank up to its
    // top; toward the bottom they smooth away into plain soft white. How far down they reach is itself uneven:
    // it wanders from place to place and over time.
    float up = (ry - px.y) / max(ry - topLine(px.x), 46.0);
    float defn = smoothstep(0.12, 0.62, up + 0.34 * (n3(vec3(px / 60.0, bt * 0.5 + 7.0)) - 0.5));
    // REAL LIGHT on the surface (Robb's cumulus photo: about half of it is shade, and the shade is the definition):
    // which way the surface faces here, lit from the upper left and a little from the front. A face toward the
    // light is warm white, a face turned away is soft grey with a little blue, a crease is darkest.
    float e = max(1.0, R * 0.035), z0 = bankZ(f2);
    vec3 nrm = normalize(vec3(-(bankZ(bankF(l + vec2(e, 0.0), R, k, z)) - z0), -(bankZ(bankF(l + vec2(0.0, e), R, k, z)) - z0), e / (R * 0.85)));
    float d = clamp(dot(nrm, normalize(vec3(-0.56, -0.62, 0.5))), 0.0, 1.0);
    // (no shaded rim at the edge, Robb: the surface turns away there, so it took the shade colour and drew a thin blue
    //  line round the cloud; toward the edge it now goes to plain soft white.)
    d = mix(0.92, d, smoothstep(0.02, 0.4, f2));
    d = mix(0.8, d, 0.375 * (0.25 + 0.75 * defn));
    // (the shade is a BLUISH grey, Robb's swatch: the scene's own soft sky blue, deepest (166,201,232), half (214,226,238))
    vec3 c = mix(vec3(0.65, 0.79, 0.91), mix(vec3(0.84, 0.89, 0.935), vec3(1.0, 0.998, 0.99), smoothstep(0.5, 0.9, d)), smoothstep(0.1, 0.55, d));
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
    float gf = smoothstep(ry - 46.0, ry - 2.0, px.y + 12.0 * (n3(vec3(px / 42.0, bt * 0.7)) - 0.5) + 5.0 * (n3(vec3(px / 14.0, bt)) - 0.5));
    gf = gf * gf;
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

@Component({
  selector: 'app-sky-sprites',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #cv class="sky" aria-hidden="true"></canvas><canvas #wg class="sky wg" width="1670" height="200" aria-hidden="true"></canvas><canvas #was class="was" aria-hidden="true"></canvas><canvas #cur class="cur" aria-hidden="true"></canvas>`,
  host: { '[class.on]': 'ready() && !hidden()', '[class.free]': "view() !== 'desk'", '[style.width.cqw]': 'vw() / 16.7', '[style.height.cqw]': 'high() / 16.7', '[style.--m]': 'maskUrl()' },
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
  /** The bank is in the picture this frame (the curtain's copy of it is drawn from it). */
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
    for (const n of ['res', 't', 'count', 'cl', 'cm', 'top1', 'low1', 'top2', 'low2', 'tow', 'bk', 'bcount', 'bstr', 'bt', 'bdrift', 'bopen']) this.glU[n] = gl.getUniformLocation(prog, n);
    gl.uniform2f(this.glU['res'], this.vw(), this.high()); gl.uniform2f(gl.getUniformLocation(prog, 'over'), this.off0, this.up); gl.viewport(0, 0, this.vw() * big, this.high() * big);
    if (big > 1) { gl.enable(gl.SCISSOR_TEST); gl.scissor(220 * big, 0, 470 * big, H * big); }      // (only what that window shows)
    gl.uniform1f(this.glU['bstr'], BANK.alpha);
    gl.uniform1f(this.glU['bopen'], this.view() === 'desk' ? 0 : 1);   // (1: the scraps that come out from behind the monitor are not drawn: no monitor)
    this.gl = gl;
  }
  private drawWisps(sky: Sky, ts: number): void {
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
    if (sky.bank && !this.overcast()) {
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
  private loadedFor = '';
  private tmp: HTMLCanvasElement | null = null;
  private cover = 0;
  maskUrl(): string { return `url(/sky/cut-${SKIES[this.time()]?.mask ?? this.time()}.png)`; }
  private halt?: () => void;
  private load = 0;
  private unseen = false;
  private turnOf = 0;
  private begun = false;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const vis = () => (document.hidden ? this.stop() : this.start());
      document.addEventListener('visibilitychange', vis);
      destroyRef.onDestroy(() => { document.removeEventListener('visibilitychange', vis); this.stop(); if (this.view() === 'desk') unmountLayer('sky'); this.gl?.getExtension('WEBGL_lose_context')?.loseContext(); this.gl = null; });
      if (this.view() === 'desk') mountLayer('sky');
      this.initWisps();
      this.begun = true; this.fetch(this.time());
    });
    effect(() => { const t = this.time(); if (this.begun) this.fetch(t); });
    effect(() => { const t = this.next(); if (t && this.begun) this.prepare(t); });
    effect(stop => {
      if (!this.hidden()) { this.unseen = false; wakeLayers(); return; }
      const t = setTimeout(() => { this.unseen = true; }, 1300); stop(() => clearTimeout(t));      // (it fades out first)
    });
  }

  private told(time: string): void { if (this.view() === 'desk') layerReady('sky', time); }
  /** The pictures of a time of day's sky, loaded and decoded. */
  private loadSky(time: string): Promise<HTMLImageElement[]> {
    const img = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => { (i.decode ? i.decode() : Promise.resolve()).then(() => ok(i), () => ok(i)); }; i.onerror = no; i.src = src; });
    const sk = SKIES[time], puffs = (set?: string) => (set ? PUFFS.map(n => img(`/sky/${set}-${n}.png`)) : []);
    return Promise.all([img(`/sky/cut-${maskName(time)}.png`).then(m => { maskCanvas(maskName(time), m); }, () => undefined).then(() => img(this.up ? `/sky/high-${time}.webp` : this.view() === 'wide' ? `/sky/open-${time}.webp` : `/sky/base-${time}.png`)), ...puffs(sk.puffs), ...puffs(sk.lit)]);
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
    if (this.loadedFor && this.loadedFor !== time) this.dissolve(700, 'var(--ease-soft)', true);
    this.base = b; this.sprites = s.slice(0, PUFFS.length); this.lit = s.slice(PUFFS.length);
    // (a change of time of day: the old time's clouds go with the old sky, quickly, over the scene's 700 ms; the NEW
    //  time's clouds are not there yet. They grow in afterwards, from 0.5 s on, over 1.3 s: see `pres` in draw.)
    if (this.loadedFor && this.loadedFor !== time) this.arrivedAt = performance.now();
    this.loadedFor = time; this.shownMask = maskName(time);
    this.draw(); this.ready.set(true); this.start();
  }

  private draw(): void {
    const sky = SKIES[this.time()], c = this.cv().nativeElement, base = this.base;
    if (!sky || !base) return;
    // (only with THIS time's pictures in hand. Between a change of time and their arrival the old time's were drawn
    //  with the new time's layout: a missing picture threw half-way through a clipped layer, the clip was never
    //  undone, and from then on only the left 545 px of the sky were ever redrawn: the night sky and its moon stayed
    //  in the middle and right windows after switching to day. Found Dec 21.)
    if (this.loadedFor !== this.time()) return;
    const vw = this.vw(), south = this.view() === 'south', ox = this.off0, beyond = this.view() === 'beyond' || ox > 0 || south, k = Math.min(devicePixelRatio || 1, 2) * (south ? SOUTH_K : 1) * sizeOf(c).w / vw;
    const w = Math.max(1, Math.round(vw * k)), up = this.up, h = Math.max(1, Math.round((H + up) * k));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const g = c.getContext('2d')!;
    (g as CanvasRenderingContext2D & { reset?: () => void }).reset?.();   // (and no state can leak from one frame to the next)
    const now = performance.now(), sec = driftAt ? Math.min(2, (now - driftAt) / 1000) : 0, dt = sec * this.speed();
    driftAt = now;
    // (a moving sky starts somewhere different on every visit: each deck a random way along its endless row. Robb)
    const own = (drift[this.time()] ??= sky.decks.map(() => Math.random() * 60000));
    const d = south ? own.map((v, i) => v + UPWIND * sky.decks[i].speed) : own;
    const ts = now / 1000;
    g.setTransform(k, 0, 0, k, ox * k, up * k);
    g.globalAlpha = 1; g.imageSmoothingQuality = 'high';
    const oc = this.overcast();
    // (rain's sky comes and goes over the weather's 1.2 s. The snapshot is taken HERE, before anything is drawn: the
    //  canvas still holds the last finished frame, stars and all. Taken after the base was laid, as it used to be, it
    //  caught a bare, uncut sky: a dark slab across the curtain, the frames and the monitor at every change to or from rain.)
    if (oc !== this.wasOvercast) { this.wasOvercast = oc; if (this.loadedFor) this.dissolve(1200, 'ease'); }
    if (!beyond) g.drawImage(base, 0, -up, W, H + up); else g.clearRect(-ox, -up, vw, H + up);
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
    let cover = 0;
    this.wisps.length = 0;
    { const u = this.arrivedAt ? Math.max(0, Math.min(1, (now - this.arrivedAt - 500) / 1300)) : 1; this.pres = u * u * (3 - 2 * u); }
    if (!oc) this.clouds(g, sky, own, d, dt, ts, k, vw);
    else if (sky.moon && !beyond) {
      // Rain at night (Robb): the moon is BEHIND a thick layer of cloud. Its
      // disc is painted out with the sky's own dark, and what is left is a
      // dim, wide, shapeless glow in the cloud (wider than tall, off-centre,
      // breathing very slowly as the cloud passes); its path on the water
      // all but goes (--moon-cover).
      const [mx, my] = sky.moon;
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
    // the bank once more, for the view through the curtain (.cur): every fourth time, it goes a pixel a second
    if (this.view() !== 'desk') return;
    if (this.turnOf++ % 4 === 0) this.veil();
    if (sky.moon && Math.abs(cover - this.cover) > 0.02) {
      // told to the scene: the moon's path on the water dims with it (night-sky.ts .moon-shade)
      this.cover = cover;
      (c.closest('.scene') as HTMLElement | null)?.style.setProperty('--moon-cover', cover.toFixed(2));
    }
    // the sky's mask, drawn in (see the note on .wg in the styles); during a change of scene the old sky's too
    const mk = MASKS.get(maskName(this.time()));
    if (mk) {
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in';
      g.drawImage(mk, 0, 0, c.width, c.height);
      const m2 = this.swapMask ? MASKS.get(this.swapMask) : null;
      if (m2 && m2 !== mk) g.drawImage(m2, 0, 0, c.width, c.height);
      g.globalCompositeOperation = 'source-over';
    }
  }

  /** The morning's and the evening's clouds: the wisps are handed to the shader, the puffs are drawn here. Far decks first, so the nearer
   *  clouds pass in front of them. `d`: how far each deck has come (`own`, moved on here, as this window sees it). */
  private clouds(g: CanvasRenderingContext2D, sky: Sky, own: number[], d: number[], dt: number, ts: number, k: number, vw: number): void {
    for (const { deck, i } of sky.decks.map((deck, i) => ({ deck, i })).sort((a, b) => a.deck.speed - b.deck.speed)) {
      own[i] += dt * deck.speed;
      const span = 1500, vy = deck.vary;                           // widest a cloud can be drawn; every cloud has its own speed, so the range that can be in view is a little wider
      for (let n = Math.floor((d[i] - (vw + span) / (1 - vy)) / deck.gap); n <= Math.floor((d[i] + span / (1 - vy)) / deck.gap); n++) {
        const r = (j: number) => rnd(n, deck.seed + VISIT + j);
        if (r(7) < 0.18) continue;                                 // now and then no cloud at all: a longer clear stretch
        const id = deck.ids[Math.floor(r(1) * deck.ids.length)], sc = deck.scale[0] + r(2) * (deck.scale[1] - deck.scale[0]);
        // each one swells and flattens, thins and thickens a little on its own clock, slowly and smoothly
        const ph = r(9) * 6.283, w2 = 6.283 / (45 + r(10) * 60);
        const lenK = deck.len ? deck.len[0] + r(18) * (deck.len[1] - deck.len[0]) : 1, tallK = deck.tall ? deck.tall[0] + r(19) * (deck.tall[1] - deck.tall[0]) : 1;
        let sw = SHAPES[id][0] * sc * lenK * (0.9 + r(5) * 0.3) * (1 + 0.13 * Math.sin(ts * w2 / 1.3 + ph * 2));
        let sh = SHAPES[id][1] * sc * tallK * (0.85 + r(6) * 0.3) * (1 + 0.16 * Math.sin(ts * w2 / 0.9 + ph * 3));
        // EACH CLOUD ON ITS OWN (Robb): its own speed, the deck's give or take `vary` (2 px/s +-0.2 for the wisps), so
        // clouds at any height drift apart and catch one another up instead of travelling as a fixed row
        // (measured from where the cloud COMES IN: its own speed then moves it at most a tenth of the way it has
        //  travelled from its even place in the row. Applied to the whole drift since the page opened, the row's
        //  spacing was lost after a while and the wisps bunched together: Robb's picture of three in a clump.)
        let x = (d[i] - (n * deck.gap + r(0) * deck.gap * deck.jit)) * (1 + vy * (2 * r(15) - 1)) - sw / 2, y = deck.y[0] + r(3) * (deck.y[1] - deck.y[0]) + 3 * Math.sin(ts * w2 / 1.7 + ph);
        // A REAL CHANGE OF SHAPE over the crossing (Robb: start and finish must differ; a small wobble is not morphing).
        // `turn`: how far along its way the cloud is, 0 where it comes out from behind the curtain .. 1 where it fades.
        const u0 = Math.max(0, Math.min(1, (x + sw / 2 - 280) / (deck.fade[1] - 280 - 90))), turn = u0 * u0 * (3 - 2 * u0);
        const cx = x + sw / 2, cy = y + sh / 2;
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
        x = cx - sw / 2; y = cy - sh / 2;
        if (x > vw + 10 || x + sw < -10) continue;
        const gone = Math.max(0, Math.min(1, (x + sw / 2 - deck.fade[0]) / (deck.fade[1] - deck.fade[0])));
        const a = (1 - gone * gone * (3 - 2 * gone)) * (deck.alpha[0] + r(4) * (deck.alpha[1] - deck.alpha[0])) * (0.84 + 0.16 * (0.5 + 0.5 * Math.sin(ts * w2 / 2.3 + ph * 5)));   // (gently: thinned further, the signed-off morning clouds went faint)
        // The evening's clouds are orange and dusky on the left and turn yellower the nearer they get to the sun on the right (Robb).
        const tq = sky.toward ? Math.max(0, Math.min(1, (x + sw / 2 - sky.toward[0]) / (sky.toward[1] - sky.toward[0]))) : 0, yellow = tq * tq * (3 - 2 * tq);
        if (deck.live) {
          // a LIVE wisp: handed to the shader with its boundary (as it has been drawn out by now), its strength, its own place
          // in the pattern, how far it has dissolved, and how yellow the evening has made it
          this.wisps.push([x + sw / 2, y + sh / 2, sw / 2, Math.max(9, sh * 0.36), (a > 0.02 ? Math.min(1, a / Math.max(0.3, 1 - gone)) : 0) * Math.min(1, this.pres * 1.6), r(20) * 97, 0.4 + 0.5 * Math.max(gone, 1 - this.pres), yellow]);
          continue;
        }
        this.puff(g, this.sprites[PUFFS.indexOf(id)], a * (1 - 0.55 * yellow) * this.pres, r(8) < 0.5, [x, y, sw, sh], k, ts, n, deck.seed);
        if (sky.lit) this.puff(g, this.lit[PUFFS.indexOf(id)], a * 0.55 * yellow * this.pres, r(8) < 0.5, [x, y, sw, sh], k, ts, n, deck.seed);
      }
    }
  }
  /** One puff: its picture with soft bites out of its edge that swell and shrink, each on its own clock. The picture is never bent or slid. */
  private puff(g: CanvasRenderingContext2D, im: HTMLImageElement | undefined, al: number, flip: boolean, [x, y, w, h]: number[], k: number, ts: number, n: number, seed: number): void {
    if (!im || al < 0.02) return;
    const tc = (this.tmp ??= document.createElement('canvas')), W2 = Math.ceil(w * k) + 2, H2 = Math.ceil(h * k) + 2;
    if (tc.width < W2 || tc.height < H2) { tc.width = Math.max(tc.width, W2); tc.height = Math.max(tc.height, H2); }
    const tx = tc.getContext('2d')!;
    tx.setTransform(1, 0, 0, 1, 0, 0); tx.globalCompositeOperation = 'source-over'; tx.globalAlpha = 1; tx.clearRect(0, 0, tc.width, tc.height);
    if (flip) { tx.translate(W2, 0); tx.scale(-1, 1); }
    tx.drawImage(im, 0, 0, W2, H2);
    tx.setTransform(1, 0, 0, 1, 0, 0); tx.globalCompositeOperation = 'destination-out';
    for (let q = 0; q < 7; q++) {
      const rq = (j: number) => rnd(n * 31 + q, seed + 700 + j), th = q / 7 * 6.283 + rq(0) * 0.9;
      const bx = (0.5 + 0.5 * Math.cos(th)) * W2, by = (0.5 + 0.46 * Math.sin(th)) * H2;
      const br = Math.min(W2, H2) * (0.16 + 0.34 * (0.5 + 0.5 * Math.sin(ts * 6.283 / (38 + 50 * rq(1)) + rq(2) * 6.283)));
      const bg = tx.createRadialGradient(bx, by, br * 0.25, bx, by, br);
      bg.addColorStop(0, 'rgba(0,0,0,0.95)'); bg.addColorStop(1, 'rgba(0,0,0,0)');
      tx.fillStyle = bg; tx.fillRect(bx - br, by - br, 2 * br, 2 * br);
    }
    g.globalAlpha = Math.min(1, al);
    g.drawImage(tc, 0, 0, W2, H2, x, y, w, h);
  }

  private veilMask?: { of: HTMLCanvasElement | undefined; c: HTMLCanvasElement };
  private veilTmp?: HTMLCanvasElement;
  /** The clouds behind the curtain, a third of the scene's size: laid down softened (a bell curve of 5 scene px, across and then down, as sums of shifted copies), then
   *  cut to the fabric (left of its leaning edge, not the open sky, not below the ridge). */
  private veil(): void {
    const cc = this.cur().nativeElement, S = 1 / 3, w = Math.round(CUR_W * S), h = Math.round(H * S); if (cc.width !== w || cc.height !== h) { cc.width = w; cc.height = h; }
    const g = cc.getContext('2d')!; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h);
    if (!this.bankOn) return;
    g.drawImage(this.wg().nativeElement, 0, 0, CUR_W * this.wg().nativeElement.width / this.vw(), this.wg().nativeElement.height, 0, 0, w, h);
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
export function devDrift(time: string, px: number): void { const s = SKIES[time]; if (s) drift[time] = s.decks.map(k => px * k.speed); }
