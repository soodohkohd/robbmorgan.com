import { circle, outline, Outline } from './outline';
import { Component, DestroyRef, ElementRef, Injector, afterNextRender, afterRenderEffect, computed, effect, inject, isDevMode, signal, untracked, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { AmbientAudioService } from '../ambient-audio.service';
import { Analytics } from '../analytics.service';
import { availableThemes, liveTheme, PICKS_KEY, savedPicks, SEASONAL, seasonalShown, seasonPick, type SeasonTheme } from '../seasonal';
import { BIRDS_BEFORE, BIRDS_MS, DeskStateService, birdPath } from './desk-state.service';
import { HolidayLights } from './holiday-lights/holiday-lights';
import { NightStars } from './night-stars/night-stars';
import { NightSky } from './night-sky/night-sky';
import { Fireworks } from './fireworks/fireworks';
import { Bunting } from './bunting/bunting';
import { DeskFlag } from './desk-flag/desk-flag';
import { Tinsel } from './tinsel/tinsel';
import { NyBanner } from './ny-banner/ny-banner';
import { NyBalloons } from './ny-balloons/ny-balloons';
import { NyScreenFireworks } from './ny-screen-fireworks/ny-screen-fireworks';
import { ShamrockClings } from './shamrock-clings/shamrock-clings';
import { Thanksgiving } from './thanksgiving/thanksgiving';
import { Halloween } from './halloween/halloween';
import { PalmLights, type PalmLightGroup } from './palm-lights/palm-lights';
import { PALM_LIGHTS } from './palm-lights/palm-lights.data';
import { PhoneScreen } from './phone-screen/phone-screen';
import { PalmTrunkLights } from './palm-lights/palm-trunk-lights';
import { OceanFlow } from './ocean-flow/ocean-flow';
import { prepareSurf } from './beach-wave/beach-wave';
import { SCENE_FADE_MS, layersReady, onSceneMix, sceneDissolving, sceneProgress, sceneShare, startSceneDissolve } from './scene-fade';
import { BeachWave, WAVE_CANVAS } from './beach-wave/beach-wave';
import { SkyClouds } from './sky-clouds/sky-clouds';
import { SkySprites, devDrift } from './sky-sprites/sky-sprites';
import { SkyPlane } from './sky-plane/sky-plane';
import { Sailboat } from './sailboat/sailboat';
import { DeskTerminal } from './desk-terminal/desk-terminal';
import { Rooms, atDesk, inOffice, mapOpen } from './rooms/rooms';
import type { Look } from './rooms/rooms.data';
import { Seagull } from './seagull/seagull';
import { WeatherFx, type Weather } from './weather/weather';
import { SanDiegoWeather } from './weather/san-diego-weather.service';

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

type SpotKey =
  | 'web-apps' | 'mobile-apps' | 'novels' | 'blog'
  | 'resume'   | 'music'       | 'contact' | 'roots'
  | 'break'    | 'desk'        | 'rocket'
  | 'not-me'   // easter egg — briefly flashes "NOT ME!" on click
  | 'sound'    // toggles ambient JSB playback (no navigation)
  | 'terminal'; // the monitor's input box — opens the desk terminal

interface Spot {
  key: SpotKey;
  label: string;
  /** Route to navigate to on click. Omit for non-navigating spots
   *  (e.g. the radio, which plays). */
  route?: string;
  /** In the phones' card list only: nothing on the desk scene. */
  phoneOnly?: true;
  /** On the desk scene: look there instead of opening `route`. */
  look?: Look;
  /** The object's outline (outline.ts): the button's box, its clip and the drawn line all come from it. */
  shape?: Outline;
  /** Where the label stands, in % of the scene (default: the middle of the outline's box). */
  at?: readonly [number, number];
}

type CaptureState = 'idle' | 'naming' | 'capturing' | 'done';
interface CapturePoint { x: number; y: number; }

/** The scene picker's weather / time picks live at module scope (like the
 *  Season pick in seasonal.ts), so they survive closing the picker AND
 *  leaving the desk; only "Back to live" clears them. */
const WEATHERS: readonly Weather[] = ['clear', 'rain', 'storm', 'fog', 'wind'];
const TIMES: readonly TimeOfDay[] = ['morning', 'afternoon', 'evening', 'night'];
const saved = savedPicks();   // restored after a reload (validated)
const weatherPickState = signal<Weather | null>(WEATHERS.find(w => w === saved.weather) ?? null);
/** ---- The time of day is a CLOCK now, not one of four names (Robb, Dec 22 2026) ----
 *  Minutes after midnight, 0..1440. Each scene image owns a stretch of the day and is shown exactly as it is at the
 *  MIDDLE of its stretch; away from the middle its light is graded toward the neighbouring scene (SCENE_GAIN below),
 *  so the day moves on continuously and the change of picture at a boundary is a small step, not a jump. Night runs
 *  through midnight: its stretch is written 21:00 -> 29:00. */
const SCENE_SPAN: Record<TimeOfDay, [number, number]> = { morning: [300, 600], afternoon: [600, 1020], evening: [1020, 1260], night: [1260, 1740] };
const sceneMid = (t: TimeOfDay) => ((SCENE_SPAN[t][0] + SCENE_SPAN[t][1]) / 2) % 1440;
function sceneAt(min: number): TimeOfDay {
  const m = ((min % 1440) + 1440) % 1440;
  return m >= 300 && m < 600 ? 'morning' : m >= 600 && m < 1020 ? 'afternoon' : m >= 1020 && m < 1260 ? 'evening' : 'night';
}
/** The clock the live scene follows: San Diego's, the same for every visitor (as the live weather is). */
const SD_CLOCK = typeof Intl === 'undefined' ? null : new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
function sanDiegoMinutes(): number {
  if (!SD_CLOCK) return 720;
  const parts = SD_CLOCK.formatToParts(new Date());
  const n = (type: string) => Number(parts.find(p => p.type === type)?.value ?? 0);
  return (n('hour') % 24) * 60 + n('minute');
}
/** How a scene's light is turned toward its neighbour at the boundary between them: a gain per colour channel, for
 *  the view through the glass (`out`) and for the room. Measured, not chosen: the square root of (the neighbour's
 *  average colour / this scene's), so the two scenes MEET HALF-WAY (in ratio) at the boundary and have the same
 *  average colour there; what still differs (where the sun is, the moon, the lamps) the dissolve carries.
 *  [0] = toward the scene BEFORE it, [1] = toward the scene AFTER it. Averages from the served scene images through
 *  glass/wet-<time>.png; redo them if a scene image changes. */
const SCENE_GAIN: Record<TimeOfDay, [{ out: number[]; room: number[] }, { out: number[]; room: number[] }]> = {
  morning:   [{ out: [0.402, 0.435, 0.487], room: [0.744, 0.716, 0.693] }, { out: [0.858, 0.909, 0.946], room: [0.918, 0.908, 0.912] }],
  afternoon: [{ out: [1.166, 1.101, 1.057], room: [1.089, 1.101, 1.097] }, { out: [1.103, 0.862, 0.638], room: [0.974, 0.871, 0.754] }],
  evening:   [{ out: [0.907, 1.161, 1.568], room: [1.027, 1.148, 1.327] }, { out: [0.425, 0.556, 0.808], room: [0.832, 0.905, 1.009] }],
  night:     [{ out: [2.352, 1.800, 1.238], room: [1.202, 1.105, 0.991] }, { out: [2.486, 2.299, 2.052], room: [1.344, 1.397, 1.443] }],
};
/** The most a scene's light is turned up or down (see gainFor). */
const GAIN_MAX = 1.45;
/** The picked time (minutes), or null = live. A pick saved by an older build was a scene's name: its middle. */
function savedMinutes(v: unknown): number | null {
  if (typeof v === 'number' && v >= 0 && v <= 1440) return v;
  const t = TIMES.find(x => x === v);
  return t ? sceneMid(t) : null;
}
const timePickState = signal<number | null>(savedMinutes(saved.time));
/** The monitor's hotspots: hidden while `monitorLocked` (New Year's). */
const MONITOR_SPOTS: ReadonlySet<SpotKey> = new Set<SpotKey>(['web-apps', 'terminal']);

/** One swinging piece of a palm crown: a wedge of the crown layer (`clip`
 *  is its mask, a conic gradient around the crown's hub), which rocks around the hub on its
 *  own period. (Robb: each branch must move on its own, not the whole palm
 *  as one piece.) */
interface PalmBranch { clip: string; soft: string; hub: string; dur: string; delay: string; amp: string; lean: string; fdur: string; fdelay: string; famp: string; }

/** The crown layers' boxes (scene px: x, y, w, h; as in landing.scss), the
 *  hub the fronds fan out from (scene px) and how many wedges to cut. 3a and
 *  3b are ONE palm either side of the mullion: same hub, same wedges, same
 *  timing, so a frond that crosses the frame moves as one. */
const PALM_CROWNS: Record<string, { box: [number, number, number, number]; hub: [number, number]; n: number; seed: number }> = {
  '1': { box: [1043.75, 0.94, 167, 168.44], hub: [1128, 92], n: 10, seed: 1 },
  '2': { box: [1207.41, 13.17, 150.3, 170.32], hub: [1277, 106], n: 10, seed: 2 },
  '3a': { box: [1322.64, 97.86, 72.48, 144.91], hub: [1374, 182], n: 8, seed: 3 },
  '3b': { box: [1393.83, 89.4, 72.43, 126.09], hub: [1374, 182], n: 8, seed: 3 },
  '4': { box: [1157.31, 303, 76.82, 74.34], hub: [1197, 341], n: 6, seed: 4 },
  '5': { box: [1259.18, 357.58, 50.1, 57.4], hub: [1283, 388], n: 6, seed: 5 },
};

function palmBranches(key: string): PalmBranch[] {
  const { box: [x, y, w, h], hub: [hx, hy], n, seed } = PALM_CROWNS[key];
  // a small fixed-seed generator: the same crown always gets the same motion
  let r = seed * 9301 + 49297;
  const rnd = () => (r = (r * 233280 + 12345) % 2147483647) / 2147483647;
  const pct = (px: number, py: number) => `${((px - x) / w * 100).toFixed(2)}% ${((py - y) / h * 100).toFixed(2)}%`;
  const span = 360 / n;
  // The LAST wedge (on top of both neighbours, both edges feathered) is
  // centred on the TRUNK (hub -> trunk top; straight down for the two small
  // palms) and does not rock: it holds the top of the trunk and the skirt
  // hanging round it. Rocked (and in wind blown) like the others, it swung
  // the trunk's top away from the trunk below: a visible split (rejected).
  const tr = PALM_TRUNKS[key[0]]?.pts[0];
  const down = tr ? Math.atan2(tr[1] - hy, tr[0] - hx) * 180 / Math.PI : 90;
  const first = down - span / 2 - (n - 1) * span;
  // NO visible breaks between branches (Robb): the wedges OVERLAP their
  // neighbours by OV degrees, so two branches swinging apart never open a
  // gap onto the sky, and where one lies on top of another its edge is
  // FEATHERED over F degrees, so the two blend instead of meeting at a line.
  // Stacking order is DOM order: branch i lies on top of branch i-1, and the
  // last also on top of the first. The edge that is on top is the feathered
  // one; the edge underneath is hard but reaches well in under its neighbour.
  const OV = 20, F = 10;   // (14 was enough for a pixel or two of motion; the branches now toss much further apart)
  const out: PalmBranch[] = [];
  for (let i = 0; i < n; i++) {
    const a0 = first + i * span, last = i === n - 1;
    const lowOnTop = i > 0, highOnTop = last;               // which of its edges sit on top of a neighbour
    const start = a0 - OV, len = span + 2 * OV;
    const stops = [
      lowOnTop ? `transparent 0deg, #000 ${F}deg` : '#000 0deg',
      highOnTop ? `#000 ${len - F}deg, transparent ${len}deg` : `#000 ${len}deg, transparent ${len}deg`,
    ];
    const from = `conic-gradient(from ${(start + 90).toFixed(1)}deg at ${pct(hx, hy)}, `;
    out.push({
      // CSS conic angles run clockwise from 12 o'clock; ours from 3 o'clock
      clip: from + stops.join(', ') + ')',
      // for the FROND COVERS: both edges feathered. A cover is see-through
      // between its fronds, so a hard edge lying under the next branch
      // showed through that branch's sky gaps as a straight line once the
      // two fluttered apart; fading out there only reveals the crown below.
      soft: from + `transparent 0deg, #000 ${F}deg, #000 ${len - F}deg, transparent ${len}deg)`,
      hub: pct(hx, hy),
      dur: (5.2 + rnd() * 4.2).toFixed(2) + 's',      // slow; every branch its own period
      delay: (-rnd() * 9).toFixed(2) + 's',
      amp: last ? '0deg' : ((rnd() < 0.5 ? -1 : 1) * (1.2 + rnd() * 1.4)).toFixed(2) + 'deg',   // clearly visible even on a calm day (Robb: independent in EVERY weather)
      // which way this branch must turn for its TIP to go right (downwind):
      // +1 for one pointing straight up, -1 straight down, 0 for one that
      // already points along the wind. Wind and storm lean every branch by
      // this much of --blow, so the whole crown streams left -> right.
      lean: last ? '0' : (-Math.sin((a0 + span / 2) * Math.PI / 180)).toFixed(2),
      // a second, quicker FLUTTER on top (wind / storm only; styles.scss):
      // its own period, unrelated to the sway's, so no branch ever repeats
      fdur: (1.1 + rnd() * 1.3).toFixed(2) + 's',
      fdelay: (-rnd() * 5).toFixed(2) + 's',
      famp: last ? '0' : ((rnd() < 0.5 ? -1 : 1) * (0.55 + rnd() * 0.75)).toFixed(2),
    });
  }
  return out;
}
/* ---------- bending trunks ----------
   The three tall trunks sway too, and BEND: almost still at the ground,
   leaning more and more toward the top, with the crown riding on the tip.
   A trunk is a stack of short segments (pieces of the scene image cut along
   the traced centerline). Segment k turns a little further than the one
   below it and is shifted sideways by how far the joint under it has
   travelled; both are small and proportional to the same sway, so each
   segment runs the crown's own `palm-sway` animation with its own --sway
   (turn) and --tx (shift): flat siblings, no nesting, compositor only.
   The clean plate has the trunks painted out (make-palm-plates.py). */
interface TrunkSeg { box: string[]; bg: string; clip: string; silClip: string; origin: string; sway: string; tx: string; }

/** Centerlines (scene px, top -> bottom; as in palm-trunk-lights.ts), each
 *  palm's crown sway (deg, as in landing.scss) and its calm period / offset. */
const PALM_TRUNKS: Record<string, { pts: [number, number][]; sway: number; dur: string; delay: string }> = {
  '1': { pts: [[1124, 172], [1121, 210], [1116.5, 250], [1111.5, 300], [1103.5, 352], [1102, 360]], sway: 2.4, dur: '6s', delay: '0s' },
  '2': { pts: [[1276.5, 186], [1272, 220], [1265.5, 260], [1261, 300], [1257, 340], [1255, 360], [1254, 380], [1252, 410], [1251, 432]], sway: 2.0, dur: '7.2s', delay: '-2.6s' },
  '3': { pts: [[1374, 248], [1371, 260], [1367.5, 280], [1363, 300], [1359, 320], [1355.5, 340], [1351.5, 360], [1347, 380], [1343, 400], [1341, 412]], sway: 1.7, dur: '5.6s', delay: '-4.1s' },
};
const POWER_FLICKER_EVERY = [180_000, 300_000];   // ms: the power flickers at random, every 3 to 5 minutes, on the next seen bolt once due
let nextPowerFlickerAt = 0;                        // (module scope: leaving the desk and coming back does not reset the wait)
const SIL_HALF = 4.6;
const TRUNK_SEGS = 9, TRUNK_HALF = 10, CQW = 100 / 1670;

function palmTrunk(key: string): { segs: TrunkSeg[]; top: string; pivot: [number, number] } {
  const { pts, sway } = PALM_TRUNKS[key];
  // (2 px below where the plate's fill ends: flush with it, a pale hairline showed across the trunk's foot)
  // (and 16 px up INTO the crown, under it: stopping at the crown's foot left a hard-cut trunk top below palm 3's skirt)
  const yTop = pts[0][1] - 16, yBot = pts[pts.length - 1][1] + 2;
  const cx = (y: number) => {
    if (y <= pts[0][1]) return pts[0][0] + (pts[1][0] - pts[0][0]) * (y - pts[0][1]) / (pts[1][1] - pts[0][1]);
    for (let k = 1; k < pts.length; k++) {
      if (y <= pts[k][1]) return pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * (y - pts[k - 1][1]) / (pts[k][1] - pts[k - 1][1]);
    }
    return pts[pts.length - 1][0];
  };
  // palm 3 stands right against the window post (its left edge leans:
  // 1383 at the top of the scene, 1375 at y 507): the segment stops short
  // of it, or it carries post pixels out with it as it sways
  const rx = (y: number) => key === '3' ? Math.min(cx(y) + TRUNK_HALF, 1382.5 - 8 * y / 507) : cx(y) + TRUNK_HALF;
  const h = (yBot - yTop) / TRUNK_SEGS;
  const segs: TrunkSeg[] = [];
  let shift = 0, top = 0, pivot: [number, number] = [0, 0];
  // (shift:) how far the joint under this segment has moved (px per unit sway)
  for (let k = 0; k < TRUNK_SEGS; k++) {
    // (5 px up under the next one. It was 1.5: enough while the scene underneath still had its own trunks, but the
    //  background has none now, and where two leaning pieces part by a fraction of a pixel a pale line of water showed
    //  across the trunk at the joint. Robb's red circles, Dec 22 2026.)
    const yb = yBot - k * h, yt = yb - h - 5;
    // it bends more the higher it goes: the turn grows with the SQUARE of the height
    const turn = sway * ((k + 1) / TRUNK_SEGS) ** 2;
    const xs = [cx(yb), cx(yt)];
    const x0 = Math.min(...xs) - TRUNK_HALF, x1 = Math.max(...xs) + TRUNK_HALF;
    const w = x1 - x0, ht = yb - yt;
    const pc = (x: number, y: number) => `${((x - x0) / w * 100).toFixed(1)}% ${((y - yt) / ht * 100).toFixed(1)}%`;
    segs.push({
      box: [x0, yt, w, ht].map(v => (v * CQW).toFixed(3) + 'cqw'),
      bg: `${(-x0 * CQW).toFixed(3)}cqw ${(-yt * CQW).toFixed(3)}cqw`,
      clip: `polygon(${pc(cx(yt) - TRUNK_HALF, yt)}, ${pc(rx(yt), yt)}, ${pc(rx(yb), yb)}, ${pc(cx(yb) - TRUNK_HALF, yb)})`,
      // (the trunk ALONE, +-SIL_HALF px: the lightning silhouette copy, which must not black out the strips of sky / sea beside it)
      silClip: `polygon(${pc(cx(yt + 4.5) - SIL_HALF, yt + 4.5)}, ${pc(Math.min(cx(yt + 4.5) + SIL_HALF, rx(yt + 4.5)), yt + 4.5)}, ${pc(Math.min(cx(yb) + SIL_HALF, rx(yb)), yb)}, ${pc(cx(yb) - SIL_HALF, yb)})`,
      origin: pc(cx(yb), yb),
      sway: turn.toFixed(3) + 'deg',
      tx: (shift * CQW).toFixed(4) + 'cqw',
    });
    top = shift; pivot = [cx(yb), yb];               // the top segment's own shift and hinge
    shift += h * turn * Math.PI / 180;                 // this segment's lean carries everything above it
  }
  return { segs, top: (top * CQW).toFixed(4) + 'cqw', pivot };
}
const TRUNKS_BUILT = Object.fromEntries(Object.keys(PALM_TRUNKS).map(k => [k, palmTrunk(k)]));
/** The crown is RIGID with its trunk's top segment: same hinge, same shift,
 *  same turn, so the two can never part (hinged at its own box's foot, a
 *  step showed where trunk met crown). The two small palms hinge where
 *  their (still) trunk leaves the crown box. */
const CROWN_ORIGIN: Record<string, string> = Object.fromEntries(Object.entries(PALM_CROWNS).map(([k, { box: [x, y, w, h], hub }]) => {
  const [px, py] = TRUNKS_BUILT[k[0]]?.pivot ?? [hub[0], y + h];
  return [k, `${((px - x) / w * 100).toFixed(2)}% ${((py - y) / h * 100).toFixed(2)}%`];
}));
/** How far each crown layer rides sideways with that segment (per unit sway). */
const CROWN_TX: Record<string, string> = { '1': TRUNKS_BUILT['1'].top, '2': TRUNKS_BUILT['2'].top, '3a': TRUNKS_BUILT['3'].top, '3b': TRUNKS_BUILT['3'].top, '4': '0cqw', '5': '0cqw' };

const PALM_BRANCHES: Record<string, PalmBranch[]> = Object.fromEntries(Object.keys(PALM_CROWNS).map(k => [k, palmBranches(k)]));

/** The December crown bulbs, grouped by the BRANCH each one sits on (the
 *  wedge its angle from the hub falls in), so the lights toss with their own
 *  frond instead of riding the crown as one rigid sheet. */
function palmLightGroups(key: string): PalmLightGroup[] {
  const { box: [x, y, w, h], hub: [hx, hy], n } = PALM_CROWNS[key];
  const span = 360 / n, tr = PALM_TRUNKS[key[0]]?.pts[0];
  const down = tr ? Math.atan2(tr[1] - hy, tr[0] - hx) * 180 / Math.PI : 90;
  const first = down - span / 2 - (n - 1) * span;            // as in palmBranches()
  const groups: PalmLightGroup[] = PALM_BRANCHES[key].map(b => ({ b, bulbs: [] }));
  (PALM_LIGHTS[key] ?? []).forEach((bulb, i) => {
    const ang = Math.atan2(y + bulb[1] / 100 * h - hy, x + bulb[0] / 100 * w - hx) * 180 / Math.PI;
    groups[Math.floor((((ang - first) % 360) + 360) % 360 / span) % n].bulbs.push([bulb[0], bulb[1], bulb[2], i]);
  });
  return groups.filter(g => g.bulbs.length);
}
const PALM_LIGHT_GROUPS: Record<string, PalmLightGroup[]> = Object.fromEntries(['1', '2', '3a', '3b'].map(k => [k, palmLightGroups(k)]));

/** Every picture the desk needs to show `time` (besides the scene image itself). */
function sceneAssets(time: string): string[] {
  const skyMask = time === 'night' ? 'evening' : time === 'afternoon' ? 'afternoon-low' : time;
  return [`/desk-palms-${time}.webp`, `/palm-crowns-${time}.webp`, `/palm3a-${time}.webp`, `/palm3b-${time}.webp`, `/sky-plane/fronds-${time}.png`,
    `/ocean/water-${time}.webp`, `/ocean/mask-${time}.png`, `/ocean/calm-${time}.webp`, '/ocean/front.png',
    `/sky/base-${time}.png`, `/sky/mask-${skyMask}.png`, '/glass/mask-afternoon.png',
    ...({ morning: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map(n => 'cloud-w-' + n), afternoon: [0, 1, 2, 3, 4, 5, 6, 7, 8].map(n => 'cloud-a-' + n), evening: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].flatMap(n => ['cloud-we-' + n, 'cloud-wy-' + n]),
      night: [0, 1, 2, 3].flatMap(n => ['cloud-d-' + n, 'cloud-n-' + n]) }[time] ?? []).map(n => `/sky/${n}.png`),
    ...(time === 'night' ? ['/night/moon-path.png', '/night/sky-mask.png'] : [])];
}
/** ... and what `weather` adds at that time. */
function weatherAssets(time: string, weather: string): string[] {
  if (weather === 'rain' || weather === 'storm') return ['/glass/wet-afternoon.png', '/glass/mask-afternoon.png', ...(weather === 'storm' ? ['/glass/storm-clouds-1.webp', '/glass/storm-clouds-2.webp'] : [])];
  if (weather === 'fog') return ['/glass/fog-afternoon.png', `/glass/curtain-fog-${time}.webp`];   // (the wet / mask / fog glass masks are ONE file each: the per-time copies were identical and are gone)
  return [];
}

