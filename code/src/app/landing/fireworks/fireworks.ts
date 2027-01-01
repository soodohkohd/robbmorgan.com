import { speaker } from '../screen';
import {
  ChangeDetectionStrategy, Component, computed, effect, DestroyRef, ElementRef, afterNextRender, inject, signal, viewChild,
} from '@angular/core';
import { onOpenAir, openAir } from '../open-air';
import { SEASONAL, seasonPick, seasonalShown } from '../../seasonal';
import { fireworksNow, readSun } from '../sun';
import { sizeOf } from '../view-size';

/**
 * Seasonal FIREWORKS over the night ocean: New Year's Eve (tag
 * `new-year-fireworks`) and July 4th (`july-4-fireworks`). Landing mounts it
 * with the other night-sky layers, so it only ever plays in the NIGHT scene.
 *
 * Every shell is fired from ONE launch site on the shore (LAUNCH, where the
 * beach road meets the town). It leaves STRAIGHT UP, then most tip over into
 * one full, even arc at one constant speed (see flightPath; about a third keep
 * going straight up), the widest bursting a little past the top: up and LEFT (over the town, often behind the curtain), RIGHT
 * (out over the ocean), AWAY from the viewer (smaller, lower) or TOWARD the
 * viewer (bigger, higher), or anything between. Each launch lights the
 * ground around the site for a moment (lift-charge flash + a few embers).
 * The shell climbs on a ballistic arc, slows, bursts at the top, and its
 * stars fall with gravity and air drag, twinkling as they burn out, while
 * the burst briefly lights the sky. Shell types:
 * peony, chrysanthemum (long trails), willow (drooping gold), ring, and
 * crackle (glitter). The show alternates singles, pairs and an occasional
 * quick flurry, and once a minute a 10-second GRAND FINALE (see FINALE_EVERY).
 *
 * Only in the LEFT window, over the bay and the lit coastline, IN FRONT of
 * the distant hills (they're closer than the ridge). One canvas, additive
 * blending, masked by night/fireworks-mask.png: the left pane of the glass
 * mask (glass/mask-night.png, x < 516), so the frame covers them. Shells
 * that go up behind the curtain show through it: a second canvas copies each
 * frame, masked to the curtain (night/fireworks-curtain-mask.png), rippled
 * by the weave (displacement, as the sky plane's curtain copy), blurred and
 * dimmed like the fabric in front of it. A third canvas mirrors the stars
 * onto the bay's water (night/fireworks-water-mask.png: the WHOLE bay, far
 * water line to the beach palms, shore to window frame), squashed by the
 * viewing angle, each one smeared down the water into a streak and broken
 * up by an animated ripple displacement. Masks
 * come from artifacts/make-fireworks-masks.py.
 * Coordinates are scene px (1670 x 941) scaled to the canvas.
 */

type Kind = 'peony' | 'chrys' | 'willow' | 'ring' | 'crackle';
interface Spark {
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; col: string; size: number;
  trail: number; drag: number; g: number; twinkle: boolean; px?: number; py?: number;
  ox: number; oy: number; reach: number;
}
/** A shell on its way up. Its path (xs, ys: scene px, PATH_N + 1 samples
 *  evenly spaced in time) is flown in T seconds and it bursts at the end.
 *  sc = its apparent size there (perspective: toward the viewer > 1 > away). */
interface Rocket { t: number; T: number; xs: Float32Array; ys: Float32Array; sc: number; kind: Kind; cols: string[]; r: number; gold: boolean; }
/** The lift charge going off at the launch site. */
interface Muzzle { life: number; max: number; power: number; }
interface Flash { x: number; y: number; r: number; life: number; col: string; }

/** THE launch site (scene px): on the shore where the beach road meets the
 *  town, the spot Robb circled. Every shell leaves from here. */
const LAUNCH: [number, number] = [340, 257];
/** How far a shell can drift sideways from the site by the time it bursts
 *  (scene px): left takes it over the town and behind the sheer curtain
 *  (its edge is ~295 at burst height), right out over the bay. A few
 *  (CARRY_SHARE) go further, to the window frame (x 513-570): bursting at
 *  or behind it they are only partly seen, their stars CARRYING OVER into
 *  the sky of the middle window above the monitor (the mask fades them out
 *  by x 720): never a full burst there. */
const DRIFT_LEFT = 150, DRIFT_RIGHT = 150;
/** The share of shells aimed at the frame (burst x ~518-555, behind or beside it). */
const CARRY_SHARE = 0.14;

/** A shell's flight path, as offsets from the launch site (x right, y UP),
 *  for a shell that tops out `rise` px above it. It is flown at ONE constant
 *  speed (SHELL_SPEED, the same for every shell, from launch to burst: Robb's
 *  rule), so the samples are evenly spaced along the path and a longer path
 *  simply takes longer. The shell leaves straight up; from ~18% of the way
 *  on, its heading tips over steadily toward `side` (-1 far left .. +1 far
 *  right; 0 = straight up all the way), so the path is one full, even arc:
 *  up, over the top, and for the widest ones a little way back DOWN before
 *  the burst. Rejected: easing the sideways travel in late (far shells
 *  darted sideways at the end), and any speeding up / slowing down. */
