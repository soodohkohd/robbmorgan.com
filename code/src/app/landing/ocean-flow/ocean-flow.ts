import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { followScene, layerReady, mountLayer, onSceneMix, sceneShare, unmountLayer } from '../scene-fade';
import { SEA_T0, SWELL_S } from '../open-air';
import { deskRests, easeStep, onTick, steady } from '../scene-clock';
import { sizeOf } from '../view-size';

/** The layer's box in scene px (x0, y0, x1, y1) and the horizon row: must
 *  match BOX / HORIZON in artifacts/make-ocean-flow.py. */
const BOX = [1076, 244, 1670, 476] as const;
const HORIZON = 256;
const W = BOX[2] - BOX[0], H = BOX[3] - BOX[1];
const CQW = 100 / 1670;
/** The same sea in other windows (landing/rooms/outside.ts; textures from artifacts/apartment/make-outside.py): `wide`, the
 *  balcony's view, in desk-scene px; `pane`, the window beside the desk, in that view's own px. Box, and the row the
 *   moving water begins. One clock (T0) and one storm for all of them. `cove`: the DESK'S LEFT WINDOW, a piece of the wide sea's plane (`of`): the
 *  same fronts at the same moment as from the balcony, on the desk picture's own calm water. */
export type SeaView = 'desk' | 'wide' | 'pane' | 'cove' | 'rail' | 'railn';
const SEAS: Record<SeaView, { box: readonly [number, number, number, number]; horizon: number; files: string; water?: readonly [number, number, number, number]; of?: readonly [number, number, number, number]; from?: number }> = {
  desk: { box: BOX, horizon: HORIZON, files: '' },
  wide: { box: [290, 212, 1510, 476], horizon: 256, files: 'wide-' },
  pane: { box: [-3, 381, 272, 562], horizon: 393, files: 'pane-', water: [1640, 244, 444, 310] },
  // from the balcony's rail (apartment/coast/build.py): the wide sea carried on to the view's right edge, and round the corner to the north, in that view's
  // own px, where the wide sea's plane runs on past that edge (`from`): the fronts and their clock go on across the corner
  rail: { box: [290, 212, 1690, 476], horizon: 256, files: 'rail-' },
  railn: { box: [0, 212, 660, 476], horizon: 256, files: 'railn-', from: 1380 },
  cove: { box: [378, 206, 530, 346], horizon: 256, files: 'cove-', of: [290, 212, 1510, 476] },
};

/** Wall-clock origin of the flow, module scope: leaving the desk and coming
 *  back does not restart the water. */
const T0 = SEA_T0;

const VERT = `
attribute vec2 p;
varying vec2 uv;
void main() { uv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5); gl_Position = vec4(p, 0.0, 1.0); }`;

/* The water DRIFTS: every pixel shows the photo's own water from a little
   upstream, and "upstream" slides steadily, so the real swells, ripples and
   glints travel right -> left toward the shore. A drift cannot go on forever
   (it would run out of picture), so two copies run half a cycle apart and
   cross-fade: each fades in at its upstream end, crosses the pixel, fades
   out downstream, while the other takes over (the looping technique photo
   cinemagraphs use for water). Three things keep it from reading as an
   effect:
   - PERSPECTIVE: the far water barely moves, the near water moves most
     (speed grows with distance below the horizon);
   - the drift runs the way waves really travel, ACROSS their crests
     toward the shore (down and to the left), and each copy only travels a
     fraction of the distance between two crests before it hands over
     (mostly LEFTWARD: Robb's rule is right to left, toward the shore)
     (short cycle): the two copies are never far enough apart to show as a
     double image. (Drifting ALONG the level swell lines was tried first:
     nothing doubled, but nothing visibly moved either.)
   - the cycle's phase varies smoothly from place to place (soft noise), so
     the hand-over never happens everywhere at once: no pulse. */
