import { isDevMode, untracked,
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, effect,
  inject, input, signal, viewChild,
} from '@angular/core';

/**
 * Weather on the window (landing). Everything is masked to the window GLASS
 * (public/glass/mask-<time>.png from artifacts/make-glass-masks.py): the
 * monitor, frames, books, mug and radio are in front; it shows faintly behind
 * the sheer curtain.
 *
 *  rain / storm  the outside goes grey and soft through wet glass
 *                (backdrop-filter), distant rain falls, and drops bead on the
 *                glass, grow, and run down it leaving a trail (canvas).
 *                storm = heavier, slanted left -> right with the wind; the
 *                drops on the glass are blown sideways as they run.
 *  fog           a marine layer: drifting bands of haze low over the ocean,
 *                the view washed out and soft.
 *  wind          (and storm) the palms sway harder: landing toggles
 *                .scene.windy, which scales the palm-breeze sway.
 *
 * Coordinates: the canvas is drawn in scene px (1670 x 941).
 */

export type Weather = 'clear' | 'rain' | 'storm' | 'fog' | 'wind';

interface Drop { x: number; y: number; r: number; vy: number; sliding: boolean; wob: number; lastTrail: number; bottom: number; }
interface Dot { x: number; y: number; r: number; }
/** The wet streak a running drop leaves behind: one segment per frame, fading out. */
interface Trail { x1: number; y1: number; x2: number; y2: number; w: number; age: number; }
interface Streak { x: number; y: number; len: number; v: number; a: number; }

/** Where the glass is (scene px), for spawning: [x0, y0, x1, y1]. */
const PANES: [number, number, number, number][] = [
  [255, 0, 521, 358],      // left window, right of the curtain, down to the radio
  [509, 300, 521, 500],    // the strip of glass right of the radio, down to the desk
  [570, 0, 1085, 120],     // middle window, above the monitor
  [1085, 0, 1378, 507],    // middle window, right of the monitor
  [1420, 0, 1670, 507],    // right window
];
const W = 1670, H = 941;
/** How far down the window glass goes, scene px (the glass masks end at y 508): the rain's canvas and wet layer stop here. */
const GLASS_H = 510;
const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

/** STORM LIGHTNING, Robb's timetable (Dec 21 2026; ms; all module scope, so a round trip to another page keeps it):
 *   - a BACKGROUND strike (no bolt: the clouds light up) every 8-12 s,
 *   - a FOREGROUND strike (a bolt you see) every 11-14 s,
 *   - a MULTI-STRIKE of 3-6 strikes, background and foreground mixed, every 23-41 s.
 *  A multi-strike never overlaps a single strike: if one is flashing when it falls due, it waits until 3 s after that
 *  strike ends. Single strikes that fall due during a multi-strike wait until it is over. */
const BG_EVERY: [number, number] = [8000, 12_000];
const FG_EVERY: [number, number] = [11_000, 14_000];
const MULTI_EVERY: [number, number] = [23_000, 41_000];
const MULTI_COUNT: [number, number] = [3, 6];
const MULTI_GAP: [number, number] = [260, 620];          // between the strikes of one multi-strike
const SINGLE_LEN = 900;                                   // a single strike is over within this (its flash runs 520-820 ms)
const AFTER_SINGLE = 3000;                                // a multi-strike waits this long after a single one
let nextBgAt = 0, nextFgAt = 0, nextMultiAt = 0, busyUntil = 0;
/** Where a bolt can be seen: over the bay in the left window, in the strip
 *  of sky above the monitor (it comes down behind it), or over the open sea
 *  right of the palms. Never across the palms: the bolt is drawn in front. */
type BoltZone = 'left' | 'mid' | 'right';
const BOLT_ZONES: Record<BoltZone, { x: [number, number]; land: (x: number) => number }> = {
  left: { x: [345, 505], land: x => (x < 420 ? rand(140, 165) : rand(196, 210)) },
  mid: { x: [610, 1030], land: () => rand(108, 121) },      // ends at the monitor's top edge (y 124): it comes down BEHIND the monitor, never across it
  right: { x: [1486, 1640], land: () => rand(238, 254) },
};

/** A distant bolt in the left window (scene px): from the cloud base down to
 *  the ridge (x < 420) or the sea horizon, jagged, with one or two forks. */
function boltPaths(zone: BoltZone = 'left'): { x: number; paths: string[] } {
  const z = BOLT_ZONES[zone];
  const x1 = rand(...z.x);
  const y1 = z.land(x1);
  // NEVER a straight line down (Robb): it always leans (the top is well off
  // to one side of where it lands) and the channel is broken up by midpoint
  // displacement: big kinks first, smaller ones on each piece
  const lean = (Math.random() < 0.5 ? -1 : 1) * rand(30, 75);
  const x0 = Math.max(z.x[0] - 13, Math.min(z.x[1] + 7, x1 + lean)), y0 = rand(-6, 24);
  const jag = (a: [number, number], b: [number, number], depth: number, rough: number): [number, number][] => {
    if (!depth) return [a];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    const off = (Math.random() < 0.5 ? -1 : 1) * rand(0.35, 1) * rough * len;
    const m: [number, number] = [(a[0] + b[0]) / 2 - dy / len * off, (a[1] + b[1]) / 2 + dx / len * off];
    return [...jag(a, m, depth - 1, rough), ...jag(m, b, depth - 1, rough)];
  };
  const line = (ps: [number, number][]) => 'M' + ps.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L');
  const end: [number, number] = [x1, y1];
  const pts = [...jag([x0, y0], end, 4, 0.2), end];
  const paths = [line(pts)];
  for (let f = 0, forks = Math.random() < 0.5 ? 2 : 1; f < forks; f++) {
    const from = pts[Math.floor(rand(3, 11))];
    const dir = Math.random() < 0.5 ? -1 : 1, len = rand(24, 50);
    const to: [number, number] = [from[0] + dir * len * rand(0.5, 0.9), from[1] + len * rand(0.6, 1)];
    paths.push(line([...jag(from, to, 3, 0.24), to]));
  }
  return { x: x1, paths };
}

/** Where a bolt can run ACROSS the clouds (scene px: x range, y range):
 *  the sky of the left window above the ridge, the strip above the monitor,
 *  the open sky right of the palms. */
const CRAWL_ZONES: Record<BoltZone, { x: [number, number]; y: [number, number] }> = {
  left: { x: [326, 556], y: [8, 96] },
  mid: { x: [596, 1036], y: [6, 104] },
  right: { x: [1474, 1662], y: [8, 150] },
};

/** Cloud-to-cloud lightning (Robb: "across the clouds like it does in real
 *  life"): a long jagged channel running sideways through the cloud deck,
 *  wandering up and down a little, with short branches off it. Never level
 *  and never straight, for the same reason the ground strikes never fall
 *  straight down. */
function crawlPaths(zone: BoltZone): { x: number; y: number; paths: string[] } {
  const z = CRAWL_ZONES[zone];
  const span = Math.min(z.x[1] - z.x[0], rand(150, 400));
  const xa = rand(z.x[0], z.x[1] - span), xb = xa + span;
  const ya = rand(z.y[0], z.y[1]), yb = Math.max(z.y[0], Math.min(z.y[1], ya + (Math.random() < 0.5 ? -1 : 1) * rand(14, 46)));
  const [from, to]: [number, number][] = Math.random() < 0.5 ? [[xa, ya], [xb, yb]] : [[xb, yb], [xa, ya]];
  const jag = (a: [number, number], b: [number, number], depth: number, rough: number): [number, number][] => {
    if (!depth) return [a];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    const off = (Math.random() < 0.5 ? -1 : 1) * rand(0.35, 1) * rough * len;
    const m: [number, number] = [(a[0] + b[0]) / 2 - dy / len * off, (a[1] + b[1]) / 2 + dx / len * off];
    return [...jag(a, m, depth - 1, rough), ...jag(m, b, depth - 1, rough)];
  };
  const line = (ps: [number, number][]) => 'M' + ps.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L');
  const pts = [...jag(from, to, 5, 0.17), to];
  const paths = [line(pts)];
  for (let f = 0, forks = 2 + Math.floor(rand(0, 3)); f < forks; f++) {
    const o = pts[Math.floor(rand(3, pts.length - 3))];
    const len = rand(18, 52), dir = Math.random() < 0.5 ? -1 : 1;
    const e: [number, number] = [o[0] + dir * len * rand(0.4, 1), o[1] + (Math.random() < 0.7 ? 1 : -1) * len * rand(0.3, 0.8)];
    paths.push(line([...jag(o, e, 3, 0.25), e]));
  }
  return { x: (xa + xb) / 2, y: (ya + yb) / 2, paths };
}

import { armThunder, setRain, setWind, thunder } from './thunder';
import { onTick, steady } from '../scene-clock';