const SHELL_SPEED = 115;                                  // scene px per second
const PATH_N = 48;
function flightPath(side: number, rise: number): { xs: Float32Array; ys: Float32Array; length: number } {
  const xs = new Float32Array(PATH_N + 1), ys = new Float32Array(PATH_N + 1);
  const u0 = rand(0.14, 0.22), turn = rand(116, 134) * Math.PI / 180 * side;
  let x = 0, y = 0, top = 0;
  for (let i = 0; i < PATH_N; i++) {
    const u = (i + 0.5) / PATH_N;
    const th = turn * Math.max(0, (u - u0) / (1 - u0)) ** 0.9;      // heading, from vertical
    x += Math.sin(th) / PATH_N; y += Math.cos(th) / PATH_N;
    xs[i + 1] = x; ys[i + 1] = y;
    top = Math.max(top, y);
  }
  const k = rise / top;
  for (let i = 0; i <= PATH_N; i++) { xs[i] *= k; ys[i] *= k; }
  return { xs, ys, length: k };                           // the unit path is 1 long
}
/** The far edge of the bay's water: reflections mirror about it, squashed. */
const WATER_Y = 214;
const SQUASH = 0.55;
const FLOOR_Y = 320;
/** Peak alpha of a burst's colour wash on the bay (0 = none). */
const WATER_GLOW = 0.2;

const PALETTES = {
  'new-year': ['#ffd27a', '#ffc04d', '#f0f2f8', '#dfe5ee', '#5dff8f', '#3ee07a'],   // gold, silver, green only
  'july-4': ['#ff3b3b', '#ff5e5e', '#ffffff', '#f2f6ff', '#3d7bff', '#5b93ff'],     // red, white, blue only
};

/** The GRAND FINALE: once a minute the show goes all-out for 10 seconds, a
 *  barrage that keeps getting faster and thicker, ends on one big salvo
 *  fanned across the sky, and is followed by a few seconds of dark, smoky
 *  quiet before the ordinary show picks up again. Module scope (rAF clock),
 *  so leaving the desk and coming back doesn't restart the minute. */
const FINALE_EVERY = 60_000, FINALE_LEN = 10_000;
let nextFinaleAt = 0, finaleEndsAt = 0;
/** Module scope, like the finale clock: the show goes on while the visitor
 *  is on another page. `nextAt` = the next launch, `volley` = shells left in
 *  a flurry, `seen` = the show has run this visit (so a return to the desk
 *  finds it already under way: see WARM_MS). */
let nextAt = 0, volley = 0, seen = false;
/** Back on the desk: the last few seconds of the show are run silently
 *  before the first frame, so the sky already holds shells on their way up
 *  and bursts fading, as if it never stopped. */
const WARM_MS = 4000, WARM_STEP = 50;

/** Sound (see "sound" in the component): overall level (0 = silent; kept
 *  LOW on purpose: the show is far off and the window is shut) and how long
 *  after the flash a bang is heard, in seconds. */
const SOUND_LEVEL = 0.3, SOUND_LAG = 0.45;

const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)];

/** WHEN shells go up: the one-a-minute finale, the ordinary show between.
 *  Shared by the show on the desk and by the one only HEARD from another
 *  page (see `offstage`), so the clock is the same either way. `t` is
 *  performance.now() time. */
function schedule(t: number, theme: 'new-year' | 'july-4', launch: (boost?: number, fan?: number) => void): void {
  // midnight on New Year's: the first 2 minutes of Jan 1 are one long finale
  const nowD = new Date();
  if (theme === 'new-year' && nowD.getMonth() === 0 && nowD.getDate() === 1
      && nowD.getHours() === 0 && nowD.getMinutes() < 2 && volley < 2) volley = 6;

  // the grand finale, every minute
  if (!nextFinaleAt) nextFinaleAt = t + FINALE_EVERY;
  seen = true;
  // the clock kept running while nobody watched (another page, a hidden
  // tab): skip the finales that were missed, keep the one-a-minute beat
  while (nextFinaleAt + FINALE_LEN < t) nextFinaleAt += FINALE_EVERY;
  if (finaleEndsAt && finaleEndsAt < t - 500) finaleEndsAt = 0;
  if (t >= nextFinaleAt) { finaleEndsAt = nextFinaleAt + FINALE_LEN; nextFinaleAt += FINALE_EVERY; nextAt = t; }
  if (finaleEndsAt) {
    if (t < finaleEndsAt) {
      if (t >= nextAt) {
        const p = 1 - (finaleEndsAt - t) / FINALE_LEN;            // 0 -> 1: it builds
        launch(1 + 0.2 * p);
        if (Math.random() < 0.15 + 0.55 * p) launch(1 + 0.2 * p);   // two at once, more and more
        nextAt = t + (330 - 250 * p) * rand(0.7, 1.3);       // ~3 a second -> ~12 a second
      }
    } else {
      // the closing salvo: seven big shells at once, fanned from far left to far right
      for (let i = 0; i < 7; i++) launch(1.3, -1 + i / 3 + rand(-0.08, 0.08));
      finaleEndsAt = 0;
      volley = 0;
      nextAt = t + rand(4500, 6000);                         // then dark and quiet
    }
  }
  // the ordinary show: singles and pairs, now and then a quick flurry
  else if (t >= nextAt) {
    launch();
    if (volley > 0) { volley--; nextAt = t + rand(160, 420); }
    else if (Math.random() < 0.08) { volley = Math.floor(rand(6, 12)); nextAt = t + rand(200, 400); }
    else nextAt = t + (Math.random() < 0.35 ? rand(150, 350) : rand(600, 1700));
  }
}

/* ---------- the show goes on when you leave the room ----------
   The audio lives at module scope so it outlives the component. Leaving the
   desk for another page while the show is running keeps it going by ear
   only: the same schedule fires a launch pop and, a flight later, a thud,
   but further off: quieter and duller, as heard from another room. It stops
   by itself when the desk is back (the component takes over, or the scene
   no longer has fireworks) or the season ends. */
let audio: AudioContext | undefined, bus: GainNode | undefined, glass: BiquadFilterNode | undefined, noise: AudioBuffer | undefined;
let muted = false;
let offstageTimer: ReturnType<typeof setInterval> | undefined;
/** The shells that went up while only heard (last few seconds): back on the
 *  desk, the catch-up flies exactly these, so the sky matches what was heard
 *  instead of starting empty (the clock has already moved past them). */