const FRAG = `
precision highp float;
uniform sampler2D tex, mask, calm;
uniform float t;
uniform vec2 size;
uniform vec2 orig;       // where this window's corner lies on its sea's plane, and how tall that plane is
uniform float tall;
uniform float horizon;
uniform float bay;       // 1: the wide sea, whose mask says in blue where fronts cast no shade (the far end of the bay: a dark band ran before each wave. Robb)
uniform vec3 foamColor;
uniform float foamTint;
uniform float warm;
uniform float storm;   // 0 calm .. 1 storm: bigger swells, more white water (Robb, Dec 21)
uniform vec4 pane;       // the window beside the desk: its box (that view's px); 0 = not that window
uniform vec4 tbox;       // where the water's picture lies, layer px: x, y, w, h
uniform vec4 spr[3];   // storm sprays: x, y (layer px), age 0..1 (0 = none), seed
varying vec2 uv;
float hash(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 q) {
  vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  vec2 px = uv * size + orig;
  // ROUND THE CORNER (Robb: "the waves do NOT line up"): the window beside the desk shows the desk's OWN sea past its right
  // edge. Each point of that window is looked up on the desk's plane carried on (desk px; the eye at 835, 193, both planes
  // 835 away), and from there on everything is the desk's: every front, its foam and its clock run on across the corner.
  if (pane.z > 0.0) {
    vec2 v = pane.xy + uv * pane.zw; float k = 835.0 / (835.0 - v.x);
    px = vec2(835.0 + 835.0 * k, 193.0 + (v.y - 330.0) * k) - vec2(1076.0, 244.0);
  }
  vec4 m = texture2D(mask, uv);
  float d = clamp((px.y - horizon) / (tall - horizon - 46.0), 0.0, 1.0);
  float speed = mix(SPEED_FAR, SPEED_NEAR, pow(d, 1.3));        // scene px / s
  vec2 dir = vec2(DIR_X, DIR_Y);
  float n = noise(px * vec2(0.010, 0.026)) + 0.5 * noise(px * vec2(0.023, 0.06) + 7.3);
  float p1 = fract(t / CYCLE + n), p2 = fract(p1 + 0.5);
  vec2 reach = dir * speed * CYCLE;
  vec3 c1 = texture2D(tex, (px - reach * (p1 - 0.5) - tbox.xy) / tbox.zw).rgb;
  vec3 c2 = texture2D(tex, (px - reach * (p2 - 0.5) - tbox.xy) / tbox.zw).rgb;
  vec3 c = mix(c1, c2, abs(2.0 * p1 - 1.0));
  // the same water with the photo's painted foam taken out (see below)
  vec3 q = mix(texture2D(calm, (px - reach * (p1 - 0.5) - tbox.xy) / tbox.zw).rgb, texture2D(calm, (px - reach * (p2 - 0.5) - tbox.xy) / tbox.zw).rgb, abs(2.0 * p1 - 1.0));

  // ---- swells running in to the shore ----
  // s: px from the water's edge. u stretches it so the far swells sit
  // closer together and travel slower (perspective). The fronts are bent
  // and broken along the shore by slow noise: never ruled lines.
  // (stored in 255 steps, ~0.7 px each: read at one point, the fronts had little stairs in them. The mean of a few points round it is smooth)
  vec2 e = 1.0 / size; float far = m.g;
  if (pane.z <= 0.0) far = (m.g + texture2D(mask, uv + e * vec2(5.0, 0.4)).g + texture2D(mask, uv - e * vec2(5.0, 0.4)).g + texture2D(mask, uv + e * vec2(9.0, -1.3)).g + texture2D(mask, uv - e * vec2(9.0, -1.3)).g + texture2D(mask, uv + e * vec2(2.0, 1.7)).g + texture2D(mask, uv - e * vec2(2.0, 1.7)).g) / 7.0;
  float s = far * SHORE_RANGE;
  float u = s + s * s / 260.0;
  float bend = 0.08 * noise(vec2(px.x * 0.006 + t * 0.01, 3.1)) + 0.03 * noise(vec2(px.x * 0.02, t * 0.03));   // (small: a bigger bend tilted stretches of a front against the photo's crests)
  // (a rough sea is NOT evenly spaced, straight fronts, Robb: in wind and storm the fronts wander, by up to ~0.4 of a
  //  wave either way, slowly, differently along the shore and with distance out, so some come in close behind one
  //  another and some far apart, and none is a ruled line)
  float wander = storm * (0.55 * noise(vec2(px.x * 0.0045 - t * 0.02, s * 0.011 + 5.0)) + 0.3 * noise(vec2(px.x * 0.013 + 9.0, s * 0.03 - t * 0.05)) - 0.42);
  float away = bay * m.b, lit = 1.0 - away;       // away: 1 at the far end of the bay, 0 near by
  float rough = clamp(storm * 2.5, 0.0, 1.0);     // (the wide sea is given 0.4 in wind and storm: that is a full gale here)
  // (there a front wavers along its length, more in a rough sea: never a drawn curve)
  float waver = away * (0.2 + 0.16 * rough) * (noise(px * vec2(0.05, 0.09) + vec2(t * 0.03, 2.0)) + 0.5 * noise(px * vec2(0.13, 0.22) - vec2(t * 0.05, 7.0)) - 0.75);
  float w = u / SWELL_GAP + t / SWELL_PERIOD + bend + wander + waver;
  float k = floor(w), f = fract(w);                 // f = 0 at the front, growing seaward behind it
  // open water: each swell is a soft band of shade (its steep front) and
  // light (its back) sliding toward the beach
  float out_sea = smoothstep(26.0, 70.0, s) * smoothstep(0.0, 0.12, d);
  // (the shore distance stops counting at SHORE_RANGE: beyond it every pixel has the SAME wave phase, so a swell's
  //  light or a whitecap there came and went over a whole patch at once, a pale BOX far out by the horizon. Robb, Dec 22
  //  2026. Nothing wave-shaped is drawn where the distance has run out.)
  out_sea *= 1.0 - smoothstep(SHORE_RANGE * 0.84, SHORE_RANGE * 0.96, s);
  float swell = sin(6.2831853 * f);                 // zero where f wraps: the per-wave breakup below changes there
  // (broken up along their length: even bands across the whole bay read as stripes, worst on the bright morning water)
  // (in a rough sea the SHADED side of a swell is held back, most of all far out toward the horizon: on the pale storm
  //  water a long dark band came and went there. Robb's red circle. The lit side keeps its strength.)
  float shade = mix(1.0, mix(0.18, 0.5, smoothstep(0.1, 0.6, d)), storm);

  float sw2 = swell > 0.0 ? swell : swell * shade * lit;
  c *= 1.0 + SWELL_LIGHT * (1.0 + 0.5 * storm) * sw2 * out_sea * lit * smoothstep(0.2, 0.75, noise(vec2((px.x + t * PEEL) * 0.012 + k * 5.3, k * 2.1)) + 0.25);
  // the surf: nearing the beach the front steepens into a WHITE CREST that
  // breaks, leaving foam that spreads behind it and fades. Each wave has its
  // own strength and breaks in patches along its length.
  // (and no two waves alike: in a rough sea some are big and some hardly break at all)
  float strength = mix(0.55 + 0.45 * hash(vec2(k, 9.7)), 0.25 + 0.95 * hash(vec2(k, 9.7)), storm);
  // The photo's OWN foam lines are not frozen (Robb): each is at full
  // strength as a wave breaks over it, then dies away to blue water (the
  // foam-less copy), and builds again as the next wave comes in.
  float live = max(1.0 - smoothstep(0.06, 0.55, f), smoothstep(0.8, 1.0, f));
  live = mix(0.12, 1.0, live);                     // (no per-wave strength here: it changes where f wraps, and showed as a cut)
  // (at the far end of the bay the foam-less water is a darker blue than the shallows: it ran before each wave as a dark band. Robb)
  live = mix(live, 0.7 + 0.12 * live, away);
  c = mix(q, c, mix(1.0, live, smoothstep(FOAM_ZONE, FOAM_ZONE * 0.7, s)));
  float patchy = smoothstep(0.25, 0.7, noise(vec2((px.x + t * PEEL) * 0.022 + k * 13.1, k * 1.7)) + 0.35 * strength);
  // (near the beach in a rough sea the foam only THINS where it is patchy: gone altogether, the gap ran through the whole
  //  broad band of white and stood in it as a wedge. Robb's red circles)
  patchy = max(patchy, (0.62 + 0.3 * noise(vec2((px.x + t * PEEL) * 0.06 + k * 3.7, s * 0.12))) * storm * smoothstep(BREAK_AT * 1.9, BREAK_AT * 1.1, s));
  // (in a storm the waves break much further out, and never quite stop being broken: the swells read as larger)
  float brk = BREAK_AT * (1.0 + 1.0 * storm);
  // (out at sea only SCATTERED whitecaps, short stretches of some crests: white along every crest from edge to edge
  //  was a set of even stripes across the bay)
  float caps = smoothstep(0.62, 0.86, noise(vec2((px.x + t * PEEL) * 0.016 + k * 7.9, k * 3.3 + t * 0.03)));
  float rise = max(smoothstep(brk, brk * 0.4, s), 0.42 * storm * out_sea * caps) * smoothstep(0.0, 1.5, s);            // how broken the wave is by here
  // WHITE WATER, not a drawn line: a soft band a few px deep right behind
  // the front, thinning out seaward, EATEN INTO by fine drifting noise so
  // its edges are ragged and it breaks up as it dissolves (a clean crest
  // line of even width read as a pencil stroke: rejected by eye)
  float tex = 0.65 * noise(px * vec2(0.07, 0.3) + vec2(t * PEEL * 0.07, k * 3.0)) + 0.35 * noise(px * vec2(0.2, 0.55) + vec2(t * PEEL * 0.2, k));
  // (soft on both sides: the photo is soft-focus, and anything crisper than
  // its own foam lines stands out as an overlay)
  // (storm: a deeper band of white behind each front; forced to zero before f wraps, see the note on cuts below)
  float body = smoothstep(0.0, 0.13, f) * exp(-pow(f / ((0.2 + 0.14 * rise) * (1.0 + 0.7 * storm)), 1.5)) * (1.0 - smoothstep(0.78, 0.97, f));
  float foam = smoothstep(0.12, 0.95, body * rise * strength * patchy * (1.9 + 1.3 * storm) * (0.45 + 0.9 * tex));
  // THE FAR END OF THE BAY, some 600 m off: a wave is as large as the houses beside it say (Robb: neither a thick band nor a
  // thin line). A soft strip a few px deep that comes up as a whole, faint at first, uneven in depth and broken into stretches
  // along its length (which at the bend runs up the picture). Wind and storm: it breaks further out, deeper, whiter and more of
  // it, with torn white between the fronts, still in the houses' measure.
  if (away > 0.0) {
    float run = 0.62 * noise(px * vec2(0.045, 0.085) + vec2(k * 4.7, k * 2.9 - t * 0.02)) + 0.38 * noise(px * vec2(0.12, 0.2) + vec2(k * 9.1 + t * 0.03, k));
    float deep = (0.14 + 0.24 * run + 0.13 * rough) * mix(0.8, 1.15, hash(vec2(k, 4.1)));
    float strip = smoothstep(0.0, 0.2, f) * exp(-pow(f / deep, 1.7)) * (1.0 - smoothstep(0.78, 0.97, f)) * 2.1;
    float come = smoothstep(brk, brk * 0.35, s) * smoothstep(0.0, 1.5, s);
    float torn = rough * 0.34 * come * smoothstep(0.45, 0.8, tex + 0.25 * run) * smoothstep(0.0, 0.2, f) * (1.0 - smoothstep(0.6, 0.95, f));
    float there = strip * come * smoothstep(mix(0.3, 0.16, rough), mix(0.6, 0.44, rough), run) * (0.55 + 0.6 * tex) * mix(0.62 + 0.3 * strength, 0.95, rough);
    foam = mix(foam, clamp(max(there, torn), 0.0, 0.95), away);
  }
  // STORM SPRAYS (the sprays list below). Each starts on a whitecap and is the top of that wave torn off by the wind
  // and thrown TOWARD THE SHORE (right -> left, the way the waves run; Robb's own description): a veil standing on the
  // crest, HIGHEST AT ITS MIDDLE and lower toward both ends, its top carried over to the left as it rises, the whole
  // of it drifting left and thinning away. No hard shape anywhere: every edge is a soft fall-off, torn by noise.
  float spray = 0.0;
  for (int i = 0; i < 3; i++) {
    vec4 sp = spr[i];
    float age = sp.z;
    if (age <= 0.0 || age >= 1.0) continue;
    float sc = mix(0.62, 1.0, clamp((sp.y - horizon) / (tall - horizon - 46.0), 0.0, 1.0));
    vec2 dp = (px - sp.xy) / sc;
    float up = -dp.y;                                               // px above the crest
    // along the crest, measured from the plume's middle: the higher, the further it has been carried left
    float along = dp.x + 34.0 * age + max(up, 0.0) * (0.55 + 0.9 * age);
    float half_w = 20.0 + 16.0 * age;                               // half the veil's length along the crest
    float shape = exp(-along * along / (half_w * half_w));          // 1 at the middle, falling to both ends
    float tall = (5.0 + 24.0 * (1.0 - exp(-4.0 * age))) * (0.25 + 0.75 * shape);   // its height here: most at the middle
    float body2 = smoothstep(-3.0, 1.0, up) * exp(-max(up, 0.0) / tall) * shape;
    float torn = smoothstep(0.1, 0.75, noise(vec2(along * 0.09, up * 0.14) + vec2(sp.w * 31.0 + t * 0.5, sp.w * 17.0 + t * 0.3)) + 0.3 * body2 + 0.1);
    spray = max(spray, body2 * (0.5 + 0.5 * torn) * smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.4, 1.0, age)) * SPRAY);
  }
  // the wash: at the very edge the spent wave slides up, lingers and fades
  float wash = smoothstep(0.0, 1.5, s) * smoothstep(12.0, 2.0, s) * smoothstep(0.0, 0.1, f) * (1.0 - smoothstep(0.1, 0.85, f)) * strength * smoothstep(0.25, 0.7, tex + 0.25);
  // just ahead of a breaking crest the face is in shade
  // (a BUMP that is back to zero before f wraps: every term here must be
  // equal at f = 0 and f = 1, or the wrap shows as a hairline cut along
  // each wave front; this one and the wash both jumped)
  c *= 1.0 - 0.14 * lit * rise * strength * patchy * smoothstep(0.78, 0.9, f) * (1.0 - smoothstep(0.9, 1.0, f));
  // the white water takes a hint of the light it lies in (the water's own
  // colour, lifted): plain foam looked pasted on the sunset sea
  vec3 fcol = mix(foamColor, min(c * 1.9 + 0.12, vec3(1.0)), foamTint);
  c = mix(c, fcol, clamp(max(max(foam, 0.7 * wash), spray), 0.0, 1.0) * FOAM);
  // evening: the photo's own surf is nearly white too, in an orange world.
  // Whatever is pale and colourless near the shore is graded toward the
  // sunset (warm = 0 at the other times of day).
  float lo = min(c.r, min(c.g, c.b)), hi = max(c.r, max(c.g, c.b));
  // (all over the water, at 70% away from the shore: the pale lit sides of the swells and the far whitecaps read as
  //  lavender-white on the orange sea too, not only the surf. Robb, Dec 22: the waves must fit the evening's light.)
  float pale = smoothstep(0.5, 0.82, lo / max(hi, 0.001)) * smoothstep(0.3, 0.55, hi) * mix(0.7, 1.0, smoothstep(FOAM_ZONE + 30.0, FOAM_ZONE * 0.6, s));
  c = mix(c, c * vec3(1.0, 0.72, 0.44), pale * warm);
  float a = m.r;
  gl_FragColor = vec4(c * a, a);
}`;