@Component({
  selector: 'app-landing',
  imports: [RouterLink, BeachWave, HolidayLights, Bunting, DeskFlag, Tinsel, NyBanner, NyBalloons, NyScreenFireworks, ShamrockClings, Thanksgiving, Halloween, NightStars, NightSky, Fireworks, PalmLights, PalmTrunkLights, PhoneScreen, OceanFlow, SkyClouds, SkySprites, SkyPlane, Sailboat, DeskTerminal, Seagull, WeatherFx, Rooms],
  templateUrl: './landing.html',
  styleUrl: './landing.scss',
  host: { '(document:keydown)': 'onDocKey($event)' },
})
export class Landing {
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);
  private hostEl = inject<ElementRef<HTMLElement>>(ElementRef);
  private ambient = inject(AmbientAudioService);
  private deskState = inject(DeskStateService);
  private analytics = inject(Analytics);
  /** Mirrors the service's playing signal — used by labelFor() to
   *  render OFF / ON. */
  audioPlaying = this.ambient.playing;

  private rooms = viewChild(Rooms);
  sceneReady = signal(false);
  opening = signal(false);

  /* ---------- Time-of-day scene swap ----------
     05:00–10:00 → morning
     10:00–17:00 → afternoon
     17:00–21:00 → evening
     21:00–05:00 → night
     Re-checked every minute so a session that crosses a boundary
     picks up the new scene without a refresh.
  ---------------------------------------------- */
  /** San Diego's clock, minutes after midnight (re-read every 30 s). */
  liveMinutes = signal(sanDiegoMinutes());
  /** The scene that clock calls for. */
  timeOfDay = computed<TimeOfDay>(() => sceneAt(this.liveMinutes()));

  /* ---------- Scene picker (the Scene button) ----------
     When open, the user can preview any time-of-day. Closing restores
     the scene to the live local-time variant. */
  pickerOpen = signal(false);
  /* ---------- Weather on the window ----------
     Live San Diego weather (Open-Meteo), overridable from the scene
     picker's top row while it's open (reset on close, like the time). */
  private sdWeather = inject(SanDiegoWeather);
  weatherPick = weatherPickState;
  weather = computed<Weather>(() => this.weatherPick() ?? this.sdWeather.current());
  /** The weather that is DRAWN. It follows `weather` (the pick / the live weather) only once every picture the new
   *  weather needs for the current time is loaded and decoded: nothing is seen arriving piece by piece. */
  shownWeather = signal<Weather>(this.weatherPick() ?? this.sdWeather.current());
  readonly weatherOptions: readonly { label: string; value: Weather }[] = [
    // (Robb's order, Dec 22 2026: calmest to roughest)
    { label: 'Clear', value: 'clear' },
    { label: 'Fog',   value: 'fog' },
    { label: 'Wind',  value: 'wind' },
    { label: 'Rain',  value: 'rain' },
    { label: 'Storm', value: 'storm' },
  ];

  /* ---------- Seasonal effects ----------
     The picker's bottom row: each theme that has decorations (seasonal.ts),
     plus None. Live = the date decides (Christmas lights in December, ...);
     a pick overrides it while the picker is open (reset on close). */
  readonly seasonOptions: readonly { label: string; value: SeasonTheme | 'none' }[] = [
    { label: 'None', value: 'none' },
    ...availableThemes(),
  ];
  activeSeason = computed<SeasonTheme | 'none'>(() => seasonPick() ?? liveTheme());
  /** What each picker row would show with no pick (marked with a dot). */
  readonly liveSeason = liveTheme();
  liveWeather = computed<Weather>(() => this.sdWeather.current());
  /** The scene picker's header line: what "live" is right now, the San Diego time and weather (Robb). The clock is
   *  re-read every 20 s and whenever the picker opens. */
  private sdClock = signal(Date.now());
  private sdClockTimer = typeof window === 'undefined' ? 0 : window.setInterval(() => this.sdClock.set(Date.now()), 20_000);
  private sdClockStop = inject(DestroyRef).onDestroy(() => clearInterval(this.sdClockTimer));
  sanDiegoNow = computed(() => {
    this.pickerOpen();
    const time = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: '2-digit' }).format(this.sdClock());
    const w = this.liveWeather();
    return `San Diego · ${time} · ${w[0].toUpperCase()}${w.slice(1)}`;
  });
  /** Anything picked? Then the picker offers "Back to live". */
  pickerDirty = computed(() => this.weatherPick() !== null || this.pickerSelection() !== null || seasonPick() !== null);

  /** Drop every pick (picker stays open). */
  resetPicks(): void {
    this.pickerSelection.set(null);
    this.weatherPick.set(null);
    seasonPick.set(null);
  }

  setSeasonPick(value: SeasonTheme | 'none'): void {
    seasonPick.set(value);
    // Picking New Year's plays the monitor countdown + message once (a demo
    // of what happens for real at 23:59:50 on Dec 31).
    if (value === 'new-year') { this.nyDemoAt.set(Date.now()); this.nyNow.set(new Date()); }
    else this.nyDemoAt.set(0);
    this.analytics.track('season_set', { season: value, via: 'picker' });
  }

  setWeatherPick(value: Weather): void {
    this.weatherPick.set(value);
    this.analytics.track('weather_set', { weather: value, via: 'picker' });
  }

  /** Dev only: `?time=night` (or morning / afternoon / evening) forces the scene. */
  pickerSelection = timePickState;
  private readonly devTime = (() => {
    if (!isDevMode() || typeof location === 'undefined') return;
    const t = new URLSearchParams(location.search).get('time');
    if (t === 'morning' || t === 'afternoon' || t === 'evening' || t === 'night') timePickState.set(sceneMid(t));
    else if (t && /^\d{1,2}:\d{2}$/.test(t)) timePickState.set(Number(t.split(':')[0]) * 60 + Number(t.split(':')[1]));   // ?time=16:40
  })();

  readonly timeOptions: readonly { label: string; value: TimeOfDay }[] = [
    { label: 'Morning', value: 'morning'   },
    { label: 'Mid-day', value: 'afternoon' },
    { label: 'Evening', value: 'evening'   },
    { label: 'Night',   value: 'night'     },
  ];

  /** Active time-of-day driving the scene image. Picker selection wins
   *  if open; otherwise falls back to local time. */
  /** The time the scene shows, minutes after midnight: the picker's slider if it has been moved, else San Diego's clock. */
  activeMinutes = computed(() => this.pickerSelection() ?? this.liveMinutes());
  activeTime = computed<TimeOfDay>(() => sceneAt(this.activeMinutes()));
  /** "16:40 · Mid-day", for the slider's read-out. */
  timeLabel = computed(() => {
    const m = Math.round(this.activeMinutes()) % 1440;
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')} · ${this.timeOptions.find(o => o.value === this.activeTime())?.label ?? ''}`;
  });
  /** ---- The hour's light (.tod-grade, styles.scss) ----
   *  Each scene's light is turned toward its neighbour by how far the clock stands from the middle of that scene's
   *  stretch: nothing at the middle, all of SCENE_GAIN at the boundary. Drawn by two blend layers over the view: a
   *  multiply for the channels that go down, a colour-dodge (a true gain, it keeps the contrast) for those that go up.
   *
   *  The layers are painted from what is ACTUALLY ON SCREEN, frame by frame (paintGrade): each of the two scene
   *  images' own gain, weighted by how much of that image shows right now (its opacity in the dissolve), mixed
   *  HARMONICALLY (1/g = sum of w/g): each picture times its own gain has the same average colour at the boundary, and
   *  only this mix keeps the blend of the two pictures at that average all the way through the dissolve. (A plain or
   *  geometric mix let the brighter picture stand in the darker one's much stronger gain: night -> evening flashed orange.) Binding the colours to the scene's name and letting CSS ease them was the first version: the
   *  light then changed a beat before the picture did, and for a moment the old picture stood in the new scene's
   *  light (the whole view flashed blue going into the evening; Robb). */
  private gainFor(t: TimeOfDay): { out: number[]; room: number[] } {
    const [a, b] = SCENE_SPAN[t], mid = (a + b) / 2;
    let m = this.activeMinutes() % 1440;
    if (t === 'night' && m < 720) m += 1440;
    // the clock is in another scene (this picture is on its way out, or not yet in): it stands at its boundary
    if (m < a || m > b) m = Math.abs(((m - a + 2160) % 1440) - 720) < Math.abs(((m - b + 2160) % 1440) - 720) ? a : b;
    const k = Math.pow(Math.min(1, Math.abs(m - mid) / ((b - a) / 2)), 1.25);
    const g = SCENE_GAIN[t][m < mid ? 0 : 1];
    // (no more than GAIN_MAX either way. The measured gains to and from NIGHT are huge (x2.4 up, x0.4 down): at full
    //  strength the moon blew out, and during the dissolve every bright pixel of the incoming day picture went white
    //  under the night's lift: a white band along the low sky. Capped, night's light changes less toward its ends and
    //  the dissolve carries the rest.)
    const cap = (x: number) => Math.min(GAIN_MAX, Math.max(1 / GAIN_MAX, Math.pow(x, k)));
    return { out: g.out.map(cap), room: g.room.map(cap) };
  }
  private gradeRaf = 0;
  private paintGrade(): void {
    const root = this.hostEl.nativeElement as HTMLElement;
    const mul = root.querySelector<HTMLElement>('.tod-mul'), dodge = root.querySelector<HTMLElement>('.tod-dodge');
    if (!mul || !dodge) return;
    // how much of each scene picture shows: the two slots, lower then upper, composited by their opacity
    const invOut = [0, 0, 0], invRoom = [0, 0, 0];
    let seen = 0, moving = false;
    const imgs = [...root.querySelectorAll<HTMLImageElement>('img.scene-image')];
    const parts = imgs.map(im => ({ t: /desk-scene-(\w+)\.webp/.exec(im.getAttribute('src') ?? '')?.[1] as TimeOfDay | undefined, o: Number(getComputedStyle(im).opacity) }));
    let above = 1;
    for (let i = parts.length - 1; i >= 0; i--) {
      const { t, o } = parts[i];
      if (!t) continue;
      const w = o * above; above *= 1 - o;
      if (o > 0.001 && o < 0.999) moving = true;
      if (w <= 0) continue;
      const g = this.gainFor(t);
      for (let c = 0; c < 3; c++) { invOut[c] += w / g.out[c]; invRoom[c] += w / g.room[c]; }
      seen += w;
    }
    if (seen > 0) {
      const gain = (l: number[]) => l.map(v => seen / v);
      const mulC = (v: number[]) => `rgb(${v.map(x => Math.round(255 * Math.min(1, x))).join(' ')})`;
      const dodgeC = (v: number[]) => `rgb(${v.map(x => Math.round(255 * (1 - 1 / Math.max(1, x)))).join(' ')})`;
      const out = gain(invOut), room = gain(invRoom);
      const on = [...out, ...room].some(x => Math.abs(x - 1) > 0.004);
      for (const [el, f] of [[mul, mulC], [dodge, dodgeC]] as const) {
        el.style.display = on ? 'block' : 'none';
        el.style.setProperty('--room', f(room));
        el.style.setProperty('--out', f(out));
      }
      // the rooms beside the desk stand in the same light (rooms.scss): the two must agree where they meet in a turn
      const stage = root.querySelector<HTMLElement>('.stage');
      stage?.classList.toggle('graded', on);
      for (const [k, v] of [['--mul-room', mulC(room)], ['--mul-out', mulC(out)], ['--dodge-room', dodgeC(room)], ['--dodge-out', dodgeC(out)]]) stage?.style.setProperty(k, v);
    }
    // keep painting while one picture is dissolving into the other
    cancelAnimationFrame(this.gradeRaf);
    if (moving || !this.sceneSettled()) this.gradeRaf = requestAnimationFrame(() => this.paintGrade());
  }
  /** ---- The one dissolve (scene-fade.ts) ----
   *  When the active slot flips, the two scene images and the two palm plates are NOT left to a CSS transition (that
   *  runs on the compositor, ahead of everything script paints): their opacity is set here, every frame, from the
   *  dissolve's clock, together with the hour's light. The lower slot stays whole; the upper one comes in or goes. */
  private shownBefore = '';
  private readonly mixOff = this.destroyRef.onDestroy(onSceneMix(() => this.applyMix()));
  private applyMix(): void {
    const root = this.hostEl.nativeElement as HTMLElement;
    const imgs = [...root.querySelectorAll<HTMLElement>('img.scene-image')];
    const pairs: [HTMLElement | null, HTMLElement | null][] = [[imgs[0] ?? null, imgs[1] ?? null]];
    const on = sceneDissolving();
    // (the upper slot, b: how much of it shows. It holds the NEW picture if b is the active slot, else the old one.)
    const upper = this.activeSlot() === 'b' ? sceneShare(this.shownTime()) : 1 - sceneShare(this.shownTime());
    for (const [lo, up] of pairs) {
      if (!lo || !up) continue;
      for (const el of [lo, up]) {
        if (on) el.style.transition = 'none'; else { el.style.removeProperty('transition'); el.style.removeProperty('opacity'); }
      }
      if (on) { lo.style.opacity = '1'; up.style.opacity = String(upper); }
    }
    // The palm layers and the static patches (monitor corner, window post, top edge) are copies of the scene that
    // change picture with a CSS `transition: background-image` (styles.scss "one continuous motion"). Left to
    // themselves those run on the compositor's clock from the moment the picture is swapped, not on this one, so the
    // patches and the palms were a different blend than the scene round them: rectangles and halos that came and
    // went. They are transitions all the same, so each is PAUSED and stepped by hand to this clock's time.
    for (const an of root.getAnimations({ subtree: true })) {
      if ((an as CSSTransition).transitionProperty !== 'background-image') continue;
      try {
        if (on) { if (an.playState !== 'paused') an.pause(); an.currentTime = sceneProgress() * SCENE_FADE_MS; }
        else an.finish();
      } catch { /* gone already */ }
    }
    this.paintGrade();
  }
  private readonly flipFx = afterRenderEffect(() => {
    this.activeSlot();
    untracked(() => {
      const now = this.shownTime(), was = this.shownBefore;
      this.shownBefore = now;
      if (!was || was === now) return;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      if (this.settleTimer) clearTimeout(this.settleTimer);
      startSceneDissolve(was, now, () => this.sceneSettled.set(true));
    });
  });
  private readonly gradeFx = afterRenderEffect(() => { this.activeMinutes(); this.shownTime(); this.sceneSettled(); this.sceneReady(); this.paintGrade(); });
  sceneSrc = computed(() => `/desk-scene-${this.activeTime()}.webp`);
  /** Pre-rendered looping wave animation (surf warped up the beach), one
   *  per time-of-day so it matches the active scene. Served from Azure Blob
   *  (like the videos) — each WebP is ~1 MB, too heavy for the deploy zip.
   *  Regenerate + re-upload via artifacts/make-beach-wave.py. See also
   *  landing.html .beach-wave. */
  waveSrc = computed(() =>
    `https://robbmorganmedia.blob.core.windows.net/media/beach-wave-${this.activeTime()}.webp`);

  /** False from the instant a time-of-day swap is requested until the new
   *  scene's crossfade has fully COMPLETED. The palm-breeze + wave layers
   *  are copies of the scene; if shown mid-crossfade they sit over a desk
   *  that's still a blend of old+new and show a seam. So we hide them the
   *  moment a swap starts (instantly, before the transition) and reveal
   *  them only once the new scene stands alone. */
  /** What the palm / patch layers are TEXTURED with: the scene image that is actually up (the active crossfade slot),
   *  not the one just asked for. So their pictures change at the very moment the scene's crossfade starts, with the
   *  new image already loaded, and cross-fade with it (styles.scss, "LANDING — one continuous motion"): the palms
   *  keep swaying straight through a change of time of day instead of vanishing and coming back. */
  /** The scene picture that is up (the active slot's). */
  private shownSrc = computed(() => { const s = this.activeSlot() === 'a' ? this.slotASrc() : this.slotBSrc(); return s.startsWith('/desk-scene-') ? s : this.sceneSrc(); });
  /** (desk-palms-<time>.webp: the scene WITH its palms. The background itself, desk-scene-<time>.webp, has the palm
   *  crowns and tall trunks painted out, baked in by artifacts/make-baked-scene.py; they are drawn by these layers.) */
  textureSrc = computed(() => this.shownSrc().replace('/desk-scene-', '/desk-palms-'));
  /** ... and the time of day of that image, for the layers' other pictures (palm plate, palm 3's textures, frond masks). */
  shownTime = computed(() => /desk-scene-(\w+)\.webp/.exec(this.shownSrc())?.[1] ?? this.activeTime());
  /** The time of day about to be shown: named to the layers that must get its pictures ready first (scene-fade.ts). */
  nextTime = signal('');
  sceneSettled = signal(true);
  private settleTimer?: number;
  /** Scene-image crossfade duration (must track .scene-image's transition
   *  in landing.scss) plus a small buffer, used to time the reveal. */
  private readonly crossfadeMs = 2500;   // (a fallback only: the dissolve itself says when it is over, see flipFx)

  /** The wave WebP loads from blob storage independently of the desk PNG,
   *  so gate it on its own load too — otherwise a swap can reveal the
   *  previous time-of-day's surf for a beat before the new one arrives. */
  waveReady = signal(false);
  /** The surf is played by <app-beach-wave> on one clock for every time of day (it keeps its place through a scene
   *  swap). False where the browser cannot do that, or a surf file could not be read: then the CSS image is used. */
  waveCanvas = signal(WAVE_CANVAS);

  /* ---------- Crossfade scene swap ----------
     Two stacked <img> elements. When sceneSrc() changes, the new
     src is loaded into the INACTIVE slot. On load, the slot is
     marked active — its opacity transitions from 0→1 while the
     previously-active slot transitions 1→0. Subsequent changes
     alternate between slots. */
  private readonly blankImg =
    'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  slotASrc = signal<string>('');
  slotBSrc = signal<string>('');
  activeSlot = signal<'a' | 'b'>('a');

  /** First-visit "you can play music" hint on the radio: the sound
   *  hotspot + dial glow pulse a few times. Once per session; skipped
   *  if music is already on; cancelled by clicking the radio. Styles
   *  live in styles.scss under "LANDING — radio hint". */
  radioHint = signal(false);
  private readonly radioHintKey = 'rm-radio-hint-shown';
  private radioHintTimers: number[] = [];

  private scheduleRadioHint(): void {
    if (typeof window === 'undefined') return;
    if (sessionStorage.getItem(this.radioHintKey)) return;
    let scheduled = false;
    effect(() => {
      // Wait for the desk image (and the veil fade) before pulsing.
      if (scheduled || !this.sceneReady()) return;
      scheduled = true;
      this.radioHintTimers.push(window.setTimeout(() => {
        if (this.audioPlaying()) return;
        sessionStorage.setItem(this.radioHintKey, '1');
        this.radioHint.set(true);
        // 3 pulses x 1.6s, matching the CSS animation.
        this.radioHintTimers.push(window.setTimeout(() => this.radioHint.set(false), 4800));
      }, 1200));
    });
    this.destroyRef.onDestroy(() => this.radioHintTimers.forEach(clearTimeout));
  }

  /** The power flickers (monitor, radio dial, room light, music, the photo) with a seen lightning bolt (weather.ts
   *  sends 'desk-lightning'), at random: once every 3 to 5 minutes (Robb), on the first seen bolt after the wait is up. */
  private readonly monitorFlicker = () => {
    const now = Date.now(), wait = () => POWER_FLICKER_EVERY[0] + Math.random() * (POWER_FLICKER_EVERY[1] - POWER_FLICKER_EVERY[0]);
    if (!nextPowerFlickerAt) { nextPowerFlickerAt = now + wait(); return; }
    if (now < nextPowerFlickerAt) return;
    nextPowerFlickerAt = now + wait();
    this.ambient.powerDip();                                           // (the radio cuts out and in with it)
    // (the photo in the frame sits above the room layers, so it is darkened here, in step with them)
    document.querySelector('app-landing .frame-photo')?.animate([0, 0.74, 0.74, 0.2, 0.7, 0.7, 0.1, 0.4, 0.04, 0.16, 0, 0].map((o, i) =>
      ({ filter: `brightness(${(1 - o * 0.9 * (({ night: 1, evening: 0.8, afternoon: 0.45, morning: 0.4 } as Record<string, number>)[this.shownTime()] ?? 0.6)).toFixed(3)})`, offset: [0, 0.02, 0.17, 0.2, 0.26, 0.44, 0.48, 0.57, 0.66, 0.74, 0.84, 1][i] })),
      { duration: 1000, delay: 70, easing: 'linear' });
    window.dispatchEvent(new CustomEvent('desk-power-flicker'));   // (the room's light goes with it: weather.ts .roomdark)
    // the power dips: off, a stutter back on, off again, then it comes back up
    // (the monitor's screen and the radio's dial light, together: they are on the same power)
    document.querySelectorAll('app-landing .monitor-blackout, app-landing .radio-blackout').forEach(el => el.animate([
      { opacity: 0, offset: 0 }, { opacity: 0.97, offset: 0.02 }, { opacity: 0.97, offset: 0.17 }, { opacity: 0.25, offset: 0.2 },
      { opacity: 0.93, offset: 0.26 }, { opacity: 0.93, offset: 0.44 }, { opacity: 0.12, offset: 0.48 }, { opacity: 0.5, offset: 0.57 },
      { opacity: 0.05, offset: 0.66 }, { opacity: 0.2, offset: 0.74 }, { opacity: 0, offset: 0.84 }, { opacity: 0, offset: 1 },
    ], { duration: 1000, delay: 70, easing: 'linear' }));
  };

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('desk-lightning', this.monitorFlicker);
      this.destroyRef.onDestroy(() => window.removeEventListener('desk-lightning', this.monitorFlicker));
    }
    // Keep the picker's picks across a page reload (sessionStorage).
    effect(() => {
      const picks = { weather: weatherPickState() ?? undefined, time: timePickState() ?? undefined, season: seasonPick() ?? undefined };
      try {
        if (picks.weather || picks.time || picks.season) sessionStorage.setItem(PICKS_KEY, JSON.stringify(picks));
        else sessionStorage.removeItem(PICKS_KEY);
      } catch { /* storage blocked: picks just don't survive a reload */ }
    });
    // New Year's: an open terminal closes when the countdown starts (it would cover it)
    effect(() => { if (this.monitorLocked()) untracked(() => this.terminalOpen.set(false)); });
    this.scheduleRadioHint();

    // Seed slot A with the initial scene; slot B gets a 1x1 blank
    // until it picks up its first real src on the first swap.
    this.slotASrc.set(this.sceneSrc());
    this.slotBSrc.set(this.blankImg);

    // Whenever sceneSrc() changes, route the new src into the
    // INACTIVE slot. The active slot stays put until the new one
    // finishes loading — then onSlotLoad swaps which one is active.
    //
    // Edge case: if the inactive slot already holds the target src
    // (browser cache + back-and-forth swaps), no (load) event fires,
    // so the swap has to happen here directly.
    // the weather that is drawn follows the picked / live weather once its pictures are ready
    effect(() => {
      const w = this.weather();
      untracked(() => { void this.preload(weatherAssets(this.shownTime(), w)).then(() => { if (this.weather() === w) this.shownWeather.set(w); }); });
    });
    effect(() => {
      const newSrc = this.sceneSrc();
      untracked(() => {
        const active = this.activeSlot();
        const activeSrc = active === 'a' ? this.slotASrc() : this.slotBSrc();
        if (newSrc === activeSrc) return;

        // NOTHING CHANGES ON SCREEN until the new time of day is ready in full (Robb, Dec 21: the visitor must not see
        // how it is made). Every picture the new time needs, for the weather that is up, is fetched and decoded first
        // (a few hundred ms from cache, longer the first time); the old scene stays as it is meanwhile. Only then
        // does the one crossfade start, with every layer already in hand.
        const tm = this.activeTime();
        // (the left surf's loop too: it comes from blob storage and is not an image the preloader can fetch)
        const surf = Promise.race([prepareSurf(tm), new Promise<void>(ok => setTimeout(ok, 6000))]);
        void Promise.all([this.preload([newSrc, ...sceneAssets(tm), ...weatherAssets(tm, this.weather())]), surf]).then(() => {
          if (this.sceneSrc() !== newSrc) return;
          // ... and the layers that hold their own picture of the scene (sky, ocean, surf) get the new time READY, out of
          // sight, before anything changes (scene-fade.ts): named here, awaited, then the one change starts.
          this.nextTime.set(tm);
          return layersReady(tm, 2500);
        }).then(() => {
          if (this.sceneSrc() !== newSrc) return;                    // a later pick won
          const active = this.activeSlot(), activeSrc = active === 'a' ? this.slotASrc() : this.slotBSrc();
          if (newSrc === activeSrc) return;
          this.sceneSettled.set(false);
          if (this.settleTimer) clearTimeout(this.settleTimer);

          const inactive: 'a' | 'b' = active === 'a' ? 'b' : 'a';
          const inactiveSrc = inactive === 'a' ? this.slotASrc() : this.slotBSrc();

          if (inactiveSrc === newSrc) {
            // Inactive slot already shows the target — just swap.
            this.activeSlot.set(inactive);
            this.scheduleSettle();
          } else if (inactive === 'a') {
            this.slotASrc.set(newSrc);
          } else {
            this.slotBSrc.set(newSrc);
          }
        });
      });
    });

    // Preload the time-of-day wave WebP and gate its visibility on the
    // load, so a scene swap never flashes the previous time's surf (the
    // WebP comes from blob storage and lags the desk PNG). waveReady drops
    // to false the moment the src changes and flips true when it's decoded.
    if (typeof Image !== 'undefined') {
      effect(() => {
        const src = this.waveSrc();
        if (this.waveCanvas()) { this.waveReady.set(true); return; }   // (the canvas surf loads its own files)
        this.waveReady.set(false);
        const img = new Image();
        img.onload = () => {
          if (this.waveSrc() === src) this.waveReady.set(true);
        };
        img.src = src;
      });
    }

    if (typeof window !== 'undefined') {
      // Monitor: resume the typewriter from where it left off last
      // time the desk was visible. On a fresh tab the service is
      // empty, so seed with the full codeSource so the first paint
      // doesn't start empty.
      this.codeBuffer.set(this.deskState.codeBuffer || this.codeSource);
      this.codeCursor = this.deskState.codeCursor;

      // Time-of-day refresh every minute
      const todId = window.setInterval(() => {
        this.liveMinutes.set(sanDiegoMinutes());
      }, 30_000);
      this.destroyRef.onDestroy(() => clearInterval(todId));

      // Monitor clock: 30s tick so a minute rollover lands within
      // half a minute. Cheap — single Date() construction + signal set.
      const clockId = window.setInterval(() => {
        this.clockTime.set(this.formatClock(new Date()));
      }, 30_000);
      this.destroyRef.onDestroy(() => clearInterval(clockId));
      const nyId = window.setInterval(() => {
        const d = new Date();
        // tick fast only around midnight on Dec 31 / Jan 1 (the countdown), else on the clock's cadence
        // (all of Jan 1 too, and the first tick of Jan 2, for monitorLocked)
        const near = (d.getMonth() === 11 && d.getDate() === 31 && d.getHours() === 23 && d.getMinutes() === 59) || (d.getMonth() === 0 && d.getDate() === 1) || this.monitorLocked();
        if (near || this.nyOn()) this.nyNow.set(d);
      }, 250);
      this.destroyRef.onDestroy(() => clearInterval(nyId));

      // Monitor typewriter — one char every codeTickMs, looping
      // through codeSource forever. Buffer trimmed so the rendered
      // <pre> doesn't grow without bound.
      const typeId = window.setInterval(() => this.tickTypewriter(), this.codeTickMs);
      this.destroyRef.onDestroy(() => {
        clearInterval(typeId);
        // Save state for the next visit.
        this.deskState.codeBuffer = this.codeBuffer();
        this.deskState.codeCursor = this.codeCursor;
      });

      // Notifications: honor a previously-scheduled fire time so the
      // 120-360s timer keeps ticking across desk ↔ content trips.
      // Falls back to the 15-30s "first" delay only when there's no
      // saved time (e.g. this is a fresh tab).
      const now = Date.now();
      if (this.deskState.nextNotificationAt !== undefined) {
        const remaining = this.deskState.nextNotificationAt - now;
        this.scheduleNotificationIn(remaining > 0 ? remaining : 0);
      } else {
        this.scheduleNextNotification(true);
      }
      this.destroyRef.onDestroy(() => {
        if (this.notificationTimeoutId !== undefined) {
          clearTimeout(this.notificationTimeoutId);
        }
        if (this.notificationSound) {
          this.notificationSound.pause();
          this.notificationSound.currentTime = 0;
        }
      });

      this.runPhoneApps();

      // Birds: restore per-bird state from service so a mid-flight
      // remount keeps the same formation visible.
      this.leaderActive.set(this.deskState.birdActives[0]);
      this.companionActive.set(this.deskState.birdActives[1]);
      this.companion2Active.set(this.deskState.birdActives[2]);
      this.leaderStart.set(this.deskState.birdStarts[0]);
      this.companionStart.set(this.deskState.birdStarts[1]);
      this.companion2Start.set(this.deskState.birdStarts[2]);

      const flightStartedAt = this.deskState.flightStartedAt;
      const nextFlightAt = this.deskState.nextFlightAt;
      if (flightStartedAt !== undefined
          && now - flightStartedAt < this.flightDurationMs) {
        // Resume mid-flight: negative animation-delay makes CSS
        // pick up at the position the bird was in when we left.
        const elapsed = now - flightStartedAt;
        this.birdAnimationDelay.set(`-${elapsed}ms`);
        this.flightInProgress = true;
        this.birdsFlying.set(true);
        this.birdsTimeoutId = window.setTimeout(() => this.endBirdFlight(), this.flightDurationMs - elapsed);
      } else if (nextFlightAt !== undefined && nextFlightAt > now) {
        // Still in the inter-flight wait — schedule for the remaining time.
        this.birdsTimeoutId = window.setTimeout(
          () => this.startBirdFlight(), nextFlightAt - now);
      } else {
        // Fresh start (no saved state OR everything's expired).
        this.startBirdFlight();
      }
      this.destroyRef.onDestroy(() => {
        if (this.birdsTimeoutId !== undefined) {
          clearTimeout(this.birdsTimeoutId);
        }
      });

      // Auto-start is disabled — visitors opt in by clicking the
      // sound hotspot on the radio. The service still persists state
      // across navigation + tab refresh once they enable it.
    }
  }

  /** Pick how many birds fly and where they start, then trigger the
   *  CSS animation. First flight is always all 3; subsequent flights
   *  pick a random 1/2/3-bird subset with randomized non-overlapping
   *  start positions. */
  private startBirdFlight(): void {
    this.birdAnimationDelay.set('0s');
    this.birdsFlying.set(false);

    // Decide active set
    const first = !this.deskState.firstFlightDone;
    let activeIndices: Set<number>;
    if (!this.deskState.firstFlightDone) {
      activeIndices = new Set([0, 1, 2]);
      this.deskState.firstFlightDone = true;
    } else {
      const count = 1 + Math.floor(Math.random() * 3); // 1, 2, or 3
      const indices = [0, 1, 2];
      // Fisher-Yates partial shuffle
      for (let i = indices.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [indices[i], indices[j]] = [indices[j], indices[i]];
      }
      activeIndices = new Set(indices.slice(0, count));
    }

    // Generate non-overlapping start positions for the active birds
    const positions = this.generateBirdStartPositions(activeIndices.size);

    const actives: [boolean, boolean, boolean] = [
      activeIndices.has(0),
      activeIndices.has(1),
      activeIndices.has(2),
    ];
    const starts = [
      this.leaderStart(),
      this.companionStart(),
      this.companion2Start(),
    ];
    let posIdx = 0;
    for (let i = 0; i < 3; i++) {
      if (actives[i]) {
        starts[i] = positions[posIdx++];
      }
    }

    this.leaderActive.set(actives[0]);
    this.companionActive.set(actives[1]);
    this.companion2Active.set(actives[2]);
    this.leaderStart.set(starts[0]);
    this.companionStart.set(starts[1]);
    this.companion2Start.set(starts[2]);

    // Persist for desk ↔ content round-trip
    this.deskState.birdActives = actives;
    this.deskState.birdStarts = [starts[0], starts[1], starts[2]];

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        this.flightInProgress = true;
        // (on the first load they are just coming into the desk's view, as they always did)
        const into = first ? 40_000 * BIRDS_BEFORE : 0;
        this.birdAnimationDelay.set(`-${into}ms`);
        this.birdsFlying.set(true);
        this.deskState.flightStartedAt = Date.now() - into;
        this.deskState.nextFlightAt = undefined;
        this.deskState.birds.set({ started: this.deskState.flightStartedAt, actives, starts: this.deskState.birdStarts });
        this.birdsTimeoutId = window.setTimeout(() => this.endBirdFlight(), this.flightDurationMs - into);
      });
    });
  }

  /** Returns `count` start positions (cqw, cqh) within
   *  x ∈ [101, 110] and y ∈ [30, 40], with min vertical separation
   *  of 2.5 cqh so the birds don't visually overlap. Falls back to
   *  evenly-spaced fixed values if 200 random tries can't find a fit. */
  private generateBirdStartPositions(count: number): Array<{ x: number; y: number }> {
    const positions: Array<{ x: number; y: number }> = [];
    let attempts = 0;
    while (positions.length < count && attempts < 200) {
      const x = 101 + Math.random() * 9;
      const y = 30 + Math.random() * 10;
      if (positions.every(p => Math.abs(p.y - y) > 2.5)) {
        positions.push({ x, y });
      }
      attempts++;
    }
    while (positions.length < count) {
      const i = positions.length;
      positions.push({ x: 101 + i * 3, y: 30 + i * 3.5 });
    }
    return positions;
  }

  /** The flight is over, by the clock (not by an animation's end: with the visitor in another room the desk is not drawn
   *  and its animations end nowhere). Inter-flight delay 30-120s, less the way they now come from further off. */
  private endBirdFlight(): void {
    if (!this.flightInProgress) return;
    this.deskState.birds.set(null);
    this.flightInProgress = false;
    this.birdsFlying.set(false);

    const delay = 10_000 + Math.random() * 90_000;
    this.deskState.flightStartedAt = undefined;
    this.deskState.nextFlightAt = Date.now() + delay;
    this.birdsTimeoutId = window.setTimeout(() => this.startBirdFlight(), delay);
  }

  /** Play the message-arrival chime. Lazy-creates the audio so it's
   *  only loaded if needed; volume tuned modest. Autoplay may be
   *  blocked on the very first scheduled fire if the user hasn't
   *  interacted with the page yet — falls silent in that case. */
  private playNotificationSound(): void {
    if (!inOffice()) return;      // (the phone lies on the desk: not heard from another room. Robb)
    if (typeof window === 'undefined') return;
    if (!this.notificationSound) {
      this.notificationSound = new Audio('/audio/message.mp3');
      this.notificationSound.preload = 'auto';
      this.notificationSound.volume = 0.55;
    }
    this.notificationSound.currentTime = 0;
    this.notificationSound.play().catch(() => { /* autoplay blocked */ });
  }

  private scheduleNextNotification(isFirst = false): void {
    // First notification 15-30s after page load; recurring every
    // 120-360s thereafter.
    const delay = isFirst
      ? 15_000 + Math.random() * 15_000
      : 120_000 + Math.random() * 240_000;
    this.scheduleNotificationIn(delay);
  }

  /** Schedule the next notification fire `delay` ms from now and
   *  persist the absolute target time so the timer survives a route
   *  round-trip back to the desk. */
  private scheduleNotificationIn(delay: number): void {
    this.deskState.nextNotificationAt = Date.now() + delay;
    this.notificationTimeoutId = window.setTimeout(() => {
      this.deskState.nextNotificationAt = undefined;
      this.notificationVisible.set(true);
      this.playNotificationSound();

      // 1s fade-in + 3s fully visible = 4s before triggering the
      // fade-out (which itself takes 1s per the CSS transition).
      this.notificationTimeoutId = window.setTimeout(() => {
        this.notificationVisible.set(false);
        this.scheduleNextNotification();
      }, 4000);
    }, delay);
  }

  /* ---------- phone apps ----------
     Every 20-30 s (random) the iPhone on the desk opens Life Clock, swipes on to TALC, then to Catch Fire, 9 s each, and
     closes (Robb, Dec 30 2026). Pictures: artifacts/make-phone-apps.py. It runs on its own clock, apart from the
     message banner, which is drawn on top. Where it is survives a trip to a content page. Dev only: ?phone runs it
     fast (opens after 3 s, 3 s each). */
  readonly phoneApps = ['life-clock', 'talc', 'catch-fire'];
  phoneOpen = signal(this.deskState.phoneApp !== undefined);
  phoneSlide = signal(this.deskState.phoneApp ?? 0);
  private phoneTimer?: number;
  private runPhoneApps(): void {
    const quick = isDevMode() && new URLSearchParams(location.search).has('phone');
    const pause = () => quick ? 3000 : 20_000 + Math.random() * 10_000, hold = quick ? 3000 : 9000;
    const wait = (ms: number) => {
      this.deskState.phoneAppAt = Date.now() + ms;
      this.phoneTimer = window.setTimeout(step, ms);
    };
    const step = () => {
      const next = this.phoneOpen() ? this.phoneSlide() + 1 : 0;
      const open = next < this.phoneApps.length;
      if (open) this.phoneSlide.set(next);
      else setTimeout(() => this.phoneSlide.set(0), 700);       // back to the first app, once it has shrunk out of sight
      this.phoneOpen.set(open);
      this.deskState.phoneApp = open ? next : undefined;
      wait(open ? hold : pause());
    };
    wait(this.deskState.phoneAppAt === undefined ? pause() : Math.max(0, this.deskState.phoneAppAt - Date.now()));
    this.destroyRef.onDestroy(() => clearTimeout(this.phoneTimer));
  }

  /** Toggle ambient playback via the root-scoped service so the
   *  state persists across route navigation and tab refresh. */
  toggleSound(): void {
    this.radioHint.set(false);
    this.ambient.toggle();
    this.analytics.track('sound_toggle', { playing: this.ambient.playing() });
  }

  /** Where a spot's label stands, in % of its button. */
  labelAt(spot: Spot): readonly [number, number] {
    if (!spot.at || !spot.shape) return [50, 50];
    const [l, t, w, h] = spot.shape.box;
    return [(spot.at[0] - l) / w * 100, (spot.at[1] - t) / h * 100];
  }

  /** Dynamic label for state-driven hotspots (currently just sound).
   *  For sound, the label shows the ACTION the click will perform —
   *  "OFF" when music is playing (click will pause), "ON" when
   *  paused (click will start). The pulsing glow already conveys
   *  current state. */
  labelFor(spot: Spot): string {
    if (spot.key === 'sound') return this.audioPlaying() ? 'OFF' : 'ON';
    return spot.label;
  }

  /* ---------- "NOT ME!" easter egg ----------
     Hover does NOT reveal the label (suppressed in CSS). A click
     flashes "NOT ME!" for 1.5s, then fades. */
  notMeRevealed = signal(false);
  private notMeTimeoutId?: number;

  private revealNotMe(): void {
    this.notMeRevealed.set(true);
    this.analytics.track('easter_egg_not_me');
    if (this.notMeTimeoutId !== undefined) {
      clearTimeout(this.notMeTimeoutId);
    }
    this.notMeTimeoutId = window.setTimeout(() => {
      this.notMeRevealed.set(false);
      this.notMeTimeoutId = undefined;
    }, 1500);
  }

  /** Called when each scene-image slot finishes loading. Marks the
   *  scene ready (first load) and promotes the slot to active only
   *  if it actually holds the current sceneSrc — otherwise the
   *  tiny seeded blankImg in the inactive slot could fire a load
   *  event after a route round-trip and steal active away from the
   *  real desk image, leaving the scene blank.
   *
   *  sceneReady is gated on the loaded src matching sceneSrc so the
   *  blank-image seed in the inactive slot doesn't instantly flip
   *  ready=true on mount and defeat the loading veil. */
  /** Fetch and decode every one of `urls` (each once per session); resolves when all are ready, or after 6 s at the
   *  latest (a picture that fails to load must not hold the scene up for ever). */
  private preload(urls: string[]): Promise<void> {
    if (typeof Image === 'undefined') return Promise.resolve();
    const all = Promise.all(urls.map(u => {
      let p = this.loaded.get(u);
      if (!p) {
        p = new Promise<void>(ok => { const im = new Image(); im.onload = () => { (im.decode ? im.decode() : Promise.resolve()).then(() => ok(), () => ok()); }; im.onerror = () => ok(); im.src = u; });
        this.loaded.set(u, p);
      }
      return p;
    })).then(() => undefined);
    return Promise.race([all, new Promise<void>(ok => setTimeout(ok, 6000))]);
  }
  private readonly loaded = new Map<string, Promise<void>>();

  onSlotLoad(slot: 'a' | 'b'): void {
    const slotSrc = slot === 'a' ? this.slotASrc() : this.slotBSrc();
    if (slotSrc !== this.sceneSrc()) return;
    // (the veil lifts when the palms' texture is in hand too: the background has no palm crowns of its own)
    // (palm 3's own two textures as well: in Safari they arrived after the veil had lifted, and for a moment the palm by
    //  the window post was a bare trunk with no crown)
    const tm = /desk-scene-(\w+)\.webp/.exec(slotSrc)?.[1];
    void this.preload([slotSrc.replace('/desk-scene-', '/desk-palms-'), ...(tm ? [`/palm-crowns-${tm}.webp`, `/palm3a-${tm}.webp`, `/palm3b-${tm}.webp`, `/sky-plane/fronds-${tm}.png`] : [])]).then(() => this.sceneReady.set(true));
    if (slot !== this.activeSlot()) {
      this.activeSlot.set(slot);
      // New scene just became active — the crossfade is now running. Reveal
      // the scene-copy layers only after it finishes (see scheduleSettle).
      this.scheduleSettle();
    }
  }

  /** Reveal the palm-breeze + wave layers once the scene-image crossfade
   *  has fully completed, so they never paint over a half-blended desk. */
  private scheduleSettle(): void {
    if (typeof window === 'undefined') return;
    if (this.settleTimer) clearTimeout(this.settleTimer);
    this.settleTimer = window.setTimeout(
      () => this.sceneSettled.set(true), this.crossfadeMs);
  }

  private tickTypewriter(): void {
    const ch = this.codeSource[this.codeCursor];
    this.codeBuffer.update(buf => {
      let next = buf + ch;
      if (next.length > this.codeMaxBuffer) {
        next = next.substring(next.length - this.codeMaxBuffer);
      }
      return next;
    });
    this.codeCursor = (this.codeCursor + 1) % this.codeSource.length;
  }

  /** Append ?debug=1 to the URL to make all overlays visible + show a
   *  mouse-coord readout and the polygon-capture panel. Gated on
   *  isDevMode() so the query param has no effect in production
   *  builds — the polygon-authoring UX is for local development only. */
  debug = signal(
    isDevMode()
      && typeof location !== 'undefined'
      && /[?&]debug(=|&|$)/.test(location.search)
  );

  mouseX = signal(0);
  mouseY = signal(0);

  /* ---------- Ambient JSB playback ----------
     State lives in AmbientAudioService (providedIn: 'root') so it
     survives route changes. The service mirrors playing to
     sessionStorage so a tab refresh tries to resume. */

  /* ---------- iPhone "New Message" overlay ----------
     Single pre-rendered notification image that fades in/out at
     random intervals over the iPhone screen. */
  notificationVisible = signal(false);
  private notificationTimeoutId?: number;
  private notificationSound?: HTMLAudioElement;

  /* ---------- Embedded monitor clock ----------
     Soft-white digital HH:MM clock painted over the lower portion
     of the monitor screen. The colon separator blinks via CSS;
     the hh/mm values refresh from this signal every 30s so a
     minute rollover always lands within half a minute. */
  clockTime = signal(this.formatClock(new Date()));
  /** New Year's (tag `new-year-countdown`): the clock counts down to the
   *  visitor's midnight, ticking every second; from midnight on Jan 1 it
   *  reads HAPPY <year>. null = the normal clock. */
  /** Halloween: the desk frame shows the recoloured photo (tag `halloween-photo`). */
  halloweenPhoto = computed(() => seasonalShown('halloween-photo'));
  private readonly nyOn = computed(() => seasonalShown('new-year-countdown'));
  private readonly nyNow = signal(new Date());
  /** When New Year's was picked in the scene picker (0 = no demo running). */
  private readonly nyDemoAt = signal(0);
  /** What the MONITOR shows at New Year's: a big countdown 10..0, then
   *  "Happy / New Year / <year>"; null = the normal session. ONLY for real:
   *  from 23:59:50 on Dec 31 (the visitor's local time), every year, the
   *  message holding for the first 2 minutes of Jan 1. Follows the real date,
   *  not the scene picker (only `mode: 'off'` on the tag disables it). */
  nyScreen = computed<{ n: number } | { year: number } | null>(() => {
    if ((SEASONAL['new-year-countdown'].mode as string) === 'off') return null;
    const d = this.nyNow();
    const demo = this.nyDemoAt();
    if (demo && seasonPick() === 'new-year') {
      // picker demo: 10..0 a second each, then the message for 20 s
      const t = Math.floor((d.getTime() - demo) / 1000);
      const year = d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear();
      if (t >= 0 && t <= 10) return { n: 10 - t };
      if (t > 10 && t <= 30) return { year };
    }
    if (d.getMonth() === 11 && d.getDate() === 31) {
      const left = Math.ceil((new Date(d.getFullYear() + 1, 0, 1).getTime() - d.getTime()) / 1000);
      if (left <= 10) return { n: Math.max(0, left) };
    }
    if (d.getMonth() === 0 && d.getDate() === 1 && d.getHours() === 0 && d.getMinutes() < 2) {
      // the first second of the year is the "0"; then the message
      if (d.getMinutes() === 0 && d.getSeconds() === 0) return { n: 0 };
      return { year: d.getFullYear() };
    }
    return null;
  });
  nyN = computed(() => { const v = this.nyScreen(); return v && 'n' in v ? v.n : null; });
  nyYear = computed(() => { const v = this.nyScreen(); return v && 'year' in v ? v.year : null; });
  nyClock = computed<string | null>(() => {
    if (!this.nyOn()) return null;
    const d = this.nyNow();
    if (d.getMonth() === 0 && d.getDate() === 1) return `HAPPY ${d.getFullYear()}`;
    const left = Math.max(0, Math.floor((new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - d.getTime()) / 1000));
    const p2 = (n: number) => String(n).padStart(2, '0');
    return `${p2(Math.floor(left / 3600))}:${p2(Math.floor(left / 60) % 60)}:${p2(left % 60)}`;
  });

  /** 24-hour HH:MM (military time). */
  private formatClock(_d: Date): { hh: string; mm: string } {
    // SAN DIEGO time, for every visitor (Robb, Dec 22 2026: "it's my office, my desk"): the same clock the scene's
    // light and the weather follow. It shows the real time there, also while the scene picker's slider is moved.
    const m = sanDiegoMinutes();
    return { hh: String(Math.floor(m / 60)).padStart(2, '0'), mm: String(m % 60).padStart(2, '0') };
  }

  /* ---------- Three birds flying right-to-left ----------
     First pass uses ALL three birds; subsequent passes (30-120s
     random delay) pick a random 1/2/3-bird subset and randomize
     each active bird's starting position so the formation differs
     each flight. Non-overlapping vertical spacing enforced via
     a min-separation guard in the position generator. */
  birdsFlying = signal(false);
  /** Inline animation-delay (negative ms) used when resuming a
   *  mid-flight pass after returning from a content page. */
  birdAnimationDelay = signal<string>('0s');
  /** Per-bird active flag (leader, companion, companion-2). */
  leaderActive = signal(true);
  companionActive = signal(true);
  companion2Active = signal(true);
  /** Per-bird randomized start position (cqw, cqh). */
  leaderStart = signal<{ x: number; y: number }>({ x: 100, y: 35 });
  companionStart = signal<{ x: number; y: number }>({ x: 101.2, y: 33.2 });
  companion2Start = signal<{ x: number; y: number }>({ x: 103, y: 31 });
  private readonly flightDurationMs = BIRDS_MS;
  /** A bird's path, start or end, carried on past the desk's edges (desk-state.service.ts). */
  birdAt(i: number, end: 0 | 1): { x: number; y: number } { return birdPath(i, [this.leaderStart(), this.companionStart(), this.companion2Start()][i])[end]; }
  private birdsTimeoutId?: number;
  /** Debounce so onBirdFlightEnd only schedules the next flight
   *  once, even when multiple birds fire animationend simultaneously. */
  private flightInProgress = false;

  /* ---------- Monitor "Claude Code session" overlay ----------
     Cycles through a fake Claude Code chat one char at a time. The
     source ends with an empty "> " prompt and starts with the next
     user-prompt text (no leading "> "), so when the cursor wraps
     back to 0 the boundary reads as a fresh user message — the
     loop is invisible. Everything in the monitor is blurred via
     CSS so the specific text isn't readable but the structure
     (prompts, tool uses, responses) reads clearly. */
  codeBuffer = signal<string>('');
  private codeCursor = 0;
  private readonly codeTickMs = 65;
  private readonly codeMaxBuffer = 3000;
  /* Source ends with "> " (space, no newline) so the loop boundary
     reads as a fresh user prompt on the same line as the waiting
     "> " marker. */
  private readonly codeSource = (`add a steam animation to the coffee mug

I'll add CSS-based steam wisps that rise and fade above the hotspot. Let me check the current scene structure first.

● Read(landing.html)
  Reading code/src/app/landing/landing.html...

● Read(styles.scss)
  Reading code/src/styles.scss...

I see where the break hotspot covers the mug. I'll add a container with eight puffs that rise via @keyframes and use negative animation-delays so the column never has gaps.

● Edit(landing.html)
  Adding .coffee-steam container with eight puff spans

● Edit(styles.scss)
  Defining puff-rise keyframes and per-puff offsets

● Bash(npm run build)
  ✓ Application bundle generated.

Build clean. Steam is in. Want to deploy?

> yes

● Bash(TERM=xterm ./deploy.sh)
  🔧 Building Angular app...
  📦 Zipping build output...
     → /tmp/robbmorgan-com.zip (96M)
  ⚙️  Ensuring SPA-fallback startup command...
     ✓ already set
  🚀 Deploying zip to Azure App Service...
     Polling status...
     Status: Build successful. Time: 0(s)
     Status: Site started successfully. Time: 63(s)
  ✅ Deployment complete!

Live at https://robbmorgan.com. Steam visible after cache refresh.

> can it look billowier?

Sure. I'll increase scale-X growth and add horizontal drift to each puff so they billow outward as they rise.

● Edit(styles.scss)
  Adjusting puff-rise keyframes for billow effect

● Bash(npm run build)
  ✓ Build complete.

> deploy

● Bash(TERM=xterm ./deploy.sh)
  ✅ Deployment complete!

> now add a typewriter to the monitor

I'll position a <pre> over the web-apps hotspot and feed it characters via a setInterval tick. Auto-scroll comes from a bottom-anchored flex container.

● Edit(landing.ts)
  Adding codeBuffer signal, codeSource string, tickTypewriter method

● Edit(landing.html)
  Adding .monitor-code overlay above the hotspot

● Edit(styles.scss)
  Positioning monitor-code over the web-apps bbox + clip-path

● Bash(npm run build)
  ✓ Application bundle generated.

The monitor should show a typing session now. Hot reload picks it up.

> deploy

● Bash(TERM=xterm ./deploy.sh)
  ✅ Deployment complete!

>
`).trim() + ' ';

  /* ---------- Debug hotspot edit panel ----------
     Clicking a hotspot in debug mode opens the edit panel for that
     spot instead of navigating. From there the user can Update
     (re-capture the polygon) or Delete (hide the spot from this
     session — the actual entry in spots[] still needs to be
     removed from code). */
  editingSpot = signal<Spot | null>(null);
  deletedSpotKeys = signal<ReadonlySet<SpotKey>>(new Set<SpotKey>());

  /** Spots filtered by the session's deletedSpotKeys — what the
   *  scene actually renders. */
  visibleSpots = computed<readonly Spot[]>(() => {
    const deleted = this.deletedSpotKeys();
    const lock = this.monitorLocked();
    return this.spots.filter(s => !s.phoneOnly && !deleted.has(s.key) && !(lock && MONITOR_SPOTS.has(s.key)));
  });

  /** New Year's: the monitor (screen + terminal) has no hotspots from the
   *  countdown (23:59:50 Dec 31) through the end of Jan 1, so the countdown
   *  and the Happy New Year screen can't be clicked away; normal on Jan 2.
   *  Real date only, like nyScreen; off with the countdown's `mode: 'off'`. */
  monitorLocked = computed(() => {
    if ((SEASONAL['new-year-countdown'].mode as string) === 'off') return false;
    if (this.nyScreen()) return true; // incl. the picker demo
    const d = this.nyNow();
    if (d.getMonth() === 0 && d.getDate() === 1) return true;
    return d.getMonth() === 11 && d.getDate() === 31 && d.getHours() === 23 && d.getMinutes() === 59 && d.getSeconds() >= 50;
  });

  /* ---------- Polygon capture (debug only) ---------- */
  captureState = signal<CaptureState>('idle');
  captureName = signal('');
  capturePoints = signal<CapturePoint[]>([]);

  /** Polygon points formatted for the live preview SVG (image-% units). */
  capturePointsForSvg = computed(() =>
    this.capturePoints().map(p => `${p.x},${p.y}`).join(' ')
  );

  /** Copy-pasteable summary of the captured polygon. */
  captureOutput = computed(() => {
    const pts = this.capturePoints();
    const name = (this.captureName().trim() || 'new-spot');
    if (pts.length === 0) return '';

    const fmt = (n: number) => (Math.round(n * 10) / 10).toFixed(1);
    const xs = pts.map(p => p.x);
    const ys = pts.map(p => p.y);
    const left = Math.min(...xs);
    const top = Math.min(...ys);
    const right = Math.max(...xs);
    const bottom = Math.max(...ys);
    const width = right - left;
    const height = bottom - top;

    return [
      `key:    ${name}`,
      `points: ${pts.length}`,
      ``,
      `Image-% corners:`,
      ...pts.map((p, i) => `  ${i + 1}. (${fmt(p.x)}, ${fmt(p.y)})`),
      ``,
      `Bbox:`,
      `  left:   ${fmt(left)}%`,
      `  top:    ${fmt(top)}%`,
      `  width:  ${fmt(width)}%`,
      `  height: ${fmt(height)}%`,
      ``,
      `Outline (% of the scene) — for spots[].shape:`,
      `  outline('${pts.map(p => `${fmt(p.x)},${fmt(p.y)}`).join(' ')}')`,
    ].join('\n');
  });

  /* Array order drives the mobile-nav stack order; desktop hotspots
     are positioned by clip-path coords so reordering is visual-only
     for mobile. */
  /** The palm crowns, cut into branches that move on their own. */
  readonly palmBranches = PALM_BRANCHES;
  /** The three tall trunks as bending stacks of segments, and how far each crown rides on its tip. */
  readonly palmTrunks = (['1', '2', '3'] as const).map(k => ({ key: k, ...PALM_TRUNKS[k], segs: TRUNKS_BUILT[k].segs }));
  readonly crownTx = CROWN_TX;
  readonly crownOrigin = CROWN_ORIGIN;
  readonly palmLightGroups = PALM_LIGHT_GROUPS;
  /** The painted clouds drift (sky-clouds/): by day and in the evening, in clear, rainy or windy weather. */
  // (morning and mid-day only: evening and night skies are cloud from edge to edge and every attempt to move them showed blocks; they need a painted sky)
  // MORNING only so far (Dec 20 2026): an empty sky with clouds painted by the shader (sky-clouds.ts PROC). The
  // photo-derived clouds of the other times were all rejected (cuts, repeats); each time of day is done one at a
  // time, with Robb's sign-off. Dev only: `?sky` also turns on the old mid-day attempt.
  /** The sprite sky (sky-sprites/): morning (signed off) and mid-day so far; one time of day at a time, each with Robb's sign-off. */
  spritesOn = computed(() => !this.debug() && (this.shownTime() === 'morning' || this.shownTime() === 'afternoon' || this.shownTime() === 'evening' || this.shownTime() === 'night') && (this.shownWeather() === 'clear' || this.shownWeather() === 'rain' || this.shownWeather() === 'wind'));
  private readonly devSky = (() => { if (isDevMode() && typeof location !== 'undefined') { const v = +(new URLSearchParams(location.search).get('clouds') ?? 0); if (v) { devDrift('morning', v); devDrift('afternoon', v); devDrift('evening', v); devDrift('night', v); } } })();
  // (all OFF again: Robb rejected the shader-painted clouds too, "look like SHIT". Real cloud images are needed. `?sky` in dev shows the attempts.)
  /** The sky layer is mounted for every time it knows; the weather only shows / hides it (a fade), it never unmounts it. */
  skyMounted = computed(() => !this.debug() && ['morning', 'afternoon', 'evening', 'night'].includes(this.shownTime()));
  cloudsOn = computed(() => !this.debug() && isDevMode() && /[?&]sky(&|=|$)/.test(location.search) && (this.shownTime() === 'morning' || this.shownTime() === 'afternoon') && (this.shownWeather() === 'clear' || this.shownWeather() === 'rain' || this.shownWeather() === 'wind'));
  /** Daytime storm: a colour-only copy of the frond covers goes ABOVE the
   *  storm layers, which otherwise leave the palms grey (landing.html). */
  greenPalms = computed(() => this.shownWeather() === 'storm' && (this.shownTime() === 'morning' || this.shownTime() === 'afternoon') && this.sceneSettled());
  /** Storm: black copies of the frond covers above the storm layers, turned up by each lightning flash (silhouettes). */
  silPalms = computed(() => this.shownWeather() === 'storm' && this.sceneSettled());
  /** By DAY the lightning does not black the palms out, it makes them GLOW a little (Robb): the same copies, white. */
  palmGlow = computed(() => this.shownTime() === 'morning' || this.shownTime() === 'afternoon');
  /** ...but only ON for the length of a flash (weather.ts says when: `desk-strike`): unseen the rest of the time, their
   *  ~80 masked, animated layers were nearly half of a storm's whole cost. Kept a moment longer than the flash, so a
   *  burst of strikes does not switch them on and off. syncGreenPalms puts them in step each time they come on. */
  silsOn = signal(false);
  private silsOff?: ReturnType<typeof setTimeout>;
  private readonly strikeOff = (() => {
    const on = (e: Event) => {
      clearTimeout(this.silsOff);
      this.silsOn.set(true);
      this.silsOff = setTimeout(() => this.silsOn.set(false), (e as CustomEvent<number>).detail + 1200);
    };
    if (typeof window === 'undefined') return;
    window.addEventListener('desk-strike', on);
    this.destroyRef.onDestroy(() => { clearTimeout(this.silsOff); window.removeEventListener('desk-strike', on); });
  })();
  private readonly injector = inject(Injector);
  /** The green copies are created long after the crowns, so their CSS
   *  animations would start from zero, out of step with the fronds under
   *  them (the same trap as the trunks after the night scene). Each one
   *  takes the start time of the matching animation on its cover. */
  private readonly syncGreenPalms = effect(() => {
    const green = this.greenPalms(), sil = this.silPalms() && this.silsOn();
    if (!green && !sil) return;
    afterNextRender(() => {
      // (everything is READ first and written at the end: setting one start time and then asking the next element for its
      //  animations had the browser restyle the page ~160 times over, a 100 ms stall at the start of a flash)
      const running = new Map<Element, CSSAnimation[]>(), moves: [CSSAnimation, CSSNumberish][] = [];
      for (const a of document.getAnimations() as CSSAnimation[]) {
        const e = a.effect as KeyframeEffect | null, el = e?.target;
        if (!el || !a.animationName || e.pseudoElement) continue;
        const l = running.get(el); if (l) l.push(a); else running.set(el, [a]);
      }
      const pair = (ref: Element, el: Element) => {
        const from = running.get(ref) ?? [];
        for (const a of running.get(el) ?? []) {
          const m = from.find(r => r.animationName === a.animationName);
          if (m && m.startTime !== null && a.startTime !== m.startTime) moves.push([a, m.startTime]);
        }
      };
      for (const g of Array.from(document.querySelectorAll('app-landing .palm-green, app-landing .palm-sil'))) {
        const cls = Array.from(g.classList).find(c => c.startsWith('palm-breeze-') && c !== 'palm-breeze-layer');
        // (the two small palms have no frond cover: their copies follow the crown layer itself)
        const ref = document.querySelector(`app-landing .palm-frond-cover.${cls}:not(.palm-green):not(.palm-sil)`) ?? document.querySelector(`app-landing .palm-breeze-layer.${cls}:not(.palm-green):not(.palm-sil)`);
        if (!ref) continue;
        pair(ref, g);
        const rb = ref.querySelectorAll(':scope > .branch');
        g.querySelectorAll(':scope > .branch').forEach((b, i) => rb[i] && pair(rb[i], b));
      }
      // (and the silhouette copies of the trunk segments, each with the segment it copies)
      const trunks = document.querySelectorAll('app-landing .palm-trunk:not(.palm-sil)');
      document.querySelectorAll('app-landing .palm-trunk.palm-sil').forEach((t, i) => trunks[i] && pair(trunks[i], t));
      for (const [a, at] of moves) a.startTime = at;
    }, { injector: this.injector });
  });

  readonly spots: readonly Spot[] = [
    {
      key: 'resume',
      label: 'Resume',
      at: [23.45, 81.1],
      route: '/resume',
      shape: outline('8.7,76.2 28.1,69.8 38.2,89.0 14.9,99.6'),
    },
    {
      // key stays 'web-apps' even though the route moved to /code: it's the
      // `spot` value on every historical hotspot_click event in App Insights
      // and the data-spot hook for four landing.scss rules. Renaming it would
      // split the analytics series for a cosmetic gain.
      key: 'web-apps',
      label: 'Code',
      route: '/code',
      // ONLY the screen (Robb), not the monitor round it
      shape: outline('34.8,15.5 63.7,15.4 63.7,45.6 35.1,46.0'),
    },
    {
      // The Claude Code input box at the bottom of the monitor screen. After
      // web-apps in the array so its button sits ABOVE the monitor's. No
      // route: opens the desk terminal (so no mobile-nav entry either).
      key: 'terminal',
      label: 'Terminal',
      shape: outline('42.03,39.2,0.3 62.95,39.2,0.3 62.95,44.5,0.3 42.03,44.5,0.3'),
    },
    {
      key: 'mobile-apps',
      label: 'Mobile Apps',
      route: '/mobile-apps',
      // the whole phone, buttons and lower edge too
      shape: outline('64.0,72.85 70.7,74.15 71.35,74.5 71.65,75.0 71.8,75.7 71.45,78.8 71.6,79.0 71.4,80.95 71.25,81.2 70.1,91.6 69.85,92.9 69.5,93.8 69.0,94.2 67.3,93.8 64.0,92.9 61.1,91.9 60.2,91.4 59.87,90.7 59.87,89.5 60.15,87.9 61.0,84.0 62.4,77.6 63.15,74.4 63.45,73.4'),
    },
    // (was the cactus on the desk; the desktop has the certificates on the office wall)
    { key: 'roots', label: 'Certs', route: '/certs', phoneOnly: true },
    {
      key: 'novels',
      label: 'Novels',
      at: [77, 60],         // on the middle book
      route: '/novels',                       // (the phones' card)
      look: { room: 'office', dir: 'e' },     // on the desk: turn round to the bookcase, where the novels stand (Robb)
      // the three books with their covers' edges and pages at the right
      shape: outline('71.9,46.5 87.9,49.35 87.9,49.8 87.45,50.7 87.4,53.85 87.65,53.95 87.65,54.6 87.9,54.9 87.4,56.4 87.4,59.0 87.75,59.1 87.8,59.8 87.4,61.2 87.4,63.8 87.75,63.85 87.8,64.6 86.15,71.2 66.1,66.5 66.1,62.3 66.35,61.2 67.0,61.0 66.85,58.9 67.1,56.1 67.7,55.6 67.6,54.2 67.7,50.5 68.05,50.0'),
    },
    {
      key: 'blog',
      label: 'Thoughts',
      // key stays 'blog' for analytics continuity — see the 'web-apps' note above.
      route: '/thoughts',
      // cover, spine, elastic, pages and back cover
      shape: outline('74.8,73.1 87.5,72.95 87.7,72.7 88.6,72.7 88.8,73.0 90.75,73.0 91.2,73.3 98.6,89.9 99.1,91.2 99.1,92.2 98.6,92.5 98.45,94.9 98.85,95.6 98.8,96.2 98.5,96.9 80.9,97.0 80.5,96.2 80.5,93.0 80.2,92.2 74.7,77.1 74.3,75.6 74.25,74.6 74.4,73.7'),
    },
    // (was the radio on the desk, whose dial still turns the music on and off; the desktop has the ukulele and, soon, the music room)
    { key: 'music', label: 'Music', route: '/music', phoneOnly: true },
    // (was the coffee mug on the desk; the desktop has the framed photos on the walls)
    { key: 'break', label: 'Take a Break', route: '/photos', phoneOnly: true },
    {
      key: 'desk',
      label: 'The Desk',
      route: '/the-desk',
      // Small spot on the desk surface itself — routes to the
      // behind-the-scenes story of how this site was built.
      shape: outline('34.6,47.8 41.7,47.5 41.9,55.9 34.6,56.2'),
    },
    {
      key: 'contact',
      label: 'Contact',
      route: '/contact',
      // the frame, not just the picture in it
      shape: outline('11.28,49.85 22.24,47.2 24.77,68.2 24.65,68.8 13.85,72.1 13.65,72.0'),
    },
    {
      key: 'rocket',
      label: 'GAME',
      route: '/rocket',
      // The keyboard (it was the monitor's clock): the web port of the Rocket: Asteroid Hunter arcade game.
      shape: outline('34.1,64.4,0.3 37.7,64.2 38.0,64.0 42.2,63.95 45.3,63.85 48.9,63.6 53.4,63.5 54.8,63.4 57.6,63.4,0.3 58.1,64.3 59.65,71.2 59.55,73.1,0.2 49.9,73.85 34.6,74.3 34.05,73.9'),
    },
    {
      key: 'not-me',
      label: 'NOT ME!',
      // Easter egg — no route. On hover, no label appears. On click,
      // the label briefly reveals "NOT ME!" before fading. Behavior
      // wired in onSpotClick + .show-label CSS hook.
      shape: outline('57.0,47.3 64.0,47.0 64.3,55.4 57.1,55.8'),
    },
    {
      key: 'sound',
      label: 'OFF',
      // No route — clicking toggles ambient JSB playback. The whole
      // dial, its ring too.
      // Label is rendered dynamically (OFF / ON) via labelFor().
      shape: outline(circle(26.96, 51.27, 1.86)),
    },
  ];

  /* ---------- Desk terminal ----------
     Opened by the monitor's input-box hotspot, or by just starting to type
     on the desk (the first key is carried into the prompt). */
  terminalOpen = signal(false);
  terminalInitial = signal('');

  openTerminal(via: 'hotspot' | 'typing', initial = ''): void {
    if (this.terminalOpen()) return;
    this.terminalInitial.set(initial);
    this.terminalOpen.set(true);
    this.analytics.track('terminal_open', { via });
  }

  closeTerminal(): void {
    this.terminalOpen.set(false);
  }

  onTerminalGo(route: string): void {
    this.terminalOpen.set(false);
    this.open(route);
  }

  onTerminalTime(t: TimeOfDay): void {
    this.pickerSelection.set(sceneMid(t));
    this.analytics.track('time_of_day_set', { time: t, via: 'terminal' });
  }

  /** Type-to-open: a plain printable key on the desk opens the terminal. */
  onDocKey(ev: KeyboardEvent): void {
    if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.isComposing) return;
    if (this.monitorLocked() && !this.terminalOpen()) return;
    if (this.terminalOpen()) {
      // Keys typed in the instant before the terminal has mounted would be
      // lost: buffer them into the initial text it reads when it focuses.
      if (ev.key.length === 1 && !document.querySelector('app-desk-terminal input')) {
        ev.preventDefault();
        this.terminalInitial.update(s => s + ev.key);
      }
      return;
    }
    if (this.pickerOpen() && ev.key === 'Escape') { this.closePicker(); return; }
    if (this.pickerOpen() || this.debug() || this.opening() || !atDesk() || mapOpen()) return;
    if (ev.key.length !== 1 || ev.key === ' ') return;
    const t = ev.target as HTMLElement | null;
    if (t?.closest('input, textarea, select, [contenteditable]')) return;
    if (!document.querySelector('.scene')?.getClientRects().length) return; // mobile card layout
    ev.preventDefault();
    this.openTerminal('typing', ev.key);
  }

  open(route: string): void {
    if (this.opening()) return;
    this.opening.set(true);
    const reduced = typeof matchMedia === 'function'
      && matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Short fade-out before the route swap. Long enough for the scene's
    // opacity transition to be perceptible, short enough not to feel
    // like overhead on every click.
    const delay = reduced ? 0 : 230;
    setTimeout(() => this.router.navigateByUrl(route), delay);
  }

  /** Hotspot click router: navigate for routed spots, toggle the
   *  radio for the dial. In debug mode, never navigates —
   *  opens the edit panel for the clicked spot instead (so the
   *  developer can re-capture or hide the hotspot). */
  onSpotClick(spot: Spot): void {
    if (this.debug()) {
      // While the user is mid-capture, swallow hotspot clicks so the
      // corner-placement click on the scene takes effect instead.
      if (this.captureState() === 'capturing') return;
      this.editingSpot.set(spot);
      return;
    }
    this.analytics.track('hotspot_click', { spot: spot.key });
    if (spot.key === 'sound') {
      this.toggleSound();
      return;
    }
    if (spot.key === 'terminal') {
      this.openTerminal('hotspot');
      return;
    }
    if (spot.key === 'not-me') {
      this.revealNotMe();
      return;
    }
    if (spot.look) { void this.rooms()?.jump(spot.look); return; }
    if (spot.route) this.open(spot.route);
  }

  /** "Update" from the edit panel — hides the spot for the session
   *  and kicks the capture flow off with the spot's key pre-filled
   *  so the developer can recapture the polygon. */
  startUpdateEdit(): void {
    const spot = this.editingSpot();
    if (!spot) return;
    this.deletedSpotKeys.update(s => new Set([...s, spot.key]));
    this.captureName.set(spot.key);
    this.capturePoints.set([]);
    this.captureState.set('naming');
    this.editingSpot.set(null);
  }

  /** "Delete" from the edit panel — hides the spot for the session.
   *  The entry in spots[] still needs to be removed from code. */
  deleteEditingSpot(): void {
    const spot = this.editingSpot();
    if (!spot) return;
    this.deletedSpotKeys.update(s => new Set([...s, spot.key]));
    this.editingSpot.set(null);
  }

  cancelEditSpot(): void {
    this.editingSpot.set(null);
  }

  /** The slider is being dragged: the scene follows at once. */
  setTimeMinutes(min: number): void {
    this.pickerSelection.set(Math.max(0, Math.min(1440, min)));
  }
  /** ... and has been let go: one event per move, not one per step. */
  commitTime(): void {
    this.analytics.track('time_of_day_set', { time: this.activeTime(), at: this.timeLabel().slice(0, 5), via: 'picker' });
  }

  /** Mobile tap-to-cycle: advances activeTime through the four scenes
   *  in timeOptions order, wrapping at the end. Starts from whatever
   *  the current activeTime is (local-time variant or last-picked). */
  cycleScene(): void {
    const current = this.activeTime();
    const idx = this.timeOptions.findIndex(o => o.value === current);
    const next = this.timeOptions[(idx + 1) % this.timeOptions.length].value;
    this.pickerSelection.set(sceneMid(next));
    this.analytics.track('time_of_day_set', { time: next, via: 'mobile_cycle' });
  }

  openPicker(): void {
    this.pickerOpen.set(true);
    this.analytics.track('scene_open', { at: atDesk() ? 'desk' : 'room' });
  }

  /** Close the panel. The picks STAY (until "Back to live"). */
  closePicker(): void {
    this.pickerOpen.set(false);
  }

  onSceneMouseMove(ev: MouseEvent): void {
    if (!this.debug()) return;
    const el = ev.currentTarget as HTMLElement;
    const rect = el.getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / rect.width) * 100;
    const y = ((ev.clientY - rect.top) / rect.height) * 100;
    this.mouseX.set(Math.round(x * 10) / 10);
    this.mouseY.set(Math.round(y * 10) / 10);
  }

  onSceneClick(ev: MouseEvent): void {
    if (this.captureState() !== 'capturing') return;
    const el = ev.currentTarget as HTMLElement;
    const rect = el.getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / rect.width) * 100;
    const y = ((ev.clientY - rect.top) / rect.height) * 100;
    this.capturePoints.update(pts => [...pts, {
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
    }]);
  }

  startCapture(): void {
    this.captureState.set('naming');
    this.captureName.set('');
    this.capturePoints.set([]);
  }

  beginCapturing(): void {
    if (!this.captureName().trim()) return;
    this.captureState.set('capturing');
    this.capturePoints.set([]);
  }

  stopCapture(): void {
    if (this.capturePoints().length < 3) return;
    this.captureState.set('done');
  }

  undoLastPoint(): void {
    this.capturePoints.update(pts => pts.slice(0, -1));
  }

  resetCapture(): void {
    this.captureState.set('idle');
    this.captureName.set('');
    this.capturePoints.set([]);
  }

  async copyOutput(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.captureOutput());
    } catch {
      /* clipboard may be unavailable; output is also visible in the panel. */
    }
  }
}