let heard: { t: number; boost?: number; fan?: number }[] = [];
const ROOM = { level: SOUND_LEVEL, cutoff: 620 }, NEXT_ROOM = { level: SOUND_LEVEL * 0.55, cutoff: 360 };

/** The balcony's doors (open-air.ts): shut, the closed window's dull thud; open, the same BOOM, rounder and clearer. The show
 *  is across the bay: air has taken the hiss off it long before it gets here, so even outdoors little is left above ~2 kHz.
 *  (Opened to 6.5 kHz with a burst of bright noise on every shell it was static, not fireworks. Robb: "so wrong!") */
const throughDoors = (v: number) => ({ level: ROOM.level * (1 + 0.25 * v), cutoff: ROOM.cutoff * Math.pow(1900 / ROOM.cutoff, v) });
onOpenAir(v => { if (!offstageTimer) acoustics(throughDoors(v)); });

function acoustics(a: { level: number; cutoff: number }): void {
  if (!audio || !bus || !glass) return;
  const at = audio.currentTime;
  bus.gain.setTargetAtTime(a.level, at, 0.15);
  glass.frequency.setTargetAtTime(a.cutoff, at, 0.15);
}

/** Which show is on, if any. Only after sunset (sun.ts `fireworksHour`); a season picked in the Scene panel (or a tag
 *  switched 'on') has the same hours on any date, by the slider's time if it was moved (Robb). Reactive. */
export function showTheme(): 'new-year' | 'july-4' | null {
  for (const theme of ['new-year', 'july-4'] as const) {
    const tag = `${theme}-fireworks` as const;
    if (seasonalShown(tag) && fireworksNow(theme, seasonPick() !== null || SEASONAL[tag].mode !== 'auto')) return theme;
  }
  return null;
}

function enterRoom(): void {
  clearInterval(offstageTimer);
  offstageTimer = undefined;
  acoustics(throughDoors(openAir()));
}

/** The component is going. If that's because the visitor left the desk
 *  (not a change of scene on it), keep the show audible. */
function leaveRoom(): void {
  if (!seen || !showTheme()) return;
  setTimeout(() => {
    if (document.querySelector('app-landing') || offstageTimer) return;   // still on the desk: the scene changed
    acoustics(NEXT_ROOM);
    let looked = Date.now();
    offstageTimer = setInterval(() => {
      if (Date.now() - looked > 30_000) { looked = Date.now(); readSun(); }   // (Landing, which does this, is gone)
      const theme = showTheme();
      if (!theme || document.querySelector('app-landing')) {               // season over, or back at a desk without fireworks
        clearInterval(offstageTimer);
        offstageTimer = undefined;
        return;
      }
      if (document.hidden) return;
      const now = performance.now();
      heard = heard.filter(h => h.t > now - WARM_MS);
      schedule(now, theme, (boost = 1, fan) => {
        heard.push({ t: now, boost, fan });
        Fireworks.thump();
        const x = LAUNCH[0] + rand(-150, 150), sc = rand(0.8, 1.3) * boost;
        setTimeout(() => { if (offstageTimer) Fireworks.boom(x, sc, Math.random() < 0.15); }, rand(900, 2100));   // its flight
      });
    }, 50);
  });
}

/** The part of the scene each canvas covers, scene px [x, y, w, h]: the show in the open left pane (its mask's
 *  bounds: 230-718 x 0-501; drawn from x 0 on, because the curtain's copy is taken from it: begun at 220, what burst further left was cut off behind the fabric), the copy through the curtain (1-317 x 0-334), the reflection on the bay (385-516 x 215-334). */
const MAIN = [0, 0, 730, 512] as const, THRU = [0, 0, 330, 346] as const, REFL = [372, 205, 156, 140] as const;
const CQW = 100 / 1670;

/** The show's two pictures (sky; its reflection on the water), for the balcony's window: the same shells, drawn once. Boxes in scene px. */
export const fireworksShow = signal<{ main: HTMLCanvasElement; water: HTMLCanvasElement } | null>(null);
/** From the balcony there is more sky above the bay than the desk's picture has, and no monitor or frame to its right: while
 *  somebody looks from there (or from the bedroom, the kitchen, the balcony's rail) the show is drawn on this larger piece of it (at the desk's size its glow and its highest stars
 *  ended in a straight line. Robb). The desk is not on screen then.)
 *  NOTHING OF THE SHOW MAY EVER BE CUT OFF, FROM ANY VIEW (Robb, his rule, Dec 31 2026: from the rail its glow ended in a line at x 150). So this is as far as
 *  it can reach: a shell bursts at most DRIFT_LEFT / 215 px either side of LAUNCH, and its glow goes GLOW_REACH further (a test holds the two together);
 *  upward to the top of the highest view (y -202: the rail has no roof). */
export const GLOW_REACH = 275;
const WIDE = [-130, -210, 980, 722] as const;
/** ... and its reflection the whole bay (the desk's window frame ends REFL at x 528; from the balcony the water runs on). */
const WIDE_REFL = [290, 205, 660, 215] as const;
/** How many windows show it (two while one walks or turns from one to the next: the one left behind must not take it from the other). */
let windows = 0;
export function showFromBalcony(on: boolean): void { windows = Math.max(0, windows + (on ? 1 : -1)); }
/** Farthest left, right, top a burst's light can go, scene px. */
export const SHOW_REACH = (): [number, number, number] => [LAUNCH[0] - 3 - DRIFT_LEFT - GLOW_REACH, LAUNCH[0] + 3 + 215 + GLOW_REACH, 68 - GLOW_REACH];
export const SHOW_BOXES = { main: WIDE, water: WIDE_REFL };