@Component({
  selector: 'app-weather',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.storm-leaving]': 'stormMounted() && kind() !== "storm"', '[class.rain-leaving]': 'rainMounted() && kind() !== "rain"', '[attr.data-wx]': 'kind()', '[attr.data-time]': 'time()', '[attr.data-part]': 'part()' },
  template: `
    <!-- fog seen THROUGH the sheer curtain (fabric untouched): baked per scene -->
    <div class="curtain-fog" aria-hidden="true"></div>
    <!-- rain at night: the moon is behind thick cloud (sky-sprites dims it to
         a glow), so its glittering path on the water goes: the storm's
         darken clamp, on the water only. Under the wet glass. -->
    @if (part() === 'outside' && rainMounted()) { <div class="moonless sea" aria-hidden="true"></div> }
    <div class="wx" aria-hidden="true">
      <div class="wet"></div>
      <div class="fog">
        <i class="haze"></i>
        <i class="band b1"></i><i class="band b2"></i><i class="band b3"></i><i class="band b4"></i>
        <!-- left window: a bank resting on the ridge, and the marine layer
             along the shore -->
        <i class="band ridge"></i><i class="band ridge r2"></i><i class="band shore"></i><i class="band shore s2"></i>
      </div>
      <canvas #c></canvas>
    </div>
    <!-- storm: lightning. Out in the world (behind the gull and the drops),
         seen through the glass and, dimmer, the curtain. Two light layers
         (a soft glow + a dodge that lifts the clouds far more than the dark
         palms, so they stay silhouettes) and, some of the time, a distant
         bolt over the bay. -->
    @if (part() === 'outside' && stormMounted()) {
      <!-- the storm sky, whatever the hour: the SKY drained to grey (.desat;
           the land and sea keep their colour) and the view dimmed (.stormsky: a multiply layer, so the bright
           sky darkens far more than the dark palms in front of it), with two
           decks of dark cloud drifting left -> right across the sky -->
      <div class="moonless" aria-hidden="true"></div>
      <!-- evening: a BASIC DARK storm sky (Robb, Dec 21). The sunset is still in the picture under the storm (a bright
           band along the horizon, a glow up the sky); a darken layer clamps the sky to an even dark grey, a touch
           lighter low down, and lets everything darker (palms, frames, land) through. Evening only. -->
      <div class="darksky" aria-hidden="true"></div>
      <div class="desat" aria-hidden="true"></div>
      <div class="skylift" aria-hidden="true"></div>
      <!-- the far shore lost in rain: mist over the ridge, the town and the
           curve of the beach in the left window, thickest furthest away -->
      <div class="shore-mist" aria-hidden="true"><i class="m1"></i><i class="m2"></i></div>
      <!-- ... and BEHIND THE SHEER CURTAIN the ridge's outline is lost altogether (Robb, Dec 21: not that defined): a band of
           the storm sky's own grey over where the hill meets the sky there, melting away above and below. The curtain
           only (the wet mask minus the open glass). Not at night. -->
      <div class="curtain-haze" aria-hidden="true"></div>
      <div class="desat-all" aria-hidden="true"></div>
      <div class="hue" aria-hidden="true"></div>
      <!-- and the ROOM: with that sky outside, less light comes in, so the
           desk side loses some brightness too (and, in the evening, most of
           its sunset orange). Everything that is NOT glass. -->
      <div class="room room-desat" aria-hidden="true"></div>
      <div class="room room-dim" aria-hidden="true"></div>
      <!-- THE ROOM'S LIGHT FLICKERS with the monitor and the radio when the power dips (Robb): the whole office, not
           the view outside, goes dark and comes back. Unseen until landing.ts sends 'desk-power-flicker'. -->
      <div class="room roomdark" #roomdark aria-hidden="true"></div>
      <div class="stormsky" aria-hidden="true"><i class="cl c1"></i><i class="cl c2"></i></div>
      <div class="flash glow" #glow [style.--fx]="strike().x + '%'" [style.--fy]="strike().y + '%'" aria-hidden="true"></div>
      <div class="flash dodge" #dodge [style.--fx]="strike().x + '%'" [style.--fy]="strike().y + '%'" aria-hidden="true"></div>
      <!-- and the flash falls on the world below: palms, hills and water
           show for a moment (mostly noticed at night, when they are black) -->
      <div class="flash lit" #lit aria-hidden="true"></div>
      <!-- ... and for that instant the world is SEEN: everything behind the
           glass, as it is at that moment (palms mid-sway, the surf), turned
           up several times over, the way a strike shows a whole landscape at
           night. Then the room: the flash comes in through the window. Both
           exist only while a strike is on (backdrop filters are not free). -->
      @if (flashing()) {
        <div class="flash reveal" #reveal aria-hidden="true"></div>
        <div class="room roomlit" #roomlit aria-hidden="true"></div>
        <!-- HIGHLIGHTS in the office from a bolt you can SEE (Robb; most from the close ones): a cool light dodged
             over the room, so what already catches light there (edges, the desk top, the curtain, glass and metal)
             flares for the flash while the dark stays dark. Strongest by the window, falling off down the desk. -->
        <div class="room roomhi" #roomhi aria-hidden="true"></div>
        <!-- ... and a RIM of light along the top of everything that stands in front of the window (Robb: the cup, the
             books, the plant, the radio): glass/rim.png, from artifacts/make-room-rim.py. -->
        <div class="roomrim" #roomrim aria-hidden="true"></div>
      }
      <svg class="bolt" #bolt viewBox="0 0 1670 941" preserveAspectRatio="none" aria-hidden="true">
        @for (d of strike().bolt; track $index) {
          <path [attr.d]="d" [attr.stroke-width]="$first ? 1.5 : 0.8" [attr.opacity]="$first ? 1 : 0.7" />
        }
      </svg>
    }
  `,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; display: block; }
    .curtain-fog {
      position: absolute; left: 0; top: 0;
      width: calc(330 / 1670 * 100%); height: calc(420 / 941 * 100%);
      background: url(/glass/curtain-fog-afternoon.webp) 0 0 / 100% 100% no-repeat;
      opacity: 0; transition: opacity 1.2s ease;
    }
    :host([data-time='morning']) .curtain-fog { background-image: url(/glass/curtain-fog-morning.webp); }
    :host([data-time='evening']) .curtain-fog { background-image: url(/glass/curtain-fog-evening.webp); }
    :host([data-time='night']) .curtain-fog { background-image: url(/glass/curtain-fog-night.webp); }
    :host([data-part='outside'][data-wx='fog']) .curtain-fog { opacity: 1; }
    /* rain / storm: the same softened view through the fabric, just less of it */

    /* the window glass, per scene (artifacts/make-glass-masks.py) */
    .wx {
      position: absolute; inset: 0;
      --glass: url(/glass/mask-afternoon.png);
      -webkit-mask: var(--glass) 0 0 / 100% 100% no-repeat;
      mask: var(--glass) 0 0 / 100% 100% no-repeat;
    }
    :host([data-time='morning']) .wx { --glass: url(/glass/mask-afternoon.png); }
    :host([data-time='evening']) .wx { --glass: url(/glass/mask-afternoon.png); }
    :host([data-time='night']) .wx { --glass: url(/glass/mask-afternoon.png); }
    /* the fog layer: through the sheer curtain too */
    :host([data-part='outside']) .wx { --glass: url(/glass/fog-afternoon.png); }
    :host([data-part='outside'][data-time='morning']) .wx { --glass: url(/glass/fog-afternoon.png); }
    :host([data-part='outside'][data-time='evening']) .wx { --glass: url(/glass/fog-afternoon.png); }
    :host([data-part='outside'][data-time='night']) .wx { --glass: url(/glass/fog-afternoon.png); }
    /* rain / storm overcast: also greys the view through the whole curtain */
    :host([data-part='outside']:is([data-wx='rain'], [data-wx='storm'])) .wx { --glass: url(/glass/wet-afternoon.png); }
    :host([data-part='outside']:is([data-wx='rain'], [data-wx='storm'])[data-time='morning']) .wx { --glass: url(/glass/wet-afternoon.png); }
    :host([data-part='outside']:is([data-wx='rain'], [data-wx='storm'])[data-time='evening']) .wx { --glass: url(/glass/wet-afternoon.png); }
    :host([data-part='outside']:is([data-wx='rain'], [data-wx='storm'])[data-time='night']) .wx { --glass: url(/glass/wet-afternoon.png); }
    .wx > * { position: absolute; inset: 0; opacity: 0; transition: opacity 1.2s ease; }
    canvas { width: 100%; height: 100%; }
    /* THE RAIN'S TWO BIG LAYERS COVER THE GLASS ONLY, not the whole scene: the window ends at y 508 of 941, so the
       drops' canvas and the wet-glass blur are the top 54.2% of the view (they were full height: nearly half of every
       frame's drawing and blurring was spent on the desk, where the mask then threw it away). Fewer pixels to draw
       and to blur on every frame, which matters most in Safari. */
    .wx > canvas, .wx > .wet { bottom: auto; height: ${GLASS_H / H * 100}%; }

    /* --- rain: wet glass, grey sky --- */
    .wet {
      --tint: 92, 102, 112;
      /* low grey overcast: heaviest in the sky, lighter over the water */
      /* (the stops are for the glass-high layer: the same colours at the same heights of the scene as before) */
      background: linear-gradient(to bottom, rgba(var(--tint), 0.62) 0%, rgba(var(--tint), 0.5) 36.9%,
        rgba(var(--tint), 0.32) 73.8%, rgba(var(--tint), 0.306) 100%);
      -webkit-backdrop-filter: blur(1.6px) saturate(0.35) brightness(0.78) contrast(0.85);
      backdrop-filter: blur(1.6px) saturate(0.35) brightness(0.78) contrast(0.85);
    }
    :host([data-time='evening']) .wet { --tint: 88, 78, 84; }
    :host([data-time='night']) .wet { --tint: 12, 16, 26; }
    :host([data-wx='rain']) .wet, :host([data-wx='rain']) canvas { opacity: 1; }
    /* RAIN (Robb): the clear scene with its clouds taken out (sky-sprites,
       overcast) under one greyish hue over everything outside, the same
       strength top to bottom: greyish white in the morning, greyish blue at
       mid-day, greyish orange in the evening, blackish at night. */
    :host([data-wx='rain']) .wet { --tint: 132, 150, 172; background: rgba(var(--tint), 0.5); }
    :host([data-wx='rain'][data-time='morning']) .wet { --tint: 204, 207, 210; }
    :host([data-wx='rain'][data-time='evening']) .wet { --tint: 156, 122, 96; }
    :host([data-wx='rain'][data-time='night']) .wet { --tint: 6, 8, 13; background: rgba(var(--tint), 0.64); }   /* (Robb: a little darker) */
    :host([data-wx='storm']) .wet, :host([data-wx='storm']) canvas { opacity: 1; }
    :host([data-wx='storm']) .wet {
      -webkit-backdrop-filter: blur(2.2px) saturate(0.25) brightness(0.62) contrast(0.85);
      backdrop-filter: blur(2.2px) saturate(0.25) brightness(0.62) contrast(0.85);
    }

    /* --- fog: marine layer over the ocean (horizon ~ y 190 = 20%) --- */
    .fog {
      --f: 226, 231, 235;
      -webkit-backdrop-filter: contrast(0.93) saturate(0.9);
      backdrop-filter: contrast(0.93) saturate(0.9);   /* no blur: it smears the frames into the haze */
    }
    :host([data-time='morning']) .fog { --f: 236, 236, 238; }
    :host([data-time='evening']) .fog { --f: 232, 196, 168; }
    :host([data-time='night']) .fog {
      --f: 62, 72, 92;
      -webkit-backdrop-filter: contrast(0.8);
      backdrop-filter: contrast(0.8);
    }
    :host([data-wx='fog']) .fog { opacity: 1; }
    .haze {
      position: absolute; inset: 0;
      /* (Robb, Dec 21: thickest in the sky and thinning steadily ALL the way down to the ground, in every scene. Before,
         it fell from 86% to 14% between the skyline and a little below it, and read as fog that stopped half-way down.) */
      background-color: rgb(var(--f));
      -webkit-mask-image: linear-gradient(to bottom, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.9) 12%, rgba(0,0,0,0.84) 19%, rgba(0,0,0,0.74) 25%,
        rgba(0,0,0,0.62) 31%, rgba(0,0,0,0.5) 37%, rgba(0,0,0,0.39) 43%, rgba(0,0,0,0.3) 49%, rgba(0,0,0,0.22) 56%, rgba(0,0,0,0.16) 100%);
      mask-image: linear-gradient(to bottom, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.9) 12%, rgba(0,0,0,0.84) 19%, rgba(0,0,0,0.74) 25%,
        rgba(0,0,0,0.62) 31%, rgba(0,0,0,0.5) 37%, rgba(0,0,0,0.39) 43%, rgba(0,0,0,0.3) 49%, rgba(0,0,0,0.22) 56%, rgba(0,0,0,0.16) 100%);
    }
    .band {
      position: absolute;
      height: 9%;
      border-radius: 50%;
      background-color: rgb(var(--f));
      -webkit-mask-image: radial-gradient(closest-side, rgba(0,0,0,0.28), transparent); mask-image: radial-gradient(closest-side, rgba(0,0,0,0.28), transparent);
      filter: blur(6px);
      animation: fog-drift linear infinite alternate;
    }
    .b1 { left: -10%; width: 70%; top: 15%; animation-duration: 70s; }
    .b2 { left: 40%; width: 75%; top: 19%; animation-duration: 95s; animation-delay: -30s; }
    .b3 { left: 10%; width: 60%; top: 25%; height: 7%; animation-duration: 80s; animation-delay: -55s; opacity: 0.8; }
    .b4 { left: 55%; width: 55%; top: 31%; height: 6%; animation-duration: 110s; animation-delay: -12s; opacity: 0.6; }
    /* scene px: ridge ~y 135-185, shore / coast ~y 215-300, x 260-520 */
    .ridge { left: 12%; width: 24%; top: 12.6%; height: 8%; animation-duration: 60s; }
    .ridge.r2 { left: 19%; width: 16%; top: 15.4%; height: 6%; animation-duration: 75s; animation-delay: -25s; }
    .shore { left: 11%; width: 26%; top: 22.5%; height: 9%; animation-duration: 65s; animation-delay: -10s; }
    .shore.s2 { left: 19%; width: 17%; top: 27%; height: 8%; animation-duration: 85s; animation-delay: -40s; }
    .ridge, .shore { -webkit-mask-image: radial-gradient(closest-side, #000 30%, transparent); mask-image: radial-gradient(closest-side, #000 30%, transparent); filter: blur(4px); }
    .ridge { opacity: 1; }
    .shore { opacity: 0.4; }
    @keyframes fog-drift { from { transform: translateX(-8%); } to { transform: translateX(8%); } }
    /* --- storm: dark cloud decks, a dim grey world --- */
    .desat, .stormsky {
      position: absolute; inset: 0;
      -webkit-mask: var(--lglass) 0 0 / 100% 100% no-repeat;
      mask: var(--lglass) 0 0 / 100% 100% no-repeat;
      animation: storm-in 1.2s ease both;
    }
    /* ONLY the sky goes grey (blue or sunset-orange cloud would look wrong);
       the land and the sea keep their colour (Robb: don't remove the colour
       outside), so this fades out above the horizon */
    .desat {
      background: #7f7f7f; mix-blend-mode: saturation; opacity: 0.85;
      -webkit-mask-image: var(--lglass), linear-gradient(to bottom, #000 13%, transparent 22%);
      mask-image: var(--lglass), linear-gradient(to bottom, #000 13%, transparent 22%);
      -webkit-mask-size: 100% 100%; mask-size: 100% 100%;
      -webkit-mask-composite: source-in; mask-composite: intersect;
    }
    .stormsky { --dim: 212, 214, 220; background: rgb(var(--dim)); mix-blend-mode: multiply; overflow: hidden; }
    /* night: no moon under storm cloud. The moon (scene px ~1575,126) and its
       glittering path down the water are painted into the night scene, so a
       DARKEN layer clamps them: nothing in the right window may be brighter
       than the night sky around the moon / the ordinary dark water, which
       flattens only the moon and the bright glints (darker pixels pass
       through untouched). The live glitter copy, the stars and the shooting
       star are not mounted in a storm (landing.html). */
    .moonless {
      position: absolute; inset: 0; display: none;
      mix-blend-mode: darken;
      background:
        linear-gradient(to bottom, rgb(9, 14, 22) 0, rgb(11, 17, 27) 12%, rgb(12, 18, 28) 19.4%, rgb(15, 23, 36) 21%,
          rgb(18, 28, 43) 24%, rgb(18, 28, 43) 52%, rgba(18, 28, 43, 0) 56%);
      /* the WHOLE sky on the moon's side, not just a disc around it (that
         left the moonlit clouds around it glowing), easing in across the
         middle window where the moon's light on the clouds thins out */
      -webkit-mask-image: var(--lglass), linear-gradient(to right, transparent 66%, #000 82%);
      mask-image: var(--lglass), linear-gradient(to right, transparent 66%, #000 82%);
      -webkit-mask-size: 100% 100%; mask-size: 100% 100%;
      -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat;
      -webkit-mask-composite: source-in; mask-composite: intersect;
    }
    :host([data-time='night']) .moonless { display: block; }
    .darksky {
      position: absolute; inset: 0; display: none; mix-blend-mode: darken;
      /* (carried on below the horizon and faded out down the water: the sunset's glow on the far sea was left as a lighter band along the horizon. Robb's red box) */
      background: linear-gradient(to bottom, rgb(104, 106, 112) 0, rgb(116, 118, 124) 14%, rgb(122, 124, 130) 20.5%, rgb(112, 114, 120) 24%);
      -webkit-mask-image: var(--lglass), linear-gradient(to bottom, #000 23%, transparent 31%);
      mask-image: var(--lglass), linear-gradient(to bottom, #000 23%, transparent 31%);
      -webkit-mask-size: 100% 100%; mask-size: 100% 100%;
      -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat;
      -webkit-mask-composite: source-in; mask-composite: intersect;
      animation: storm-in 1.2s ease both;
    }
    :host([data-time='evening']) .darksky { display: block; }
    :host([data-time='evening']) .desat { opacity: 1; }
    .moonless.sea {
      /* (and the last rows of sky above the horizon, which the cloudless sky layer does not reach: the photo's moonlit
         sky showed there as a lighter strip. Clamped to the veiled sky's own dark, then the water's as in a storm) */
      background: linear-gradient(to bottom, rgb(21, 31, 48) 0, rgb(21, 31, 48) 20.2%, rgb(15, 23, 36) 20.9%,
        rgb(18, 28, 43) 24%, rgb(18, 28, 43) 52%, rgba(18, 28, 43, 0) 56%);
      -webkit-mask-image: var(--lglass), linear-gradient(to right, transparent 66%, #000 82%), linear-gradient(to bottom, transparent 16%, #000 18.4%);
      mask-image: var(--lglass), linear-gradient(to right, transparent 66%, #000 82%), linear-gradient(to bottom, transparent 16%, #000 18.4%);
      -webkit-mask-composite: source-in, source-in; mask-composite: intersect, intersect;
    }

    /* a fog-like shoreline (Robb): in a storm the distant shore is not
       crisp. A haze the colour of the low sky lies over the left window's
       ridge / town / beach (scene px ~x 255-521, y 130-330), heaviest at the
       far end and thinning toward the near palms, with two slow banks
       drifting in it. Per-scene colour; lightning lights it too. */
    .shore-mist {
      --mist: 150, 156, 164;
      position: absolute; inset: 0; overflow: hidden;
      background: linear-gradient(to bottom, rgba(var(--mist), 0) 12.5%, rgba(var(--mist), 0.74) 16%, rgba(var(--mist), 0.66) 22%,
        rgba(var(--mist), 0.4) 28%, rgba(var(--mist), 0.12) 34%, rgba(var(--mist), 0) 37%);
      /* (the OPEN glass only, --bglass: through the wet mask, which takes in the sheer curtain at 80%, the far shore's
         haze was laid across the curtain too. At night, dark haze on the lamp-lit fabric: a dark band across the
         curtain, Robb's red box, Dec 21. The haze is out over the bay, not on the curtain.) */
      -webkit-mask-image: var(--lglass), linear-gradient(to right, #000 30.6%, transparent 31.6%);
      mask-image: var(--lglass), linear-gradient(to right, #000 30.6%, transparent 31.6%);
      -webkit-mask-size: 100% 100%; mask-size: 100% 100%;
      -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat;
      -webkit-mask-composite: source-in; mask-composite: intersect;
      animation: storm-in 1.2s ease both;
    }
    /* (by DAY and in the EVENING the haze lies over the sheer curtain too, --lglass: without it the ridge behind the
       fabric stood out sharp in a storm, Robb, Dec 21. At NIGHT it keeps to the open glass, --bglass: dark haze on the
       lamp-lit fabric was a dark band across the curtain.) */
    :host([data-time='night']) .shore-mist {
      -webkit-mask-image: var(--bglass), linear-gradient(to right, #000 30.6%, transparent 31.6%);
      mask-image: var(--bglass), linear-gradient(to right, #000 30.6%, transparent 31.6%);
    }
    .curtain-haze {
      --ch: 132, 138, 148;
      position: absolute; inset: 0;
      background: linear-gradient(to bottom, rgba(var(--ch), 0) 8%, rgba(var(--ch), 0.72) 13%, rgba(var(--ch), 0.72) 19%, rgba(var(--ch), 0.4) 25%, rgba(var(--ch), 0) 33%);
      -webkit-mask-image: var(--lglass), var(--bglass); mask-image: var(--lglass), var(--bglass);
      -webkit-mask-size: 100% 100%; mask-size: 100% 100%; -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat;
      -webkit-mask-composite: xor; mask-composite: exclude;
      animation: storm-in 1.2s ease both;
    }
    :host([data-time='morning']) .curtain-haze { --ch: 156, 160, 166; }
    :host([data-time='evening']) .curtain-haze { --ch: 96, 90, 86; }
    :host([data-time='night']) .curtain-haze { display: none; }
    :host(.storm-leaving) .curtain-haze { animation: storm-out 1.2s ease both; }
    :host([data-time='morning']) .shore-mist { --mist: 176, 180, 186; }
    :host([data-time='evening']) .shore-mist { --mist: 74, 74, 82; }
    /* (night: the storm sky above measures about 7,8,9. At 24,30,42 the haze was two to three times brighter and
       bluer than that sky: a lit patch over the ridge, Robb. It now takes the far shore into the sky's own dark.) */
    :host([data-time='night']) .shore-mist {
      --mist: 8, 9, 12;
      /* (and it comes on and goes off far more gradually at night, and thinner: with the day's quick ramp the dark
         haze had a top edge, and a lightning flash, which turns the view up three times over, showed it as a dark
         rectangle across the town. Robb.) */
      background: linear-gradient(to bottom, rgba(var(--mist), 0) 5%, rgba(var(--mist), 0.2) 11%, rgba(var(--mist), 0.46) 17%, rgba(var(--mist), 0.46) 22%,
        rgba(var(--mist), 0.3) 28%, rgba(var(--mist), 0.12) 35%, rgba(var(--mist), 0) 42%);
    }
    :host([data-time='night']) .shore-mist i { opacity: 0.5; }
    .shore-mist i {
      position: absolute; border-radius: 50%; filter: blur(5px);
      background: radial-gradient(closest-side, rgba(var(--mist), 0.6), rgba(var(--mist), 0));
      animation: fog-drift 70s linear infinite alternate;
    }
    .shore-mist .m1 { left: 13%; width: 20%; top: 17%; height: 8%; }
    .shore-mist .m2 { left: 17%; width: 16%; top: 23.5%; height: 7%; animation-duration: 95s; animation-delay: -40s; }
    @media (prefers-reduced-motion: reduce) { .shore-mist i { animation: none; } }

    /* the clouds' colour by hour (Robb): WHITER in the morning, blue-ish
       white at mid-day. Morning: thinner cloud shadow and the sky lifted by a
       dodge (lifts the bright sky, leaves the dark palms alone). Mid-day:
       the dimming leans blue and a little of the sky's own blue is kept. */
    .skylift {
      position: absolute; inset: 0; display: none;
      background: rgb(96, 96, 98); mix-blend-mode: color-dodge;
      -webkit-mask-image: var(--lglass), linear-gradient(to bottom, #000 13%, transparent 22%);
      mask-image: var(--lglass), linear-gradient(to bottom, #000 13%, transparent 22%);
      -webkit-mask-size: 100% 100%; mask-size: 100% 100%;
      -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat;
      -webkit-mask-composite: source-in; mask-composite: intersect;
    }
    /* (Dec 21, Robb: morning and mid-day storms get the same BASIC sky as the evening's, only less dark, the morning
       least of all: no lifted, streaky cloud. The sky-lift is off and the decks show only faintly.) */
    :host([data-time='morning']) .skylift { display: none; }
    :host([data-time='morning']) .stormsky { --dim: 232, 234, 238; }
    :host([data-time='morning']) .c1 { opacity: 0.22; }
    :host([data-time='morning']) .c2 { opacity: 0.18; }
    /* mid-day: blue-ish WHITE clouds (a darker bluish-grey was too heavy),
       and less blue in the ocean: the dimming stays near neutral so it adds
       no blue to the sea, the blue comes only from the sky's own lift, and
       more of the view's saturation comes off (.desat-all below) */
    :host([data-time='afternoon']) .skylift { display: none; }
    :host([data-time='afternoon']) .stormsky { --dim: 226, 230, 236; }
    :host([data-time='afternoon']) .c1 { opacity: 0.3; }
    :host([data-time='afternoon']) .c2 { opacity: 0.25; }
    :host([data-time='afternoon']) .desat { opacity: 0.6; }

    /* evening: darker clouds, and with more contrast between the heavy
       parts and the gaps: against the dim sunset sky the soft deck was so
       even that its drift could not be seen */
    :host([data-time='evening']) .cl { opacity: 0.4; }   /* (a BASIC dark sky: the decks only faintly; with the contrast raised they showed as pale streaks) */

    /* under a storm the colours outside are muted, not gone (Robb: keep the
       colour, but the mid-day ocean was "too blue" and the evening had "too
       much orange"): part of the saturation comes off the whole view, more
       in the evening, where the dimming also leans cool against the warmth.
       Not at night (already dark and near-colourless). */
    .desat-all {
      position: absolute; inset: 0;
      -webkit-mask: var(--lglass) 0 0 / 100% 100% no-repeat;
      mask: var(--lglass) 0 0 / 100% 100% no-repeat;
      background: #7f7f7f; mix-blend-mode: saturation; opacity: 0.5;
    }
    :host([data-time='afternoon']) .desat-all { opacity: 0.7; }
    :host([data-time='evening']) .desat-all { opacity: 0.72; }
    :host([data-time='night']) .desat-all { display: none; }
    /* ... and a HINT of colour goes back over the drained view (Robb: it read
       as black and white): a soft blue by day, a soft dark orange in the
       evening, as a colour-only blend, so nothing gets lighter or darker.
       Subtle on purpose; not at night. */
    .hue {
      position: absolute; inset: 0; display: none;
      -webkit-mask: var(--lglass) 0 0 / 100% 100% no-repeat;
      mask: var(--lglass) 0 0 / 100% 100% no-repeat;
      mix-blend-mode: color;
    }
    :host([data-time='morning']) .hue, :host([data-time='afternoon']) .hue { display: block; background: rgb(104, 142, 196); opacity: 0.2; }
    :host([data-time='evening']) .hue { display: block; background: rgb(186, 104, 44); opacity: 0.13; }
    /* evening: below the horizon the dimming is deeper and cooler (a slightly
       darker ocean, its orange sunset glow taken down) */
    :host([data-time='evening']) .stormsky {
      --dim: 222, 228, 240;
      background: linear-gradient(to bottom, rgb(var(--dim)) 19%, rgb(184, 192, 208) 27%);
    }
    :host([data-time='night']) .stormsky { --dim: 236, 238, 244; }
    /* the room: the inverse of the glass mask (a full layer XOR the glass).
       Things mounted later (monitor text, hotspots, the glow of lit things)
       sit above it and keep their own light. Not at night: the room is lit
       from inside then. */
    .room {
      position: absolute; inset: 0;
      -webkit-mask-image: linear-gradient(#000, #000), var(--lglass);
      mask-image: linear-gradient(#000, #000), var(--lglass);
      -webkit-mask-size: 100% 100%; mask-size: 100% 100%;
      -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat;
      -webkit-mask-composite: xor; mask-composite: exclude;
      animation: storm-in 1.2s ease both;
    }
    /* (.roomdark, .roomhi, .roomrim: styles.scss "WEATHER — lightning in the room", moved for the style budget) */
    .room-dim { background: rgb(196, 200, 208); mix-blend-mode: multiply; }
    .room-desat { background: #7f7f7f; mix-blend-mode: saturation; opacity: 0.22; }
    :host([data-time='evening']) .room-dim { background: rgb(168, 184, 208); }
    :host([data-time='evening']) .room-desat { opacity: 0.5; }
    :host([data-time='night']) .room { display: none; }

    /* clouds (artifacts/make-storm-clouds.py): each tile is one scene wide
       and repeats, so sliding the 200% strip by one tile loops seamlessly */
    .cl {
      position: absolute; left: 0; top: 0; width: 200%; height: 27%;
      background: url(/glass/storm-clouds-1.webp) 0 0 / 50% 100% repeat-x;
      -webkit-mask-image: linear-gradient(to bottom, #000 62%, transparent 100%);
      mask-image: linear-gradient(to bottom, #000 62%, transparent 100%);
      animation: cloud-drift 120s linear infinite;
    }
    .c2 {
      height: 21%; opacity: 0.85;
      background-image: url(/glass/storm-clouds-2.webp);
      animation-duration: 75s; animation-delay: -31s;                /* the lower, nearer deck moves faster */
    }
    @keyframes cloud-drift { from { transform: translateX(-50%); } to { transform: translateX(0); } }
    @keyframes storm-in { from { opacity: 0; } }
    @keyframes storm-out { to { opacity: 0; } }
    /* ONE fade for the whole storm, in and out (Robb, Dec 21: nothing may be seen arriving piece by piece). Some layers
       had no fade-in and stood there at once (the colour drain first, then the sky a second later); and when the storm
       ended all of them were simply removed. Now every layer comes in on the same 1.2 s, and the storm's layers stay
       mounted 1.25 s after it ends to go out on the same curve (stormMounted). */
    .desat-all, .hue, .skylift, .moonless { animation: storm-in 1.2s ease both; }
    :host(.rain-leaving) .moonless.sea { animation: storm-out 1.2s ease both; }
    /* a change of TIME under rain, storm or fog: the layers' colours go over with the scene's crossfade, not at once */
    .wet, .haze, .band, .stormsky, .hue, .skylift, .room-dim, .darksky { transition: opacity 1.2s ease, background-color 700ms ease; }
    :host(.storm-leaving) :is(.desat, .stormsky, .shore-mist, .desat-all, .hue, .skylift, .moonless, .darksky, .room) { animation: storm-out 1.2s ease both; }
    :host(.storm-leaving) :is(.flash, .bolt) { display: none; }
    @media (prefers-reduced-motion: reduce) { .cl { animation: none; } }
    /* NO cloud or sky movement in a storm, in any scene (Robb, Dec 21): the decks stand still, as a fixed overcast */
    .cl { animation: none !important; transform: translateX(-27%); }
    .c2 { transform: translateX(-11%); }

    /* --- storm: lightning --- */
    :host { --lglass: url(/glass/wet-afternoon.png); --bglass: url(/glass/mask-afternoon.png); }
    :host([data-time='morning']) { --lglass: url(/glass/wet-afternoon.png); --bglass: url(/glass/mask-afternoon.png); }
    :host([data-time='evening']) { --lglass: url(/glass/wet-afternoon.png); --bglass: url(/glass/mask-afternoon.png); }
    :host([data-time='night']) { --lglass: url(/glass/wet-afternoon.png); --bglass: url(/glass/mask-afternoon.png); }
    .flash, .bolt {
      position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0;
      -webkit-mask: var(--lglass) 0 0 / 100% 100% no-repeat;
      mask: var(--lglass) 0 0 / 100% 100% no-repeat;
    }
    .glow {
      background:
        radial-gradient(ellipse 42% 36% at var(--fx) var(--fy), rgba(216, 228, 255, 0.6), rgba(170, 190, 240, 0.22) 55%, rgba(170, 190, 240, 0) 100%),
        linear-gradient(to bottom, rgba(190, 205, 245, 0.2), rgba(190, 205, 245, 0) 55%);
      mix-blend-mode: screen;
    }
    .dodge {
      background: radial-gradient(ellipse 62% 54% at var(--fx) var(--fy), rgb(150, 165, 205), rgb(64, 74, 104) 60%, #000 100%);
      mix-blend-mode: color-dodge;
    }
    :host([data-time='night']) .glow { filter: brightness(1.15); }
    /* a faint, cool light added over the WHOLE view: the black palms and
       land lift a little out of the dark. Slight on purpose: a third dodge
       layer here whited the whole window out. */
    .lit { background: rgb(44, 52, 72); mix-blend-mode: screen; }
    /* the view itself, brightened (a multiply-up, so detail comes OUT of the
       dark instead of being fogged over like a screen layer does) and cooled */
    .reveal { -webkit-backdrop-filter: brightness(1.5) saturate(0.8); backdrop-filter: brightness(1.5) saturate(0.8); background: rgba(150, 175, 255, 0.04); }
    :host([data-time='evening']) .reveal { -webkit-backdrop-filter: brightness(2.1) saturate(0.6); backdrop-filter: brightness(2.1) saturate(0.6); background: rgba(150, 175, 255, 0.06); }
    :host([data-time='night']) .reveal { -webkit-backdrop-filter: brightness(3.1) saturate(0.75); backdrop-filter: brightness(3.1) saturate(0.75); background: rgba(120, 150, 255, 0.07); }
    /* the room catches it too: a cool lift on everything that is not glass */
    .roomlit { opacity: 0; animation: none; display: block !important; -webkit-backdrop-filter: brightness(1.14); backdrop-filter: brightness(1.14); background: rgba(170, 190, 255, 0.03); }
    :host([data-time='evening']) .roomlit { -webkit-backdrop-filter: brightness(1.3); backdrop-filter: brightness(1.3); background: rgba(170, 190, 255, 0.05); }
    :host([data-time='night']) .roomlit { -webkit-backdrop-filter: brightness(1.38); backdrop-filter: brightness(1.38); background: rgba(150, 175, 255, 0.07); }
    .bolt {
      -webkit-mask-image: var(--bglass); mask-image: var(--bglass);   /* open glass only: never crisp over the curtain */
      filter: drop-shadow(0 0 2px rgba(190, 210, 255, 0.9)) drop-shadow(0 0 7px rgba(150, 180, 255, 0.6));
    }
    .bolt path { fill: none; stroke: #f4f7ff; stroke-linecap: round; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
    :host([data-part='glass']) .wet, :host([data-part='glass']) .fog { display: none; }
    :host([data-part='outside']) canvas { display: none; }
    @media (prefers-reduced-motion: reduce) { .band { animation: none; } }
  `,
})
export class WeatherFx {
  readonly kind = input<Weather>('clear');
  readonly time = input<string>('afternoon');
  /** 'outside' = fog / overcast (behind the gull); 'glass' = drops + rain (in front). */
  readonly part = input<'outside' | 'glass'>('outside');

  private canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('c');
  /** The current lightning strike: where the sky lights up (% of the scene)
   *  and the bolt's paths (scene px; empty = sheet lightning in the clouds). */
  readonly strike = signal<{ x: number; y: number; bolt: string[] }>({ x: 50, y: 8, bolt: [] });
  private glow = viewChild<ElementRef<HTMLElement>>('glow');
  private dodge = viewChild<ElementRef<HTMLElement>>('dodge');
  private lit = viewChild<ElementRef<HTMLElement>>('lit');
  private reveal = viewChild<ElementRef<HTMLElement>>('reveal');
  private roomlit = viewChild<ElementRef<HTMLElement>>('roomlit');
  private roomhi = viewChild<ElementRef<HTMLElement>>('roomhi');
  private roomdark = viewChild<ElementRef<HTMLElement>>('roomdark');
  private roomrim = viewChild<ElementRef<HTMLElement>>('roomrim');
  /** True while a strike is lighting the scene (mounts the reveal layers). */
  readonly flashing = signal(false);
  /** The storm's layers are in the page: while it storms, and 1.25 s longer, so they can fade out together. */
  readonly stormMounted = signal(false);
  readonly rainMounted = signal(false);
  private flashOff = 0;
  private boltEl = viewChild<ElementRef<SVGElement>>('bolt');
  private strikeTimer?: ReturnType<typeof setTimeout>;
  private unmountTimer = 0;
  private rainTimer = 0;
  private halt?: () => void;
  private last = 0;
  private drops: Drop[] = [];
  private dots: Dot[] = [];
  private streaks: Streak[] = [];
  private trails: Trail[] = [];

  constructor() {
    const host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
    armThunder();
    // the power dips (landing.ts decides when): the room's light goes with it. The same off / stutter / off / back
    // as the monitor's screen, not quite to black: the window still gives a little light.
    if (typeof window !== 'undefined') {
      // (how dark depends on the hour, Robb: by day the window lights the room, so losing the lamp costs little; at
      //  night the lamp is all there is)
      const dip = () => {
        const k = ({ night: 1, evening: 0.8, afternoon: 0.45, morning: 0.4 } as Record<string, number>)[this.time()] ?? 0.6;
        this.roomdark()?.nativeElement.animate([0, 0.74, 0.74, 0.2, 0.7, 0.7, 0.1, 0.4, 0.04, 0.16, 0, 0].map((o, n) =>
          ({ opacity: o * k, offset: [0, 0.02, 0.17, 0.2, 0.26, 0.44, 0.48, 0.57, 0.66, 0.74, 0.84, 1][n] })), { duration: 1000, delay: 70, easing: 'linear' });
      };
      window.addEventListener('desk-power-flicker', dip);
      inject(DestroyRef).onDestroy(() => window.removeEventListener('desk-power-flicker', dip));
    }
    effect(() => {
      const on = this.kind() === 'storm';
      clearTimeout(this.unmountTimer);
      if (on) this.stormMounted.set(true);
      else if (untracked(() => this.stormMounted())) this.unmountTimer = window.setTimeout(() => this.stormMounted.set(false), 1250);
    });
    effect(() => {
      const on = this.kind() === 'rain';
      clearTimeout(this.rainTimer);
      if (on) this.rainMounted.set(true);
      else if (untracked(() => this.rainMounted())) this.rainTimer = window.setTimeout(() => this.rainMounted.set(false), 1250);
    });
    // rain on the window, in rain and storm (one of the two weather layers owns it)
    effect(() => { if (this.part() === 'glass') setRain(this.kind() === 'storm' ? 2 : this.kind() === 'rain' ? 1 : 0); });
    // ... and a faint wind, in wind and storm
    effect(() => { if (this.part() === 'glass') setWind(this.kind() === 'storm' ? 2 : this.kind() === 'wind' ? 1 : 0); });
    this.destroyCbs.push(() => { if (this.part() === 'glass') { setRain(0); setWind(0); } });
    afterNextRender(() => {
      const ro = new ResizeObserver(() => this.size(host));
      ro.observe(host);
      this.size(host);
      this.destroyCbs.push(() => ro.disconnect());
    });
    effect(() => {
      const k = this.kind();
      const raining = (k === 'rain' || k === 'storm') && this.part() === 'glass';
      if (raining && !this.halt) {
        // the glass is already beaded when you arrive
        for (let i = 0; i < (this.kind() === 'storm' ? 500 : 160); i++) {
          const [x0, y0, x1, y1] = this.pane();
          this.dots.push({ x: rand(x0, x1), y: rand(y0, y1), r: rand(0.7, 2.2) });
        }
        for (let i = 0; i < (this.kind() === 'storm' ? 35 : 12); i++) {
          const [x0, y0, x1, y1] = this.pane();
          this.drops.push({ x: rand(x0, x1), y: rand(y0, y1 - 20), r: rand(2.4, 4.6), vy: 0, sliding: false,
            wob: Math.random() * 6.28, lastTrail: 0, bottom: y1 });
        }
        this.last = performance.now();
        this.halt = onTick(t => this.frame(t), steady(60));
      }
      if (!raining && this.halt) { this.halt(); this.halt = undefined; this.drops = []; this.dots = []; this.streaks = []; this.trails = []; this.clear(); }
    });
    // storm: lightning now and then (the 'outside' part owns it)
    effect(() => {
      clearTimeout(this.strikeTimer);
      if (this.kind() !== 'storm' || this.part() !== 'outside') return;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const now = Date.now();
      if (nextBgAt < now) nextBgAt = now + rand(3000, 6000);
      if (nextFgAt < now) nextFgAt = now + rand(6000, 10_000);
      if (nextMultiAt < now) nextMultiAt = now + rand(...MULTI_EVERY);
      if (isDevMode() && location.search.includes('barrage')) nextMultiAt = now + 3000;   // dev only: ?barrage
      const arm = () => {
        this.strikeTimer = setTimeout(() => {
          const t = Date.now(), shown = !document.hidden;
          if (t >= nextMultiAt) {
            if (t < busyUntil) nextMultiAt = busyUntil + AFTER_SINGLE;             // a single strike is on: 3 s after it
            else {
              const len = shown ? this.barrage() : 0;
              busyUntil = t + len + SINGLE_LEN;
              nextMultiAt = t + rand(...MULTI_EVERY);
              // (no single strike until the multi-strike is over, and then not both at once)
              if (nextBgAt < busyUntil + 1200) nextBgAt = busyUntil + rand(1200, 3000);
              if (nextFgAt < busyUntil + 1200) nextFgAt = busyUntil + rand(3200, 5500);
            }
          } else if (t >= nextBgAt || t >= nextFgAt) {
            const fg = t >= nextFgAt && (t < nextBgAt || nextFgAt <= nextBgAt);
            if (t < busyUntil) { if (fg) nextFgAt = busyUntil + 400; else nextBgAt = busyUntil + 400; }   // one at a time
            else {
              if (shown) this.lightning(undefined, fg);
              busyUntil = t + SINGLE_LEN;
              if (fg) nextFgAt = t + rand(...FG_EVERY); else nextBgAt = t + rand(...BG_EVERY);
              // (a multi-strike due within 3 s of this strike's end waits those 3 s)
              if (nextMultiAt < busyUntil + AFTER_SINGLE) nextMultiAt = busyUntil + AFTER_SINGLE;
            }
          }
          arm();
        }, Math.max(0, Math.min(nextBgAt, nextFgAt, nextMultiAt) - Date.now()));
      };
      arm();
    });
    inject(DestroyRef).onDestroy(() => { this.halt?.(); clearTimeout(this.strikeTimer); this.destroyCbs.forEach(f => f()); });
  }

  /** One strike: the clouds light up from a random spot high in the sky and
   *  flicker out (a main flash, one or two weaker return strokes). About a
   *  third of them show a thin, distant bolt over the bay in the left window;
   *  the rest are sheet lightning inside the clouds. */
  /** The once-a-minute burst: strike after strike for `len` ms, each
   *  somewhere else along the skyline (the sky is walked in thirds so the
   *  whole width is lit, in no fixed order), nearly half of them with a bolt
   *  where one can be seen. Quicker flashes than a lone strike, overlapping. */
  private barrage(): number {
    const zones: BoltZone[] = ['left', 'mid', 'right'];
    const n = Math.round(rand(MULTI_COUNT[0] - 0.49, MULTI_COUNT[1] + 0.49));
    // background and foreground MIXED (Robb): at least one of each, the rest by chance
    const fg = Array.from({ length: n }, () => Math.random() < 0.55);
    if (!fg.includes(true)) fg[Math.floor(rand(0, n))] = true;
    if (!fg.includes(false)) fg[Math.floor(rand(0, n))] = false;
    // ONE strike of every multi-strike is right next to us (Robb): a bolt we see, with the loudest thunder there is
    // (thunder.ts, `near`): one of the foreground ones, not the first if there is a choice
    const fgs = fg.map((v, k) => (v ? k : -1)).filter(k => k >= 0);
    const nearK = fgs.length > 1 ? fgs[1 + Math.floor(rand(0, fgs.length - 1))] : fgs[0];
    let t = 0, order: number[] = [];
    for (let k = 0; k < n; k++) {
      // every third of the sky gets its turn before any comes round again
      if (!order.length) order = [0, 1, 2].sort(() => Math.random() - 0.5);
      const third = order.pop()!;
      const near = k === nearK;
      const zone = fg[k] ? zones[third] : null;
      const x = rand(third * 33 + 3, third * 33 + 31);
      const id = window.setTimeout(() => { if (this.kind() === 'storm') this.lightning({ x, zone, dur: near ? rand(700, 900) : rand(380, 640), near }); }, t);
      this.destroyCbs.push(() => clearTimeout(id));
      if (k < n - 1) t += rand(...MULTI_GAP);
    }
    return t;
  }

  private lightning(at?: { x: number; zone: BoltZone | null; dur: number; near?: boolean }, foreground = false): void {
    const withBolt = at ? at.zone !== null : foreground;       // (a single strike: foreground = a bolt you see)
    // a bolt either runs ACROSS the clouds or comes down to the land / sea,
    // somewhere along the skyline (not only over the bay)
    const zone: BoltZone = at?.zone ?? (['left', 'left', 'mid', 'mid', 'right'] as const)[Math.floor(rand(0, 5))];
    const crawl = withBolt && !at?.near && Math.random() < 0.55 ? crawlPaths(zone) : null;   // (the near strike of a barrage always comes to ground)
    const bolt = crawl ?? (withBolt ? boltPaths(zone) : null);
    this.strike.set(bolt
      ? { x: bolt.x / W * 100, y: crawl ? crawl.y / H * 100 : 6, bolt: bolt.paths }
      : { x: at?.x ?? rand(8, 96), y: rand(1, 13), bolt: [] });
    // by day the sky is already bright: a full-strength flash blew the window out white
    const scene = this.time() === 'night' ? 0.8 : this.time() === 'evening' ? 0.7 : 0.55;
    const power = (withBolt ? 1 : rand(0.45, 0.9)) * scene;
    // a main flash, then weaker return strokes; slow enough not to strobe
    const dur = at?.dur ?? rand(520, 820);
    const again = Math.random() < 0.7;
    const beats: Keyframe[] = [
      { opacity: 0, offset: 0 }, { opacity: power, offset: 0.06 }, { opacity: power * 0.3, offset: 0.2 },
      { opacity: power * (again ? 0.75 : 0.3), offset: 0.34 }, { opacity: power * 0.18, offset: 0.55 }, { opacity: 0, offset: 1 },
    ];
    // THUNDER (Robb's rule): a bolt seen coming down to the ground or the sea: at once, and loud. Lightning seen running
    // through the clouds never reaches the ground: no thunder at all. A flash with no bolt seen: distant, ~2 s later.
    if (!crawl) thunder(withBolt, this.strike().x, at?.near);                       // distant thunder, a second or two later
    // (told to the desk: a bolt that is SEEN can make the monitor's power flicker; landing.ts listens)
    if (withBolt) window.dispatchEvent(new CustomEvent('desk-lightning', { detail: { near: !!at?.near } }));
    window.dispatchEvent(new CustomEvent('desk-strike', { detail: dur }));   // (landing.ts brings on the palms' silhouettes)
    this.flashing.set(true);
    clearTimeout(this.flashOff);
    this.flashOff = window.setTimeout(() => this.flashing.set(false), dur + 120);
    // wait for the new position / bolt to render before lighting it
    requestAnimationFrame(() => requestAnimationFrame(() => {
      this.glow()?.nativeElement.animate(beats, { duration: dur, easing: 'linear' });
      this.dodge()?.nativeElement.animate(beats.map(b => ({ ...b, opacity: Number(b['opacity']) * 0.6 })), { duration: dur, easing: 'linear' });
      // the trees and the land lit for a moment: clearest at night, slight by day
      const land = this.time() === 'night' ? 0.45 : this.time() === 'evening' ? 0.3 : 0.25;
      // how fully the brightened view / room shows at the peak (a bolt lights more than sheet lightning)
      // (a bolt must stay the brightest thing in the sky: at 4.6x and 0.85 the night window went white as day and the bolt was lost in it)
      const seen = (this.time() === 'night' ? 0.62 : this.time() === 'evening' ? 0.55 : 0.4) * (withBolt ? 1 : 0.8);
      const lift = beats.map(b => ({ ...b, opacity: Number(b['opacity']) / power * seen }));
      this.reveal()?.nativeElement.animate(lift, { duration: dur, easing: 'linear' });
      this.roomlit()?.nativeElement.animate(lift, { duration: dur, easing: 'linear' });
      // (only a bolt that is SEEN throws highlights into the room; the close strike of a barrage throws the most.
      //  A little less by day, when the room is already light.)
      if (withBolt) {
        const hi = (at?.near ? 1 : 0.8) * (this.time() === 'night' ? 1 : this.time() === 'evening' ? 0.85 : 0.6);
        const hk = beats.map(b => ({ ...b, opacity: Number(b['opacity']) / power * hi }));
        this.roomhi()?.nativeElement.animate(hk, { duration: dur, easing: 'linear' });
        this.roomrim()?.nativeElement.animate(hk, { duration: dur, easing: 'linear' });
      }
      // THE PALMS AS SILHOUETTES (Robb): lightning behind the palms does not light them, it shows them black against
      // the lit sky. Landing keeps black copies of the frond covers above these layers (.palm-sil); they come up
      // with the flash, fully when the strike is on the palms' side of the sky, partly when it is far off to the left.
      const behind = (this.strike().x > 56 ? 0.95 : this.strike().x > 40 ? 0.7 : 0.4) * (this.time() === 'evening' ? 0.8 : 1);
      const sw = innerWidth || 1, sx = this.strike().x;
      document.querySelectorAll('app-landing .palm-sil').forEach(el => {
        // BY DAY (the copies are white then, .glow): no black; the palms GLOW a little from wherever the lightning
        // is (Robb): most on the palm nearest the strike, falling off with distance across the view
        let k = behind;
        if (el.classList.contains('glow')) {
          const r = el.getBoundingClientRect(), far = Math.abs((r.left + r.width / 2) / sw * 100 - sx);
          k = 0.34 * Math.max(0.2, 1 - far / 55);
        }
        el.animate(beats.map(b => ({ ...b, opacity: Math.min(1, Number(b['opacity']) / power * 1.4) * k })), { duration: dur, easing: 'linear' });
      });
      this.lit()?.nativeElement.animate(beats.map(b => ({ ...b, opacity: Number(b['opacity']) / scene * land * (withBolt ? 1 : 0.8) })), { duration: dur, easing: 'linear' });
      if (withBolt) {
        this.boltEl()?.nativeElement.animate([
          { opacity: 0, offset: 0 }, { opacity: 1, offset: 0.05 }, { opacity: 0.35, offset: 0.2 },
          { opacity: again ? 0.9 : 0, offset: 0.33 }, { opacity: 0, offset: 0.5 }, { opacity: 0, offset: 1 },
        ], { duration: dur, easing: 'linear' });
      }
    }));
  }

  private destroyCbs: (() => void)[] = [];

  private size(host: HTMLElement): void {
    const r = host.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const c = this.canvas().nativeElement;
    c.width = Math.max(1, Math.round(r.width * dpr));
    c.height = Math.max(1, Math.round(r.height * GLASS_H / H * dpr));
  }

  private clear(): void {
    const c = this.canvas().nativeElement;
    c.getContext('2d')?.clearRect(0, 0, c.width, c.height);
  }

  private pane(): [number, number, number, number] {
    // weight panes by area so drops spread evenly
    const areas = PANES.map(([a, b, c, d]) => (c - a) * (d - b));
    let t = Math.random() * areas.reduce((s, v) => s + v, 0);
    for (let i = 0; i < PANES.length; i++) { t -= areas[i]; if (t <= 0) return PANES[i]; }
    return PANES[0];
  }

  private frame(now: number): void {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const storm = this.kind() === 'storm';
    const night = this.time() === 'night';
    // wind blows left -> right: rain slants that way, and in a storm the
    // drops on the glass are pushed sideways as they run
    const slant = storm ? 0.42 : 0.06;

    // --- spawn ---
    if (this.dots.length < (storm ? 700 : 220)) {
      for (let i = 0, n = (storm ? 100 : 25) * dt; i < n; i++) {
        const [x0, y0, x1, y1] = this.pane();
        this.dots.push({ x: rand(x0, x1), y: rand(y0, y1), r: rand(0.7, 2.2) });
      }
    }
    if (Math.random() < (storm ? 5 : 1.4) * dt) {
      const [x0, y0, x1, y1] = this.pane();
      this.drops.push({ x: rand(x0, x1), y: rand(y0, y1 - 60), r: rand(2.4, 4.6), vy: 0, sliding: false,
        wob: Math.random() * 6.28, lastTrail: 0, bottom: y1 });
    }
    for (let i = 0, n = (storm ? 520 : 260) * dt; i < n; i++) {
      this.streaks.push({ x: rand(storm ? 0 : 200, storm ? 1600 : 1700), y: rand(-60, 300), len: rand(14, 30), v: rand(700, 1000), a: rand(0.08, 0.2) });
    }

    // --- update ---
    for (const d of this.drops) {
      if (!d.sliding) {
        d.r += dt * rand(0, 0.5);
        if (d.r > 4 && Math.random() < 0.7 * dt) d.sliding = true;
        continue;
      }
      d.vy = Math.min(d.vy + 160 * dt, 60 + d.r * 22);
      const px = d.x, py = d.y;
      d.y += d.vy * dt;
      d.wob += dt * 3;
      d.x += Math.sin(d.wob) * (storm ? 3 : 6) * dt + slant * d.vy * dt * (storm ? 0.85 : 0.25);
      // the streak starts at the teardrop's tail
      this.trails.push({ x1: px, y1: py - d.r * 1.6, x2: d.x, y2: d.y - d.r * 1.6, w: d.r * 0.7, age: 0 });
      if (d.y - d.lastTrail > 7 && Math.random() < 0.6) {
        d.lastTrail = d.y;
        this.dots.push({ x: d.x + rand(-0.6, 0.6), y: d.y - d.r * 1.2, r: rand(0.5, 1.1) });
        d.r = Math.max(2.2, d.r - 0.04);
      }
    }
    // a running drop wipes (and absorbs) the beads in its path
    for (const d of this.drops) {
      if (!d.sliding) continue;
      const rr = (d.r + 1.5) ** 2;
      for (let i = this.dots.length - 1; i >= 0; i--) {
        const p = this.dots[i];
        if (p.y > d.y - 1 && p.y < d.y + d.r + 2 && (p.x - d.x) ** 2 + (p.y - d.y) ** 2 < rr) {
          this.dots.splice(i, 1);
          d.r = Math.min(6.5, d.r + 0.05);
        }
      }
    }
    // where the glass ends under a drop depends on where it is NOW: beside the
    // radio (x 502-521) the glass runs on down to the desk
    this.drops = this.drops.filter(d => d.y < (d.x >= 507 && d.x <= 521 ? 500 : d.bottom) + 10).slice(-160);
    for (const t of this.trails) t.age += dt;
    this.trails = this.trails.filter(t => t.age < 4).slice(-6000);
    if (this.dots.length > 2000) this.dots.splice(0, this.dots.length - 2000);
    for (const s of this.streaks) { s.y += s.v * dt; s.x += s.v * dt * slant; }
    this.streaks = this.streaks.filter(s => s.y < 560);

    // --- draw ---
    const c = this.canvas().nativeElement;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(c.width / W, 0, 0, c.height / GLASS_H, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const k = night ? 0.55 : 1;

    // distant rain, outside
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = night ? 'rgba(170,185,210,0.5)' : 'rgba(225,232,240,0.9)';
    for (const s of this.streaks) {
      ctx.globalAlpha = s.a * k;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.len * slant, s.y - s.len);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // beads on the glass: a dark rim and a bright lower lip (refraction)
    for (const p of this.dots) {
      ctx.fillStyle = `rgba(20,28,36,${0.3 * k})`;
      ctx.beginPath(); ctx.arc(p.x, p.y - p.r * 0.25, p.r, 0, 6.283); ctx.fill();
      ctx.fillStyle = `rgba(235,242,250,${0.45 * k})`;
      ctx.beginPath(); ctx.arc(p.x, p.y + p.r * 0.2, p.r * 0.6, 0, 6.283); ctx.fill();
    }
    // wet trails: clear water. The rivulet doesn't tint the glass, only its
    // two edges catch the light (bright on one side, a darker refraction on
    // the other) with the view showing through the middle; drying over ~7 s
    ctx.lineCap = 'butt';
    ctx.lineWidth = 0.5;
    for (const t of this.trails) {
      const f = (1 - t.age / 4) * k;
      const h = t.w / 2;
      ctx.strokeStyle = `rgba(245,250,255,${0.1 * f})`;
      ctx.beginPath(); ctx.moveTo(t.x1 + h, t.y1); ctx.lineTo(t.x2 + h, t.y2); ctx.stroke();
      ctx.strokeStyle = `rgba(15,22,30,${0.05 * f})`;
      ctx.beginPath(); ctx.moveTo(t.x1 - h, t.y1); ctx.lineTo(t.x2 - h, t.y2); ctx.stroke();
    }

    // the bigger drops: round beads at rest, TEARDROPS once they run
    for (const d of this.drops) {
      const r = d.r;
      const tail = d.sliding ? Math.min(2.6, 1.3 + d.vy / 90) : 1;     // longer when faster
      const g = ctx.createRadialGradient(d.x, d.y + r * 0.3, r * 0.1, d.x, d.y, r * 1.05);
      g.addColorStop(0, `rgba(240,246,252,${0.4 * k})`);
      g.addColorStop(0.55, `rgba(190,205,220,${0.12 * k})`);
      g.addColorStop(0.85, `rgba(15,22,30,${0.34 * k})`);
      g.addColorStop(1, 'rgba(15,22,30,0.05)');
      ctx.fillStyle = g;
      ctx.save();
      if (d.sliding && storm) {          // the tail points back up-wind
        ctx.translate(d.x, d.y); ctx.rotate(-Math.atan(slant * 0.85)); ctx.translate(-d.x, -d.y);
      }
      ctx.beginPath();
      if (d.sliding) {
        const top = d.y - r * tail;
        ctx.moveTo(d.x, top);
        ctx.bezierCurveTo(d.x + r * 0.3, top + r * 0.6, d.x + r, d.y - r * 0.7, d.x + r, d.y);
        ctx.arc(d.x, d.y, r, 0, Math.PI);
        ctx.bezierCurveTo(d.x - r, d.y - r * 0.7, d.x - r * 0.3, top + r * 0.6, d.x, top);
      } else {
        ctx.arc(d.x, d.y, r, 0, 6.283);
      }
      ctx.fill();
      ctx.restore();
      // dark rim on top, bright lip at the bottom (it refracts the sky)
      ctx.strokeStyle = `rgba(15,22,30,${0.25 * k})`;
      ctx.lineWidth = Math.max(0.5, r * 0.18);
      ctx.stroke();
      ctx.strokeStyle = `rgba(245,250,255,${0.45 * k})`;
      ctx.lineWidth = Math.max(0.5, r * 0.22);
      ctx.beginPath(); ctx.arc(d.x, d.y, r * 0.78, 0.35, Math.PI - 0.35); ctx.stroke();
      ctx.fillStyle = `rgba(255,255,255,${0.6 * k})`;
      ctx.beginPath(); ctx.arc(d.x - r * 0.35, d.y - r * 0.35, Math.max(0.5, r * 0.2), 0, 6.283); ctx.fill();
    }
  }
}