/** Tunables (scene px, seconds). */
/* The crests in the picture are ~15-25 scene px apart along the drift, far
   and near alike (measured, make-ocean-flow.py's scenes), so the far water
   is not slowed all the way to nothing: SPEED x CYCLE (how far one copy
   travels) stays well under half a crest spacing everywhere. */
const FLOW = {
  SPEED_FAR: 1.5, SPEED_NEAR: 4.4, DIR_X: -0.94, DIR_Y: 0.34, CYCLE: 2.2,
  /* swells + surf (px along the shore distance, seconds) */
  SHORE_RANGE: 170, SWELL_GAP: 36, SWELL_PERIOD: SWELL_S, SWELL_LIGHT: 0.085, BREAK_AT: 52, FOAM: 0.9,
  /* Everything ALONG a wave travels RIGHT -> LEFT (px / s): where it is breaking, the ragged foam, the lit
     stretches of a swell. A straight front only shows its motion square to itself (here mostly toward the
     viewer), and with part of the foam texture sliding the other way the surf read as coming in left to
     right (Robb). The waves come in from the right and peel along the beach to the left. */
  PEEL: 14, FOAM_ZONE: 110,
  /* storm spray: its strength */
  SPRAY: 0.9,
};
/** White water, per time of day (the scene's own foam colour). */
/** How far the foam leans to the water's own colour, per time of day. */
const FOAM_TINT: Record<string, number> = { morning: 0.15, afternoon: 0.1, evening: 0.85, night: 0.3 };
/** Evening only: how far pale surf is graded toward the sunset. */
const WARM: Record<string, number> = { evening: 1 };
const FOAM_COLOR: Record<string, [number, number, number]> = {
  morning: [250, 247, 240], afternoon: [238, 242, 245], evening: [216, 146, 88], night: [58, 72, 100],
};
/** In a STORM the white water must be seen at every time of day (Robb, Dec 22 2026: the whitecaps and sprays showed
 *  at mid-day only): under the storm's dimmed, greyed view the sunset-orange and night-blue foam all but vanished.
 *  The evening's and night's foam goes paler and keeps less of the water's colour, by how stormy the sea is. */