@Component({
  selector: 'app-fireworks',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (theme()) {
    <canvas #c aria-hidden="true"></canvas>
    <canvas #t class="through" aria-hidden="true"></canvas>
    <canvas #r class="reflection" aria-hidden="true"></canvas>
  }`,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; }
    /* EACH CANVAS COVERS ONLY ITS OWN PART OF THE SCENE (boxes in scene px: MAIN, THRU, REFL below), not the whole
       view. They used to be three full-scene canvases, two of them run through an SVG displacement filter every
       frame: Safari works those filters out on the processor, over 6 million pixels each, and the whole desk dropped
       to 4 frames a second while a show was on (Robb, Dec 22 2026). The masks are still whole-scene pictures: sized
       to the scene (100cqw) and slid back by each box's corner. */
    canvas {
      position: absolute;
      left: ${MAIN[0] * CQW}cqw; top: ${MAIN[1] * CQW}cqw; width: ${MAIN[2] * CQW}cqw; height: ${MAIN[3] * CQW}cqw;
      -webkit-mask: url(/night/fireworks-mask.png) no-repeat -${MAIN[0] * CQW}cqw -${MAIN[1] * CQW}cqw / 100cqw auto;
      mask: url(/night/fireworks-mask.png) no-repeat -${MAIN[0] * CQW}cqw -${MAIN[1] * CQW}cqw / 100cqw auto;
    }
    /* the same show seen THROUGH the sheer curtain: a copy of the canvas,
       rippled by the weave, softened and dimmed, only where the curtain
       hangs over the window */
    canvas.through {
      left: ${THRU[0] * CQW}cqw; top: ${THRU[1] * CQW}cqw; width: ${THRU[2] * CQW}cqw; height: ${THRU[3] * CQW}cqw;
      -webkit-mask: url(/night/fireworks-curtain-mask.png) no-repeat -${THRU[0] * CQW}cqw -${THRU[1] * CQW}cqw / 100cqw auto;
      mask: url(/night/fireworks-curtain-mask.png) no-repeat -${THRU[0] * CQW}cqw -${THRU[1] * CQW}cqw / 100cqw auto;
      /* (the weave's ripple is drawn into the canvas, frame(): an SVG displacement filter here cost Safari a third of
         its frames; only the fabric's softening is left to CSS, which every browser does on the graphics card) */
      filter: blur(1.2px);
      /* additive, not screen: on the pale, lamp-lit fabric a screened copy
         all but vanished, and a shell bursting behind it must still read */
      opacity: 0.65;
      mix-blend-mode: plus-lighter;
    }
    /* their REFLECTION on the bay: the stars mirrored about the far water
       line, squashed by the viewing angle, broken up by rippling water */
    canvas.reflection {
      left: ${REFL[0] * CQW}cqw; top: ${REFL[1] * CQW}cqw; width: ${REFL[2] * CQW}cqw; height: ${REFL[3] * CQW}cqw;
      -webkit-mask: url(/night/fireworks-water-mask.png) no-repeat -${REFL[0] * CQW}cqw -${REFL[1] * CQW}cqw / 100cqw auto;
      mask: url(/night/fireworks-water-mask.png) no-repeat -${REFL[0] * CQW}cqw -${REFL[1] * CQW}cqw / 100cqw auto;
      /* (the water's ripple is in the drawing too, frame()) */
      filter: blur(0.6px);
      opacity: 0.7;
      mix-blend-mode: screen;
    }
    @media (prefers-reduced-motion: reduce) { canvas { display: none; } }
  `,
})
export class Fireworks {
  /** Which show, if any: the date window or the scene picker's Season pick. */
  readonly theme = computed(showTheme);
  private canvas = viewChild<ElementRef<HTMLCanvasElement>>('c');
  private through = viewChild<ElementRef<HTMLCanvasElement>>('t');
  private reflection = viewChild<ElementRef<HTMLCanvasElement>>('r');

  private sparks: Spark[] = [];
  private rockets: Rocket[] = [];
  private flashes: Flash[] = [];
  private muzzles: Muzzle[] = [];
  private raf = 0;
  private last = 0;
  private wasWide = false;
  private stage?: Element | null;
  private stageWidth(el: Element): number { const s = (this.stage ??= el.closest('.stage')); return s ? sizeOf(s).w : 0; }
  /** The desk's own canvases stand where their picture is, whichever piece of the sky is on them (seen as one comes back to the desk). */
  private lay(wide: boolean): void {
    this.wasWide = wide;
    for (const [c, b] of [[this.canvas()?.nativeElement, wide ? WIDE : MAIN], [this.reflection()?.nativeElement, wide ? WIDE_REFL : REFL]] as const) if (c) {
      const [x, y, w, h] = b.map(v => v * CQW), at = `${-x}cqw ${-y}cqw`; Object.assign(c.style, { left: `${x}cqw`, top: `${y}cqw`, width: `${w}cqw`, height: `${h}cqw`, maskPosition: at, webkitMaskPosition: at });
    }
  }
  private readonly running = signal(false);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      enterRoom();
      if (seen) {
        muted = true;
        const now = performance.now();
        for (let t = now - WARM_MS; t < now; t += WARM_STEP) this.frame(t);
        muted = false;
      }
      this.running.set(true);
    });
    // The balcony copies these canvases (rooms/outside.ts). They come and go with the season: looked up once, as the night scene
    // mounted, a show PICKED later was heard on the balcony but never seen (Robb).
    effect(() => {
      const main = this.canvas()?.nativeElement, water = this.reflection()?.nativeElement;
      fireworksShow.set(this.running() && main && water ? { main, water } : null);
    });
    // (only while there IS a show: the component is on the desk every night of the year, and an idle loop still had the
    //  browser do a whole frame's work on every refresh of the screen)
    effect(onCleanup => {
      if (!this.running() || !this.theme()) return;
      this.last = 0;
      const tick = (t: number) => {
        this.raf = requestAnimationFrame(tick);
        this.frame(t);
      };
      this.raf = requestAnimationFrame(tick);
      onCleanup(() => cancelAnimationFrame(this.raf));
    });
    destroyRef.onDestroy(() => {
      fireworksShow.set(null);
      cancelAnimationFrame(this.raf);
      removeEventListener('pointerdown', this.wake);
      removeEventListener('keydown', this.wake);
      leaveRoom();
    });
    // browsers only allow sound after the visitor has touched the page
    addEventListener('pointerdown', this.wake);
    addEventListener('keydown', this.wake);
  }

  /* ---------- sound: a show heard from indoors, through closed glass ----------
     Synthesized live (Web Audio), like the knock on the window: nothing is
     loaded. Everything goes through one low-pass (the glass takes the top
     end off) at a low level, so it sits under the radio: a distant, soft
     THUD per burst that arrives a moment after the flash (sound is slower
     than light), with a fainter roll-off echo off the hills; a barely-there
     pop when a shell leaves the tube; a faint crackle after a crackle shell.
     Panned a little left / right with the burst. Silent until the visitor
     has clicked or typed (autoplay rules). SOUND_LEVEL = 0 switches it off. */
  private readonly wake = () => { if (audio?.state === 'suspended') void audio.resume(); };

  /** The audio graph, once the page may make sound; undefined until then. */
  private static sound(): AudioContext | undefined {
    if (!SOUND_LEVEL || typeof AudioContext === 'undefined') return undefined;
    if (!audio) {
      // don't even create it before a gesture (it would start suspended and warn)
      if ((navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive === false) return undefined;
      try {
        const ctx = audio = new AudioContext();
        bus = ctx.createGain();
        bus.gain.value = SOUND_LEVEL;
        glass = ctx.createBiquadFilter();           // closed window: no top end
        glass.type = 'lowpass'; glass.frequency.value = 620; glass.Q.value = 0.5;
        const limit = ctx.createDynamicsCompressor();     // a finale must not get loud
        limit.threshold.value = -24; limit.ratio.value = 8; limit.attack.value = 0.004; limit.release.value = 0.3;
        const doors = throughDoors(openAir()); bus.gain.value = doors.level; glass.frequency.value = doors.cutoff;
        bus.connect(glass).connect(limit).connect(speaker(ctx));
        const len = ctx.sampleRate * 2;
        noise = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      } catch { return undefined; }
    }
    return audio.state === 'running' ? audio : undefined;
  }

  /** A burst of filtered noise: `f0` -> `f1` Hz low-pass sweep, `dur` s long. */
  private static rumble(ctx: AudioContext, out: AudioNode, at: number, gain: number, f0: number, f1: number, dur: number): void {
    const src = ctx.createBufferSource();
    src.buffer = noise!;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(f0, at);
    lp.frequency.exponentialRampToValueAtTime(f1, at + dur * 0.7);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(lp).connect(g).connect(out);
    src.start(at, Math.random() * 0.9, dur + 0.05);
  }

  /** A shell bursting at scene x, apparent size `sc` (nearer = a bit louder). */
  static boom(x: number, sc: number, crackle: boolean): void {
    if (muted) return;                             // the silent catch-up on return
    const ctx = this.sound();
    if (!ctx || !bus) return;
    const at = ctx.currentTime + SOUND_LAG + rand(0, 0.05);
    const out = ctx.createStereoPanner();
    out.pan.value = Math.max(-0.5, Math.min(0.5, (x - LAUNCH[0]) / 320));
    out.connect(bus);
    const vol = (0.55 + 0.45 * sc) * rand(0.75, 1);
    // the thud you feel more than hear
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.frequency.setValueAtTime(rand(62, 78), at);
    o.frequency.exponentialRampToValueAtTime(36, at + 0.3);
    og.gain.setValueAtTime(0.0001, at);
    og.gain.exponentialRampToValueAtTime(0.9 * vol, at + 0.01);
    og.gain.exponentialRampToValueAtTime(0.0001, at + 0.42);
    o.connect(og).connect(out);
    o.start(at); o.stop(at + 0.45);
    this.rumble(ctx, out, at, 0.55 * vol, 520, 90, rand(0.8, 1.2));               // its body
    this.rumble(ctx, out, at + rand(0.3, 0.45), 0.16 * vol, 240, 70, 1.3);        // rolling off the hills
    // (doors open: the front of the boom, which the glass rounds off: the same low noise, a little higher, gone in a moment)
    const v = openAir();
    if (v > 0) {
      this.rumble(ctx, out, at, 0.34 * v * vol, 1500, 170, 0.34);
      this.rumble(ctx, out, at + rand(0.5, 0.75), 0.1 * v * vol, 700, 120, 1.6);     // and its roll along the shore
    }
    if (crackle) {
      // a faint fizz of tiny pops as the stars burn out
      const src = ctx.createBufferSource();
      src.buffer = noise!;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.value = 900;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, at);
      for (let i = 0, t = at + 0.25; i < 34; i++, t += rand(0.012, 0.05)) {
        // (doors open: a soft patter. Its bare clicks were made for the closed window to swallow, and are harsh without it)
        if (v > 0) { g.gain.setTargetAtTime(rand(0.1, 0.32) * vol, t, 0.0015); g.gain.setTargetAtTime(0, t + 0.004, 0.005); continue; }
        g.gain.setValueAtTime(rand(0.5, 1.6) * vol, t);
        g.gain.setValueAtTime(0, t + 0.006);
      }
      src.connect(hp).connect(g).connect(out);
      src.start(at + 0.2, Math.random() * 0.5, 1.4);
    }
  }

  /** The lift charge: a small dull pop from the launch site. */
  static thump(): void {
    if (muted) return;                             // the silent catch-up on return
    const ctx = this.sound();
    if (!ctx || !bus) return;
    const at = ctx.currentTime + SOUND_LAG;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(105, at);
    o.frequency.exponentialRampToValueAtTime(52, at + 0.07);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.2, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.11);
    o.connect(g).connect(bus);
    o.start(at); o.stop(at + 0.13);
  }

  private frame(t: number): void {
    const el = this.canvas()?.nativeElement;
    const theme = this.theme();
    if (!el || !theme) { this.last = t; return; }
    const dt = Math.min(0.05, this.last ? (t - this.last) / 1000 : 0.016);
    this.last = t;
    if (document.hidden) return;

    // size the canvas to its box (device pixels)
    const wide = windows > 0; if (wide !== this.wasWide) this.lay(wide);
    const dpr = Math.min(2, devicePixelRatio || 1);
    // (while the visitor looks elsewhere the desk is not laid out: its canvas keeps the size it had, or gets the view's)
    const box = wide ? WIDE : MAIN, view = this.stageWidth(el) * box[2] / 1670, cw = sizeOf(el).w || view;
    const w = Math.round(cw * dpr), h = Math.round(cw * box[3] / box[2] * dpr);
    if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
    const ctx = el.getContext('2d');
    if (!ctx || !w) return;
    const k = w / box[2];                                // scene px -> canvas px

    while (heard.length && heard[0].t <= t) {              // the ones heard from the other page
      const h = heard.shift()!;
      if (h.t > t - 200) this.launch(theme, h.boost, h.fan);
    }
    schedule(t, theme, (boost, fan) => this.launch(theme, boost, fan));

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(1, 0, 0, 1, -box[0] * k, -box[1] * k);     // (everything below is drawn in scene px x k)
    ctx.globalCompositeOperation = 'lighter';

    // sky glow from each burst (NOT reflected: drawn before the stars, and the
    // reflection copies a stars-only snapshot taken below)
    this.flashes = this.flashes.filter(f => (f.life -= dt) > 0);
    for (const f of this.flashes) {
      const a = Math.max(0, f.life / 0.45) ** 2 * 0.22;
      const g = ctx.createRadialGradient(f.x * k, f.y * k, 0, f.x * k, f.y * k, f.r * k);
      g.addColorStop(0, hexA(f.col, a));
      g.addColorStop(1, hexA(f.col, 0));
      ctx.fillStyle = g;
      ctx.fillRect((f.x - f.r) * k, (f.y - f.r) * k, f.r * 2 * k, f.r * 2 * k);
    }

    // the launch site lighting up: the lift charge throws a quick warm
    // flash over the ground and buildings around it, gone in ~0.3 s
    this.muzzles = this.muzzles.filter(m => (m.life -= dt) > 0);
    for (const m of this.muzzles) {
      const a = (m.life / m.max) ** 1.6 * m.power;
      const [lx, ly] = LAUNCH, R = 44;
      ctx.save();
      ctx.translate(lx * k, ly * k);
      ctx.scale(1, 0.62);                                 // light lying on the ground
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R * k);
      g.addColorStop(0, `rgba(255, 214, 160, ${(0.6 * a).toFixed(3)})`);
      g.addColorStop(0.3, `rgba(255, 176, 104, ${(0.24 * a).toFixed(3)})`);
      g.addColorStop(1, 'rgba(255, 150, 80, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(-R * k, -R * k, R * 2 * k, R * 2 * k);
      ctx.restore();
      ctx.fillStyle = `rgba(255, 244, 222, ${Math.min(1, a * 1.1).toFixed(3)})`;   // the flash itself
      ctx.beginPath(); ctx.arc(lx * k, (ly - 1) * k, 2.6 * k, 0, Math.PI * 2); ctx.fill();
    }

    // shells in flight: a dim ember with a short tail along its arc, at one
    // steady speed, growing or shrinking with distance. SUBTLE (Robb, Dec 30
    // 2026): thin, short and faint, just enough to lead the eye to the burst
    this.rockets = this.rockets.filter(r => {
      r.t += dt;
      const u = Math.min(1, r.t / r.T);
      const f = u * PATH_N, i = Math.min(PATH_N - 1, Math.floor(f)), w = f - i;
      const x = r.xs[i] + (r.xs[i + 1] - r.xs[i]) * w, y = r.ys[i] + (r.ys[i + 1] - r.ys[i]) * w;
      const vx = (r.xs[i + 1] - r.xs[i]) * PATH_N / r.T, vy = (r.ys[i + 1] - r.ys[i]) * PATH_N / r.T;
      const sc = 1 + (r.sc - 1) * u ** 1.3;
      const tx = x - vx * 0.07, ty = y - vy * 0.07;
      const a = 0.12 + 0.2 * (1 - u);                     // the tail burns down on the way
      const tg = ctx.createLinearGradient(x * k, y * k, tx * k, ty * k);
      tg.addColorStop(0, `rgba(255, 230, 180, ${a.toFixed(3)})`);
      tg.addColorStop(1, 'rgba(255, 160, 80, 0)');
      ctx.strokeStyle = tg;
      ctx.lineWidth = 0.85 * sc * k;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x * k, y * k); ctx.lineTo(tx * k, ty * k); ctx.stroke();
      if (u >= 1) { this.burst(r); return false; }
      return true;
    });

    // stars
    this.sparks = this.sparks.filter(s => {
      s.life -= dt;
      if (s.life <= 0) return false;
      s.px = s.x; s.py = s.y;
      const d = Math.exp(-s.drag * dt);
      s.vx *= d; s.vy = s.vy * d + s.g * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
      const f = s.life / s.max;                           // 1 -> 0
      let a = f < 0.35 ? f / 0.35 : 1;
      if (s.twinkle && f < 0.6) a *= Math.random() < 0.5 ? 0.25 : 1;
      // fade in as it spreads from the burst point: stacked there, the stars
      // summed into a solid white disc
      a *= Math.min(1, Math.hypot(s.x - s.ox, s.y - s.oy) / s.reach) ** 2;
      if (a <= 0.02) return true;
      if (s.trail > 0) {
        ctx.strokeStyle = hexA(s.col, a * 0.6);
        ctx.lineWidth = s.size * 0.8 * k;
        ctx.beginPath();
        ctx.moveTo(s.x * k, s.y * k);
        ctx.lineTo((s.x - s.vx * s.trail) * k, (s.y - s.vy * s.trail) * k);
        ctx.stroke();
      }
      const rr = s.size * k * (0.6 + 0.4 * f);
      ctx.fillStyle = hexA(s.col, a * 0.12);              // soft glow around each star
      ctx.beginPath(); ctx.arc(s.x * k, s.y * k, rr * 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = hexA(s.col, a);
      ctx.beginPath(); ctx.arc(s.x * k, s.y * k, rr, 0, Math.PI * 2); ctx.fill();
      // white-hot just after the burst, but only once the stars have spread
      // (stacked at the burst point they summed into a solid white disc)
      const spread = Math.hypot(s.vx, s.vy) < 55;
      if (f > 0.8 && f < 0.93 && !spread) {
        ctx.fillStyle = `rgba(255, 250, 235, ${((0.93 - f) / 0.13 * 0.45 * a).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(s.x * k, s.y * k, rr * 0.7, 0, Math.PI * 2); ctx.fill();
      }
      return s.y < FLOOR_Y;
    });

    // the copy seen through the curtain
    const tc = this.through()?.nativeElement;
    if (tc) {
      const tw = Math.round(THRU[2] * k), th = Math.round(THRU[3] * k);
      if (tc.width !== tw || tc.height !== th) { tc.width = tw; tc.height = th; }
      const t2 = tc.getContext('2d');
      if (t2) {
        t2.clearRect(0, 0, tw, th);
        // THE WEAVE bends the light: fine sideways ripples that change quickly down the fabric and slowly across it.
        // The copy is laid in thin level bands, each slid sideways by a fixed amount for its height (two unrelated
        // waves, +-4 scene px). It was an SVG turbulence + displacement filter; this is a few dozen copies of a strip.
        const band = Math.max(2, Math.round(1.6 * k)), ox = (box[0] - THRU[0]) * k, oy = (box[1] - THRU[1]) * k;
        for (let y = 0; y < th; y += band) {
          const sy = y - oy;
          if (sy + band <= 0 || sy >= h) continue;
          const yy = y / k, off = (2.6 * Math.sin(yy * 0.83 + 1.3) + 1.6 * Math.sin(yy * 2.07 + 4.1)) * k;
          t2.drawImage(el, 0, sy, w, band, ox + off, y, w, band);
        }
      }
    }

    // the reflection: each star mirrored about the far water line (squashed
    // by the viewing angle) and smeared DOWN the water toward the viewer, the
    // way rippled water stretches a light into a streak; the streak is longer
    // the nearer the water is. Stars only: no sky glow, no rockets (reflecting
    // the broad glow lit a visible patch of water).
    const rc = this.reflection()?.nativeElement;
    if (rc) {
      const rb = wide ? WIDE_REFL : REFL, rw = Math.round(rb[2] * k), rh = Math.round(rb[3] * k);
      if (rc.width !== rw || rc.height !== rh) { rc.width = rw; rc.height = rh; }
      const r2 = rc.getContext('2d');
      if (r2) {
        r2.setTransform(1, 0, 0, 1, 0, 0);
        r2.clearRect(0, 0, rw, rh);
        r2.setTransform(1, 0, 0, 1, -rb[0] * k, -rb[1] * k);
        r2.globalCompositeOperation = 'lighter';
        // each burst also throws a brief, faint wash of its colour over the
        // bay (wide and flat, so a shell over the town still touches the
        // water). Kept far weaker than the sky glow: mirroring that at full
        // strength lit a visible patch. WATER_GLOW = 0 switches it off.
        for (const f of this.flashes) {
          const a = Math.max(0, f.life / 0.45) ** 2 * WATER_GLOW;
          if (a <= 0.004) continue;
          const gy = WATER_Y + SQUASH * (WATER_Y - f.y), R = 150;
          r2.save();
          r2.translate(f.x * k, gy * k);
          r2.scale(1, 0.55);
          const g = r2.createRadialGradient(0, 0, 0, 0, 0, R * k);
          g.addColorStop(0, hexA(f.col, a));
          g.addColorStop(1, hexA(f.col, 0));
          r2.fillStyle = g;
          r2.fillRect(-R * k, -R * k, R * 2 * k, R * 2 * k);
          r2.restore();
        }
        for (const s of this.sparks) {
          const f = s.life / s.max;
          const a = (f < 0.35 ? f / 0.35 : 1) * Math.min(1, Math.hypot(s.x - s.ox, s.y - s.oy) / s.reach) ** 2;
          if (a <= 0.02) continue;
          const ry = WATER_Y + SQUASH * (WATER_Y - s.y);    // y' = WATER + SQUASH * (WATER - y)
          // RIPPLING WATER: each reflection is nudged sideways and a little up and down by where it lies on the water
          // and by the time, on two slow waves (it was an animated SVG displacement filter, costly in Safari)
          const rx = s.x + 2.2 * Math.sin(ry * 0.9 + t * 0.0021 + s.x * 0.05) + 1.2 * Math.sin(ry * 2.1 - t * 0.0034), rj = 0.9 * Math.sin(s.x * 0.31 + t * 0.0027);
          if (ry < WATER_Y || ry > (wide ? WIDE_REFL[1] + WIDE_REFL[3] : FLOOR_Y + 12)) continue;
          const len = 3 + (ry - WATER_Y) * 0.14;            // scene px: 3 far out, ~18 near
          const sw = s.size * 1.3;
          r2.fillStyle = hexA(s.col, a * 0.34);             // the long faint smear
          r2.fillRect((rx - sw / 2) * k, (ry + rj - len * 0.3) * k, sw * k, len * k);
          r2.fillStyle = hexA(s.col, a * 0.8);              // its bright core
          r2.fillRect((rx - sw / 2) * k, (ry + rj - len * 0.1) * k, sw * k, len * 0.38 * k);
        }
      }
    }
  }

  /** Fire one shell. `boost` scales its size (finale shells are bigger);
   *  `fan` (-1 far left .. +1 far right) fixes where it arcs to. */
  private launch(theme: 'new-year' | 'july-4', boost = 1, fan?: number): void {
    const kinds: Kind[] = theme === 'new-year'
      ? ['peony', 'chrys', 'willow', 'willow', 'ring', 'crackle', 'chrys']
      : ['peony', 'peony', 'chrys', 'ring', 'crackle', 'willow'];
    const kind = pick(kinds);
    const pal = PALETTES[theme];
    const c1 = pick(pal);
    const cols = Math.random() < 0.35 ? [c1, pick(pal)] : [c1];

    // which way the mortar leans, seen from above: 0 = right (over the
    // ocean), 90 deg = away from the viewer, 180 = left, 270 = toward the
    // viewer. `lean` = how far off vertical (most shells go nearly straight up).
    const dir = rand(0, Math.PI * 2);
    // about a third never curve at all: straight up, burst right above the site
    const lean = Math.random() < 0.32 ? 0 : Math.sqrt(rand(0.12, 1));
    // about one shell in seven heads for the window frame on purpose: it
    // bursts at or just behind it, high up, so only part of the burst is
    // seen and its stars carry over into the middle window
    const carry = fan === undefined && Math.random() < CARRY_SHARE;
    const side = carry ? 1 : fan ?? Math.cos(dir) * lean; // -1 left .. +1 right
    const depth = carry ? rand(0.35, 0.8) : fan === undefined ? -Math.sin(dir) * lean : rand(-0.1, 0.5);   // -1 away .. +1 toward the viewer
    // perspective: a shell coming toward the viewer looks bigger and climbs
    // higher in the window; one going away looks smaller and tops out lower
    const sc = 1 + 0.34 * depth;
    const r = rand(30, 52) * (kind === 'willow' ? 1.15 : 1) * sc * boost;   // sized to the narrow window
    const [lx, ly] = LAUNCH;
    const x0 = lx + rand(-2.5, 2.5), y0 = ly + rand(-1, 1);
    // how high it tops out, then the arc that gets it there; a path that
    // would leave the window sideways is flown again with less lean
    const rise = y0 - Math.max(r * 0.75 + 8, rand(88, 132) - depth * 52);
    let path = flightPath(side, rise);
    const reach = Math.abs(path.xs[PATH_N]), limit = carry ? rand(178, 215) : side < 0 ? DRIFT_LEFT : DRIFT_RIGHT;
    if (reach > limit) path = flightPath(side * limit / reach, rise);
    for (let i = 0; i <= PATH_N; i++) { path.xs[i] += x0; path.ys[i] = y0 - path.ys[i]; }
    // one speed for every shell, all the way: a straight one is up in
    // ~1.1-1.9 s, a wide arc is a longer trip and takes up to ~3 s
    const T = path.length / SHELL_SPEED;
    this.rockets.push({ t: 0, T, xs: path.xs, ys: path.ys, sc, kind, cols, r, gold: theme === 'new-year' });

    // the lift charge: the site lights up, and a few embers spit out of the tube
    this.muzzles.push({ life: 0.32, max: 0.32, power: rand(0.75, 1) });
    Fireworks.thump();
    for (let i = 0; i < 9; i++) {
      const ang = -Math.PI / 2 + rand(-0.5, 0.5), sp = rand(18, 70);   // straight up, as the shell leaves
      const life = rand(0.18, 0.42);
      this.sparks.push({
        x: x0, y: y0, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, ox: x0, oy: y0, reach: 1.5,
        life, max: life, col: pick(['#ffd9a0', '#ffc070', '#ffe8c4']), size: rand(0.6, 0.95),
        trail: 0.05, drag: 3.2, g: 60, twinkle: false,
      });
    }
  }

  private burst(r: Rocket): void {
    const n = r.kind === 'ring' ? 60 : r.kind === 'willow' ? 110 : r.kind === 'crackle' ? 90 : 130;
    const speed = r.r * 1.55;                         // reaches ~radius r before drag stops it
    const tilt = rand(0, Math.PI);
    const x = r.xs[PATH_N], y = r.ys[PATH_N], sc = r.sc;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + rand(-0.05, 0.05);
      // a sphere seen from afar: spread the stars over the disc, denser at the rim
      let sp = speed * (r.kind === 'ring' ? 1 : Math.sqrt(rand(0.15, 1)));
      let vx = Math.cos(ang) * sp, vy = Math.sin(ang) * sp;
      if (r.kind === 'ring') { vx *= 0.75; vy *= (Math.abs(Math.cos(tilt)) * 0.6 + 0.25) * 0.75; }
      const col = r.kind === 'willow' && r.gold ? pick(['#ffcf6e', '#ffd98c', '#ffbf55']) : r.cols[i % r.cols.length];
      const willow = r.kind === 'willow';
      const life = willow ? rand(2.4, 3.4) : rand(1.1, 1.8);
      this.sparks.push({
        x, y, vx, vy, ox: x, oy: y, reach: r.r * 0.55,
        life, max: life,
        col, size: (willow ? 1.1 : rand(1.3, 1.9)) * sc,
        trail: r.kind === 'chrys' || willow ? 0.13 : 0.06,
        drag: willow ? 1.9 : 1.6, g: (willow ? 34 : 26) * sc,
        twinkle: r.kind === 'crackle' || (willow && Math.random() < 0.4),
      });
    }
    this.flashes.push({ x, y, r: r.r * 2.6, life: 0.45, col: r.cols[0] });
    Fireworks.boom(x, sc, r.kind === 'crackle');
  }
}

function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}