const STORM_FOAM: Record<string, [number, number, number]> = { evening: [236, 214, 196], night: [150, 166, 196] };
const STORM_TINT: Record<string, number> = { evening: 0.35, night: 0.1 };

/* ---- storm sprays (Robb, Dec 22 2026) ----
   Now and then the wind takes the top off a wave: a whitecap shows on the crest passing a spot, and a soft pale puff
   lifts off it, swells, is carried downwind (left -> right, as the rain and the palms go) and thins away over a few
   seconds, like the steam over the coffee mug (which is what he first took for spray and liked). ONE TO THREE at
   any time, anywhere on the open water of the middle and right windows, never the same place twice running, all
   through a storm and at every time of day. Kept at module scope: they survive a trip to another page. */
interface Spray { x: number; y: number; born: number; life: number; seed: number; }
let sprays: Spray[] = [];
let nextSprayAt = 0;
/** Open water (the layer's mask, read once: the four times' masks are the same): where a spray may start. */
let sprayMask: { w: number; h: number; px: Uint8ClampedArray } | null = null;
/** Where a spray starts: ON A WHITECAP (Robb: "where there are white caps happening"). The layer's own picture, just
 *  drawn, is read back and searched for the whitest open water (white water is the only thing on the sea whose
 *  darkest colour channel is high); one of the best few spots is taken, away from the sprays already up. */
function spraySpot(gl: WebGLRenderingContext): [number, number] | null {
  const m = sprayMask;
  if (!m) return null;
  const cw = gl.drawingBufferWidth, ch = gl.drawingBufferHeight;
  const buf = new Uint8Array(cw * ch * 4);
  gl.readPixels(0, 0, cw, ch, gl.RGBA, gl.UNSIGNED_BYTE, buf);
  const top = HORIZON - BOX[1] + 40, found: [number, number, number][] = [];
  let best = 0;
  for (let y = top; y < H - 20; y += 5) {
    for (let x = 110; x < W - 60; x += 5) {
      const k = (Math.round(y / H * (m.h - 1)) * m.w + Math.round(x / W * (m.w - 1))) * 4;
      // (well out on the water: R = open water, G = how far from the water's edge)
      // (and beyond the broad surf by the beach: a spray over that white band is white on white, never seen)
      // (nor where the shore distance has run out, far out: no wave fronts there to stand on)
      if (m.px[k] < 236 || m.px[k + 1] < 84 || m.px[k + 1] > 205) continue;
      if (sprays.some(s => Math.abs(s.x - x) < 110 && Math.abs(s.y - y) < 40)) continue;
      const q = ((ch - 1 - Math.round(y / H * (ch - 1))) * cw + Math.round(x / W * (cw - 1))) * 4;   // (GL rows run bottom up)
      // (how much whiter than the water a little further out: a cap standing on dark water, not a pale stretch of sea)
      const q2 = Math.min(buf.length - 4, q + Math.round(9 / H * ch) * cw * 4);
      const white = Math.min(buf[q], buf[q + 1], buf[q + 2]) - 0.6 * Math.min(buf[q2], buf[q2 + 1], buf[q2 + 2]);
      found.push([x, y, white]);
      if (white > best) best = white;
    }
  }
  const good = found.filter(f => f[2] >= best * 0.8);
  if (!good.length) return null;
  const pick = good[Math.floor(Math.random() * good.length)];
  return [pick[0], pick[1]];
}

/** How stormy the sea is right now, 0..1 (module scope: it keeps its state across page trips). */
let stormNow = 0;

@Component({
  selector: 'app-ocean-flow',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #cv aria-hidden="true"></canvas><canvas #old class="old" aria-hidden="true"></canvas><canvas #gap class="old gap" aria-hidden="true"></canvas>`,
  host: { '[class.cove]': "view() === 'cove'", '[class.on]': 'ready() && !hidden() && !waiting()', '[style.left.cqw]': 'sea().box[0] * CQW', '[style.top.cqw]': 'sea().box[1] * CQW', '[style.width.cqw]': '(sea().box[2] - sea().box[0]) * CQW', '[style.height.cqw]': '(sea().box[3] - sea().box[1]) * CQW' },
  styles: `
    :host {
      position: absolute;
      left: ${BOX[0] * CQW}cqw;
      top: ${BOX[1] * CQW}cqw;
      width: ${W * CQW}cqw;
      height: ${H * CQW}cqw;
      pointer-events: none;
      opacity: 0;
      /* (fades OUT with the scene when the new time's water is not in hand: the old water must never sit, in the old
         colours and the old mask, on the new scene. Robb saw the night water's outline on the day scene.) */
      transition: opacity 700ms ease;
    }
    /* fades in once its water is loaded; gone at once for a scene swap */
    :host(.on) { opacity: 1; transition: opacity 350ms ease; }
    canvas { display: block; width: 100%; height: 100%; }
    /* the last frame of the OLD time's water, faded out over the new, moving water: the ocean never stops for a swap */
    .old { position: absolute; inset: 0; opacity: 0; }
    :host(.cove) { isolation: isolate; }
    :host(.cove) .old { mix-blend-mode: plus-lighter; }
    /* (soft-edged: the cut-out's own outline is stepped, and sharp it showed as a block while it came in) */
    .gap { filter: blur(0.55cqw); }
    @media (prefers-reduced-motion: reduce) { :host { display: none; } }
  `,
})
export class OceanFlow {
  readonly time = input.required<string>();
  /** The time of day that is coming next (Landing names it before it changes the scene): got ready out of sight. */
  readonly next = input('');
  /** True while the scene is cross-fading to another time of day. */
  readonly hidden = input(false);
  /** How rough the sea is, 0..1 (storm 1, a windy day 0.55): bigger swells, breaking further out, more white water. */
  readonly storm = input(0);
  /** A real storm (not just wind): the evening's and night's white water goes paler, to show through the storm's dim grey view. */
  readonly grey = input(false);
  /** Which window it is seen through. */
  readonly view = input<SeaView>('desk');
  protected readonly sea = computed(() => SEAS[this.view()]);
  protected readonly CQW = CQW;
  readonly ready = signal(false);
  readonly waiting = signal(false);

  private readonly cv = viewChild.required<ElementRef<HTMLCanvasElement>>('cv');
  private readonly old = viewChild.required<ElementRef<HTMLCanvasElement>>('old');
  private readonly gap = viewChild.required<ElementRef<HTMLCanvasElement>>('gap');
  private gl: WebGLRenderingContext | null = null;
  private uT: WebGLUniformLocation | null = null;
  private uFoam: WebGLUniformLocation | null = null;
  private uTint: WebGLUniformLocation | null = null;
  private uWarm: WebGLUniformLocation | null = null;
  private texWater: WebGLTexture | null = null;
  private texMask: WebGLTexture | null = null;
  private texCalm: WebGLTexture | null = null;
  private halt?: () => void;
  private drawnAt = 0;
  private load = 0;
  private unmask = 0;
  private unfollow?: () => void;
  private uStorm: WebGLUniformLocation | null = null;
  private uSpr: WebGLUniformLocation | null = null;
  private shown = '';

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches || !this.setup()) return;
      const ro = new ResizeObserver(() => this.resize());
      ro.observe(this.cv().nativeElement);
      const vis = () => (document.hidden ? this.stop() : this.start());
      document.addEventListener('visibilitychange', vis);
      destroyRef.onDestroy(() => { ro.disconnect(); document.removeEventListener('visibilitychange', vis); this.stop(); if (this.part()) unmountLayer(this.part()); this.gl?.getExtension('WEBGL_lose_context')?.loseContext(); this.gl = null; });
      if (this.part()) mountLayer(this.part());
      this.fetch(this.time());
    });
    // a new time of day: new water. Until it has loaded the layer is hidden
    // (yesterday's water over today's sky would show as a patch).
    effect(() => { const t = this.time(); if (this.gl) this.fetch(t); });
    effect(() => { const t = this.next(); if (t && this.gl) this.prepare(t); });
  }

  private setup(): boolean {
    const gl = this.cv().nativeElement.getContext('webgl', { premultipliedAlpha: true, antialias: false });
    if (!gl) return false;
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const frag = Object.entries(FLOW).reduce((s, [k, v]) => s.replace(new RegExp('\\b' + k + '\\b', 'g'), v.toFixed(3)), FRAG);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, frag));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    // (the window beside the desk is drawn in the DESK's own measures: `pane` in the shader)
    const { box: own, horizon: line, water, of, from = 0 } = this.sea(), box = water ? BOX : own, horizon = water ? HORIZON : line;
    gl.uniform4fv(gl.getUniformLocation(prog, 'pane'), water ? [own[0], own[1], own[2] - own[0], own[3] - own[1]] : [0, 0, 0, 0]);
    gl.uniform4fv(gl.getUniformLocation(prog, 'tbox'), water ? [water[0] - BOX[0], water[1] - BOX[1], water[2], water[3]] : of ? [box[0] - of[0], box[1] - of[1], box[2] - box[0], box[3] - box[1]] : [from, 0, box[2] - box[0], box[3] - box[1]]);
    gl.uniform2f(gl.getUniformLocation(prog, 'orig'), of ? box[0] - of[0] : from, of ? box[1] - of[1] : 0);
    gl.uniform1f(gl.getUniformLocation(prog, 'tall'), of ? of[3] - of[1] : box[3] - box[1]);
    gl.uniform2f(gl.getUniformLocation(prog, 'size'), box[2] - box[0], box[3] - box[1]);
    gl.uniform1f(gl.getUniformLocation(prog, 'horizon'), horizon - (of ?? box)[1]);
    gl.uniform1f(gl.getUniformLocation(prog, 'bay'), this.view() === 'wide' || this.view() === 'rail' || of ? 1 : 0);
    gl.uniform1i(gl.getUniformLocation(prog, 'tex'), 0);
    gl.uniform1i(gl.getUniformLocation(prog, 'mask'), 1);
    gl.uniform1i(gl.getUniformLocation(prog, 'calm'), 2);
    this.uStorm = gl.getUniformLocation(prog, 'storm');
    this.uSpr = gl.getUniformLocation(prog, 'spr');
    this.uT = gl.getUniformLocation(prog, 't');
    this.uFoam = gl.getUniformLocation(prog, 'foamColor');
    this.uTint = gl.getUniformLocation(prog, 'foamTint');
    this.uWarm = gl.getUniformLocation(prog, 'warm');
    this.texWater = this.texture(gl);
    this.texMask = this.texture(gl);
    this.texCalm = this.texture(gl);
    this.gl = gl;
    this.resize();
    return true;
  }

  private texture(gl: WebGLRenderingContext): WebGLTexture {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }

  /** The pictures of a time of day, loaded and decoded: all the layer needs to show it. */
  private load3(time: string): Promise<[HTMLImageElement, HTMLImageElement, HTMLImageElement]> {
    const img = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => { (i.decode ? i.decode() : Promise.resolve()).then(() => ok(i), () => ok(i)); }; i.onerror = no; i.src = src; });
    const f = this.sea().files;
    return Promise.all([img(`/ocean/${f}water-${time}.webp`), img(f ? `/ocean/${f}mask.png` : `/ocean/mask-${time}.png`), img(`/ocean/${f}${this.view() === 'cove' ? 'water' : 'calm'}-${time}.webp`)]);      // (the desk's cove has no painted foam)
  }
  /** Its name in the desk's change of scene (scene-fade.ts). */
  private part(): string { return this.view() === 'desk' ? 'ocean' : this.view() === 'cove' ? 'cove' : ''; }
  private told(time: string): void { if (this.part()) layerReady(this.part(), time); }
  private held: { time: string; pics: [HTMLImageElement, HTMLImageElement, HTMLImageElement] } | null = null;
  /** The time of day that is COMING: its water is got ready out of sight, and Landing is told (scene-fade.ts). */
  private prepare(time: string): void {
    if (this.held?.time === time) { this.told(time); return; }
    void this.load3(time).then(pics => { this.held = { time, pics }; this.told(time); }, () => this.told(time));
  }

  private fetch(time: string): void {
    const id = ++this.load, had = this.ready();
    // (got ready beforehand: the swap happens NOW, in the same frame as the scene image's)
    if (this.held?.time === time) { this.apply(time, ...this.held.pics); return; }
    let here = false;
    // (1.5 s, not 60 ms: one slow frame sent the water off on its own fade and popped it back, a block on the sea. Robb's video.)
    if (had) setTimeout(() => { if (!here && id === this.load) this.waiting.set(true); }, 1500);
    void this.load3(time).then(([water, mask, calm]) => {
      if (!this.gl || id !== this.load) return;                // a later pick won
      here = true;
      this.held = { time, pics: [water, mask, calm] };
      this.apply(time, water, mask, calm);
    }, () => { /* no water: the still scene shows */ });
  }

  /** Show `time`'s water, cross-fading from what is up. */
  private apply(time: string, water: HTMLImageElement, mask: HTMLImageElement, calm: HTMLImageElement): void {
    const gl = this.gl;
    if (!gl) return;
    {
      const cv = this.cv().nativeElement, o = this.old().nativeElement;
      const swap = this.ready() && !this.waiting();
      if (swap) {
        // the old time's water as it is this instant, copied to the overlay and faded out over ~700 ms (the scene's own crossfade)
        this.draw();
        o.width = cv.width; o.height = cv.height; o.getContext('2d')?.drawImage(cv, 0, 0);
      }
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.texWater);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, water);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.texCalm);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, calm);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.texMask);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, mask);
      this.shown = time;
      if (!sprayMask && this.view() === 'desk') {
        try {
          const c = document.createElement('canvas'); c.width = mask.naturalWidth; c.height = mask.naturalHeight;
          const g = c.getContext('2d', { willReadFrequently: true });
          if (g) { g.drawImage(mask, 0, 0); sprayMask = { w: c.width, h: c.height, px: g.getImageData(0, 0, c.width, c.height).data }; }
        } catch { /* no sprays */ }
      }
      gl.uniform1f(this.uWarm, WARM[time] ?? 0);
      this.draw();
      if (swap) {
        // A plain cross-fade: the old water's last frame over the new, moving water, fading exactly as the old scene
        // picture goes (scene-fade.ts followScene). The four times' water covers the SAME area (identical masks), so
        // nothing else is needed. (Until Dec 22 2026 the two were cut to each other with CSS masks made on the spot from
        // canvas.toDataURL(), for a night cut-out that no longer exists. A mask image set from script is decoded later:
        // in a real, GPU-drawn browser the water layer was masked by a picture that was not there yet and vanished
        // for a few frames, a block of still sea flashing in the right window, with a line down its edge. Robb.)
        this.unfollow?.();
        this.unfollow = followScene(o, time);
        // (the cove's edges are wide and soft: there the new water, whole under the old, came through too soon, a pale smudge by the
        //  window's post. Old and new are ADDED there, each by its share: exact at any edge)
        if (this.view() === 'cove') { const off = onSceneMix(() => { cv.style.opacity = String(sceneShare(time)); }), un = this.unfollow; cv.style.opacity = String(sceneShare(time)); this.unfollow = () => { off(); un(); cv.style.opacity = ''; }; }
      }
      this.ready.set(true);
      this.waiting.set(false);
      this.start();
    }
  }

  private resize(): void {
    const c = this.cv().nativeElement, gl = this.gl;
    if (!gl) return;
    const k = Math.min(devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(sizeOf(c).w * k)), h = Math.max(1, Math.round(sizeOf(c).h * k));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; gl.viewport(0, 0, w, h); this.draw(); }
  }

  private draw(): void {
    const gl = this.gl;
    if (!gl) return;
    gl.uniform1f(this.uT, (performance.now() - T0) / 1000);
    // (eased in and out over a few seconds, so the sea builds and settles with the weather)
    const at = performance.now(), sec = this.drawnAt ? Math.min(0.25, (at - this.drawnAt) / 1000) : 0; this.drawnAt = at;
    // (the cove lies beside the desk's open water, which builds the storm for both; it takes the wide sea's measure of it)
    const cove = this.view() === 'cove'; if (!cove) stormNow += (this.storm() - stormNow) * easeStep(0.02, sec);
    gl.uniform1f(this.uStorm, cove ? stormNow * 0.4 : stormNow);
    // the white water's colour: paler in a storm in the evening and at night, so it is seen (STORM_FOAM)
    const fc = FOAM_COLOR[this.shown] ?? FOAM_COLOR['afternoon'], sf = STORM_FOAM[this.shown] ?? fc;
    const tint = FOAM_TINT[this.shown] ?? 0.1, rough = this.grey() ? Math.min(1, stormNow) : 0;
    gl.uniform3f(this.uFoam, (fc[0] + (sf[0] - fc[0]) * rough) / 255, (fc[1] + (sf[1] - fc[1]) * rough) / 255, (fc[2] + (sf[2] - fc[2]) * rough) / 255);
    gl.uniform1f(this.uTint, tint + ((STORM_TINT[this.shown] ?? tint) - tint) * rough);
    // storm sprays: one to three in the air at any time (the desk's own water only)
    if (this.view() !== 'desk') { gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); return; }
    const now = performance.now();
    sprays = sprays.filter(s => now - s.born < s.life);
    if (!sprays.length) nextSprayAt = Math.min(nextSprayAt, now + 800);   // (never long with none)
    const u = new Float32Array(12);
    sprays.forEach((s, i) => u.set([s.x, s.y, Math.max(0.001, (now - s.born) / s.life), s.seed], i * 4));
    gl.uniform4fv(this.uSpr, u);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    // (a new one is looked for AFTER the draw: it starts on white water that is in this frame)
    if (this.storm() >= 1 && stormNow > 0.7 && sprays.length < 3 && now >= nextSprayAt) {
      const at = spraySpot(gl);
      if (at) sprays.push({ x: at[0], y: at[1], born: now, life: 4200 + Math.random() * 2200, seed: Math.random() });
      nextSprayAt = now + (at ? 900 + Math.random() * 3600 : 500);
    }
  }

  private start(): void {
    if (this.halt || !this.ready() || document.hidden) return;
    // (the water moves a few px a second, a fraction of a pixel per frame: 30 a second is plenty)
    this.halt = onTick(() => this.draw(), steady(30), deskRests(this.cv().nativeElement));
  }

  private stop(): void { this.halt?.(); this.halt = undefined; }
}
