import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, afterRenderEffect, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { BIRDS_MS, DeskStateService, birdPath } from '../desk-state.service';
import { AIR } from './air.data';
import { SHOW_BOXES, fireworksShow, showFromBalcony, showTheme } from '../fireworks/fireworks';
import { PALM_LIGHTS } from '../palm-lights/palm-lights.data';
import { OceanFlow } from '../ocean-flow/ocean-flow';
import { Sailboat } from '../sailboat/sailboat';
import { onTick, steady } from '../scene-clock';
import { seasonalShown } from '../../seasonal';
import { HillTrees } from './hill-trees';
import { SkyPlane } from '../sky-plane/sky-plane';
import { SkySprites } from '../sky-sprites/sky-sprites';
import { GlassDrops } from '../weather/glass-drops';
import type { Weather, WorldStrike } from '../weather/weather';

/* THE WORLD OUTSIDE, seen from another window than the desk's (Robb: "it all needs to line up").
 *
 * There is ONE world: one boat, one plane, one flight of birds, one drifting sky, one sea, one storm. The desk scene's own
 * components keep it, on wall-clock time at module scope, whether or not anybody looks. This component is another WINDOW
 * onto it, in the desk scene's coordinates (1670 px = 90 degrees, horizon at row 193), placed where it is seen from there:
 *
 *  south    the music room's window looks along the hillside: the room's own picture, two of its trees moving, with the desk's
 *           clouds over the ridge, on their way to its window, and the weather on it.
 *  balcony  the living room looks the same way as the desk, 16 ft further along the wall. What is far away (sea, boat, plane,
 *           sky, coast) stands at the SAME place against the horizon; what is near moves to the left: the three palms and
 *           the birds. All of it is behind the room's cut-out picture. The horizon is 202 px lower in that view.
 *  bed      the bedroom's window: the same, 33 ft along the wall. Its shade, curtains and sill hide what this world has no picture of.
 *  rail     standing at the balcony's rail: nothing before it, the WHOLE coast (rooms/coast-<time>.webp, coast/build.py) and ten feet nearer to the palms.
 *  north, hillside   to the right and to the left from there: round the corner of that view, along the coast.
 *  pane     the window beside the desk looks north: it shows the piece of the world PAST the desk's right edge, turned
 *           round the corner, exactly as the desk swings away in a turn. A boat leaving the desk's right edge comes in there. */
const PX = 1 / 16.7;                                     // scene px -> cqw
const PLATE = { x: 280, y: -90, w: 1240, h: 650 };       // rooms/out-<time>.webp (artifacts/apartment/make-outside.py)
/** How much further left near things stand from the balcony, px: 15.8 ft of wall over their distance. */
const PALM_SHIFT = -122, BIRD_SHIFT = -130;
/** ... and from the bedroom, 33.3 ft along it. */
const BED_PALMS = -257, BED_BIRDS = -274;
/** From the balcony's rail the palms are ten feet nearer (of some 108). */
const NEARER = 1.1;
/** The desk's three palms from here: crown hub, foot, size (their crowns are the picture of the middle one). */
const PALMS = [
  { hub: [1128, 92], foot: [1096, 474], size: 1.12, flip: true, sway: 2.4, dur: 6, delay: 0 },
  { hub: [1277, 106], foot: [1247, 480], size: 1, flip: false, sway: 2, dur: 7.2, delay: -2.6 },
  { hub: [1374, 182], foot: [1336, 470], size: 0.84, flip: true, sway: 1.7, dur: 5.6, delay: -4.1 },
] as const;
const HUB = [77, 100], CROWN = [160, 186];
/** A palm's picture with the weather's haze IN it: evenly over the crown, thinning smoothly down the trunk. The haze of the far
 *  view cannot be laid over the palms: it changes colour at the horizon, which drew the horizon across them (Robb). Drawn
 *  once and kept; the palms stay solid (see-through, the horizon would show in them too) and move on the compositor. */
const HAZED = new Map<string, Promise<string>>();
function hazed(src: string, air: string | undefined, trunk: boolean, wet: boolean): Promise<string> {
  const key = src + (air ?? '');
  let made = HAZED.get(key);
  if (!made) HAZED.set(key, made = (async () => {
    const im = new Image(); im.src = src; await im.decode();
    if (!air) return `url(${src})`;
    const stops = [...air.matchAll(/rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/g)].map(m => m.slice(1).map(Number)), [r, g, b, far] = stops[0];
    // (they are the nearest thing out there: never more than two thirds lost in it)
    const top = Math.min(far, 0.66), low = Math.min(stops[3][3], top * 0.85);
    const c = document.createElement('canvas'), w = c.width = im.naturalWidth, h = c.height = im.naturalHeight, x = c.getContext('2d')!;
    if (wet) { x.globalAlpha = 0.2; for (const [dx, dy] of [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2], [0.8, 0.8], [-0.8, -0.8]]) x.drawImage(im, dx, dy); x.globalAlpha = 0.75; }     // (softened by the rain)
    x.drawImage(im, 0, 0); x.globalAlpha = 1;
    const d = x.getImageData(0, 0, w, h), p = d.data, sat = wet ? 0.45 : 0.9;
    for (let i = 0; i < p.length; i += 4) {
      const a = trunk ? top + (low - top) * Math.floor(i / 4 / w) / h : top, l = 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2];
      p[i] = (l + (p[i] - l) * sat) * (1 - a) + r * a; p[i + 1] = (l + (p[i + 1] - l) * sat) * (1 - a) + g * a; p[i + 2] = (l + (p[i + 2] - l) * sat) * (1 - a) + b * a;
    }
    x.putImageData(d, 0, 0);
    const url = URL.createObjectURL(await new Promise<Blob>(ok => c.toBlob(q => ok(q!))));
    const ready = new Image(); ready.src = url; await ready.decode();
    return `url(${url})`;
  })());
  return made;
}

/** The crown's branches: overlapping wedges, each rocking on its own (as landing.ts palmBranches; keyframes in styles.scss). */
function branches(seed: number) {
  let r = seed * 9301 + 49297; const rnd = () => (r = (r * 233280 + 12345) % 2147483647) / 2147483647, n = 10, span = 360 / n, first = 90 - span / 2 - (n - 1) * span;
  return Array.from({ length: n }, (_, i) => {
    const a0 = first + i * span, last = i === n - 1, len = span + 40;
    return { wedge: `conic-gradient(from ${(a0 - 20 + 90).toFixed(1)}deg at ${HUB[0] / CROWN[0] * 100}% ${HUB[1] / CROWN[1] * 100}%, transparent 0deg, #000 10deg, #000 ${len - 10}deg, transparent ${len}deg)`,
      dur: `${(5.2 + rnd() * 4.2).toFixed(2)}s`, delay: `${(-rnd() * 9).toFixed(2)}s`, amp: last ? '0deg' : `${((rnd() < 0.5 ? -1 : 1) * (1.2 + rnd() * 1.4)).toFixed(2)}deg`,
      lean: last ? '0' : (-Math.sin((a0 + span / 2) * Math.PI / 180)).toFixed(2), fdur: `${(1.5 + rnd() * 1.3).toFixed(2)}s`, fdelay: `${(-rnd() * 3).toFixed(2)}s`, famp: last ? '0' : (0.6 + 0.4 * rnd()).toFixed(2) };
  });
}

/** The December lights (tag palm-lights) on the same palms. Crown: the desk's own bulbs of the middle palm, whose picture all
 *  three crowns are, sorted by the branch they sit on so they toss with it. Trunk: the desk's strand (palm-trunk-lights.ts),
 *  wound round each of the four pieces, from the undergrowth up. [x %, y %, brightness, number] of the crown / the piece. */
type Bulb = readonly [number, number, number, number];
const CROWN_BULBS: readonly Bulb[][] = (() => {
  const out: Bulb[][] = Array.from({ length: 10 }, () => []);
  PALM_LIGHTS['2'].forEach(([bx, by, b], i) => {
    const x = 1207.4 + bx * 1.503 - 1200, y = 13.2 + by * 1.7032 - 6;         // (that layer's box on the desk -> this picture)
    const a = Math.atan2(y - HUB[1], x - HUB[0]) * 180 / Math.PI;
    out[Math.floor((((a + 252) % 360 + 360) % 360) / 36) % 10].push([x / CROWN[0] * 100, y / CROWN[1] * 100, b, i]);
  });
  return out;
})();
function trunkBulbs(piece: number, seed: number): Bulb[][] {
  const out: Bulb[][] = [[], [], [], []];
  for (let i = 0, up = 48; up < piece * 4 - 4; i++, up += 14 / 8) {
    const a = i * Math.PI / 4 + seed * 1.7, depth = Math.cos(a), k = Math.floor(up / piece);
    if (depth > -0.15) out[k].push([50 + 3.4 * Math.sin(a) / 12 * 100, 100 - (up - k * piece) / piece * 100, 0.4 + 0.5 * Math.max(0, depth), i + seed * 5]);
  }
  return out;
}

@Component({
  selector: 'app-outside',
  imports: [HillTrees, NgTemplateOutlet, OceanFlow, Sailboat, SkyPlane, SkySprites],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.whole]': 'whole()', '[class]': 'west() ? "west " + view() : view()', '[attr.data-time]': 'time()', '[attr.data-wx]': 'weather()', '[class.windy]': "weather() === 'wind' || weather() === 'storm'" },
  template: `
    <div class="glass">
      <div class="seen">
        @if (west()) {
          <div class="world">
            <div class="sky">@if (whole()) { <img class="overhead" [src]="'/sky/high-' + time() + '.webp'" alt="" /> }@for (src of skies(); track src) { <img [src]="src" alt="" /> }<app-sky-sprites [view]="view() === 'rail' ? 'tall' : 'wide'" [time]="time()" [starMinutes]="stars()" [hidden]="weather() === 'fog' || weather() === 'storm'" [speed]="weather() === 'wind' ? 4 : 1" [overcast]="weather() === 'rain'" /></div>
            <ng-container *ngTemplateOutlet="planes" />
            <!-- (further south than the plate reaches, seen only from the kitchen through the office's door: the hills and the town go on, its own left end turned over) -->
            @if (view() === 'balcony') { @for (src of plates(); track src) { <img class="plate past" [src]="src" alt="" /> } }
            @for (src of plates(); track src) { <img class="plate" [src]="src" alt="" /> }
            @if (whole()) { <img class="plate all" [src]="'/rooms/coast-' + time() + '.webp'" alt="" /> }
            <app-ocean-flow [view]="view() === 'rail' ? 'rail' : 'wide'" [time]="time()" [storm]="rough() * 0.4" [grey]="weather() === 'storm'" />
            @if (show()) { <canvas #water class="show wet"></canvas><canvas #fire class="show"></canvas> }
            <app-sailboat [open]="true" [time]="time()" [away]="weather() === 'storm' || weather() === 'fog'" [windy]="weather() === 'wind'" />
            <ng-container *ngTemplateOutlet="birds" />
          </div>
        } @else if (side()) {
          @for (src of plates(); track src) { <img class="along" [src]="src" alt="" /> }
          @if (time() === 'night') { <img class="along stars" [src]="'/rooms/stars-' + (view() === 'north' ? 'north' : 'south') + '.webp'" alt="" /> }
          @if (view() === 'hillside' && time() !== 'night') {
            <!-- the clouds on their way to the view west, behind the hills -->
            <div class="corner left"><app-sky-sprites view="before" [time]="time()" [hidden]="weather() === 'fog' || weather() === 'storm'" [speed]="weather() === 'wind' ? 4 : 1" [overcast]="weather() === 'rain'" /></div>
            @for (src of plates(); track src) { <img class="along land" [src]="src" alt="" /> }
          }
          <!-- (the fireworks' far left and its glow, round that corner) -->
          @if (show()) { <div class="corner left lights"><canvas #fire class="show"></canvas></div> }
          @if (view() === 'north') {
            <app-ocean-flow view="railn" [time]="time()" [storm]="rough() * 0.4" [grey]="weather() === 'storm'" />
            <div class="corner"><div class="world">
              @if (time() === 'evening' || time() === 'morning') { <app-sky-sprites view="beyond" [time]="time()" [hidden]="weather() === 'fog' || weather() === 'storm'" [speed]="weather() === 'wind' ? 4 : 1" [overcast]="weather() === 'rain'" /> }
              <ng-container *ngTemplateOutlet="planes" />
              <app-sailboat [open]="true" [time]="time()" [away]="weather() === 'storm' || weather() === 'fog'" [windy]="weather() === 'wind'" />
              <ng-container *ngTemplateOutlet="birds" />
            </div></div>
          }
        } @else if (view() === 'south') {
          <!-- the music room's window: the hillside, still, in the same air -->
          @for (src of plates(); track src) { <img class="copy" [src]="src" alt="" /> }
          @if (time() !== 'night') { <div class="over-hill"><app-sky-sprites view="south" [time]="time()" [hidden]="weather() === 'fog' || weather() === 'storm'" [speed]="weather() === 'wind' ? 4 : 1" [overcast]="weather() === 'rain'" /></div> }
          <!-- its palm and its big tree, in the wind -->
          <app-hill-trees [time]="time()" [windy]="weather() === 'wind' || weather() === 'storm'" />
        } @else {
          @for (src of plates(); track src) { <img class="copy" [src]="src" alt="" /> }
          <app-ocean-flow view="pane" [time]="time()" [storm]="rough()" [grey]="weather() === 'storm'" />
          <div class="corner"><div class="world">
            @if (time() === 'evening' || time() === 'morning') { <app-sky-sprites view="beyond" [time]="time()" [hidden]="weather() === 'fog' || weather() === 'storm'" [speed]="weather() === 'wind' ? 4 : 1" [overcast]="weather() === 'rain'" /> }
            <ng-container *ngTemplateOutlet="planes" />
            <app-sailboat [open]="true" [time]="time()" [away]="weather() === 'storm' || weather() === 'fog'" [windy]="weather() === 'wind'" />
            <ng-container *ngTemplateOutlet="birds" />
          </div></div>
        }
      </div>
      <!-- the weather between here and there -->
      <div class="air">
        <i class="clouds"></i><i class="tint" [style.background]="tint()"></i>
        <i class="glow" #glow [style.--fx]="strike().x + '%'" [style.--fy]="strike().y + '%'"></i><i class="lit" #lit></i>
        <svg class="bolt" #bolt viewBox="0 0 1670 941" preserveAspectRatio="none">@for (d of strike().bolt; track $index) { <path [attr.d]="d" [attr.stroke-width]="$first ? 1.7 : 0.9" [attr.opacity]="$first ? 1 : 0.7" /> }</svg>
      </div>
      <!-- the palms are NEAR: in front of the far haze (and of the lightning: silhouettes), with an even haze of their own (hazed) -->
      @if (west()) {
        <div class="world">
            @for (p of palms(); track $index) {
              <div class="palm" [style.left.cqw]="p.x" [style.top.cqw]="p.y" [style.rotate.deg]="p.lean" [style.--h]="p.h" [style.--dur]="p.dur" [style.--delay]="p.delay" [style.--late]="p.late">
                <ng-container *ngTemplateOutlet="trunk; context: { $implicit: p, k: 0 }" />
              </div>
            }
        </div>
      }
      <div class="air"><canvas #rain></canvas></div>
    </div>
    @if (view() === 'bed' || view() === 'pane' || view() === 'south') { <canvas #drops class="drops"></canvas> }
    @if (west() || side()) { <i class="hour mul"></i><i class="hour dodge"></i> }

    <ng-template #planes>
      <app-sky-plane route="east" [open]="true" [time]="time()" [storm]="weather() === 'storm'" /><app-sky-plane route="west" [open]="true" [time]="time()" [storm]="weather() === 'storm'" />
    </ng-template>
    <ng-template #birds>
      @if (flight(); as f) {
        <div class="birds">@for (b of f.starts; track $index) { @if (f.actives[$index]) { <img class="bird" [attr.data-i]="$index" [src]="['/bird.webp?v=8', '/bird2.webp?v=2', '/bird3.webp?v=1'][$index]" [style.width.cqw]="[0.63, 0.576, 0.46][$index]" alt="" /> } }</div>
      }
    </ng-template>
    <!-- a trunk is four pieces, each standing on the one below and leaning a little further: it bends, and carries its crown -->
    <ng-template #trunk let-p let-k="k">
      <i class="tr" [style.--sway]="[0.1, 0.2, 0.3, 0.4][k] * p.sway + 'deg'" [style.background-image]="pics().trunk" [style.background-position-y.%]="100 - k * 33.33">
        @if (palmLights()) { @for (b of p.bulbs[k]; track b[3]) { <b [class]="'bulb small t' + b[3] % 3" [style.left.%]="b[0]" [style.top.%]="b[1]" [style.--b]="b[2]" [style.animation-delay.s]="-(b[3] * 0.618 % 1) * 4"></b> } }
        @if (k < 3) { <ng-container *ngTemplateOutlet="trunk; context: { $implicit: p, k: k + 1 }" /> }
        @else {
          <span class="crown" [style.scale]="(p.flip ? -p.size : p.size) + ' ' + p.size">
            @for (b of p.branches; track $index) {
              <i class="branch" [style.background-image]="pics().crown" [style.--wedge]="b.wedge" [style.--dur]="b.dur" [style.--delay]="b.delay" [style.--amp]="b.amp" [style.--lean]="p.flip ? -b.lean : b.lean"
                 [style.--fdur]="b.fdur" [style.--fdelay]="b.fdelay" [style.--famp]="b.famp"></i>
            }
            @if (palmLights()) {
              @for (b of p.branches; track $index) {
                <i class="lights" [style.--dur]="b.dur" [style.--delay]="b.delay" [style.--amp]="b.amp" [style.--lean]="p.flip ? -b.lean : b.lean" [style.--fdur]="b.fdur" [style.--fdelay]="b.fdelay" [style.--famp]="b.famp">
                  @for (l of crownBulbs[$index]; track l[3]) { <b [class]="'bulb t' + (l[3] + p.nth) % 3" [style.left.%]="l[0]" [style.top.%]="l[1]" [style.--b]="l[2]" [style.animation-delay.s]="-((l[3] + p.nth) * 0.618 % 1) * 4"></b> }
                </i>
              }
            }
          </span>
        }
      </i>
    </ng-template>
  `,
  styleUrl: './outside.scss',
})
export class Outside {
  readonly view = input.required<'balcony' | 'bed' | 'pane' | 'south' | 'rail' | 'north' | 'hillside'>();
  /** The windows that look the way the desk's does, further along the wall. */
  protected readonly west = computed(() => this.view() === 'balcony' || this.view() === 'bed' || this.view() === 'rail');
  /** Seen from the balcony's rail, along the coast to either side. */
  protected readonly side = computed(() => this.view() === 'north' || this.view() === 'hillside');
  /** Somebody is on the way out to the rail: the coast that the roof, walls and floor hid is seen as they pass. */
  readonly whole = input(false);
  readonly time = input.required<'morning' | 'afternoon' | 'evening' | 'night'>();
  readonly weather = input.required<Weather>();
  /** The picker's time (minutes) or null = live: where the stars stand. */
  readonly stars = input<number | null>(null);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly state = inject(DeskStateService);
  protected readonly flight = computed(() => (this.weather() === 'storm' ? null : this.state.birds()));
  protected readonly rough = computed(() => (this.weather() === 'storm' || this.weather() === 'wind' ? 1 : 0));
  protected readonly tint = computed(() => {
    const air = AIR[`${this.weather()}-${this.time()}`]?.[this.west() || this.side() ? 0 : 1] ?? 'none';
    // (over the hillside no change at the sea's horizon: it drew a line across the hills)
    return this.view() === 'south' || this.view() === 'hillside' ? air.replace(/rgba\([^)]*\) 34\.\d%, /g, '') : air;
  });
  protected readonly strike = signal<{ x: number; y: number; bolt: string[] }>({ x: 50, y: 8, bolt: [] });
  /** The picture on show and, while a new time of day dissolves in over it, the one before. */
  private last: string[] = [];
  protected readonly plates = computed(() => {
    const src = `/rooms/${{ balcony: 'out', bed: 'out', pane: 'office-n', south: 'music-s', rail: 'coast', north: 'coast-north', hillside: 'coast-south' }[this.view()]}-${this.time()}.webp`;
    return (this.last = this.last.at(-1) === src ? this.last : [...this.last.filter(s => s !== src).slice(-1), src]);
  });
  private lastSky: string[] = [];
  protected readonly skies = computed(() => { const w = this.weather(), src = this.view() !== 'rail' ? `/sky/open-${this.time()}.webp` : `/sky/high-${this.time() === 'night' && (w === 'storm' || w === 'fog') ? 'moonless' : this.time()}.webp`; return (this.lastSky = this.lastSky.at(-1) === src ? this.lastSky : [...this.lastSky.filter(s => s !== src).slice(-1), src]); });
  protected readonly palms = computed(() => PALMS.map((p, i) => {
    // (the trunk's top is a little way up into the crown)
    const top = [p.hub[0] + 0.5, p.hub[1] + 48 * p.size], n = this.view() === 'rail' ? NEARER : 1, dx = (top[0] - p.foot[0]) * n, dy = (p.foot[1] - top[1]) * n;
    return { ...p, size: p.size * n, x: (835 + (p.foot[0] + (this.view() === 'bed' ? BED_PALMS : PALM_SHIFT) - 835) * n) * PX, y: (193 + (p.foot[1] - 193) * n) * PX, h: `${(Math.hypot(dx, dy) * PX / 4).toFixed(3)}cqw`, lean: Math.atan2(dx, dy) * 180 / Math.PI, dur: `${p.dur}s`, delay: `${p.delay}s`, late: `${i * 0.7}s`, branches: branches(i + 11), bulbs: trunkBulbs(Math.hypot(dx, dy) / 4, i), nth: i * 7 };
  }));

  protected readonly crownBulbs = CROWN_BULBS;
  protected readonly palmLights = computed(() => this.time() === 'night' && seasonalShown('palm-lights'));

  /** Fireworks over the bay: the desk's own show, copied frame by frame (its launch site is far off: the same place from here). */
  protected readonly show = computed(() => ((this.west() || this.view() === 'hillside') && showTheme() ? fireworksShow() : null));
  private readonly fire = viewChild<ElementRef<HTMLCanvasElement>>('fire');
  private readonly water = viewChild<ElementRef<HTMLCanvasElement>>('water');
  /** The palms' two pictures, as they look through the air between here and them. */
  protected readonly pics = signal({ crown: 'none', trunk: 'none' });
  /** Drops on the window beside the desk (that glass, view px: down to the sill), as on the desk's own. */
  private readonly drops = viewChild<ElementRef<HTMLCanvasElement>>('drops');
  private readonly glassBox = computed(() => (this.view() === 'south' ? [646, 359] : this.view() === 'bed' ? [1150, 590] : [272, 640]) as [number, number]);
  private readonly beads_ = computed(() => (this.view() === 'south' ? new GlassDrops([[1, 0, 197, 357], [218, 0, 429, 357], [446, 0, 645, 357]], 0.5) : this.view() === 'bed' ? new GlassDrops([[1, 0, 247, 588], [300, 0, 757, 588], [811, 0, 1149, 588]], 0.45) : new GlassDrops([[2, 0, 271, 560], [2, 560, 150, 610]], 0.37)));
  private get beads(): GlassDrops { return this.beads_(); }
  private readonly glow = viewChild.required<ElementRef<HTMLElement>>('glow');
  private readonly lit = viewChild.required<ElementRef<HTMLElement>>('lit');
  private readonly bolt = viewChild.required<ElementRef<SVGElement>>('bolt');
  private readonly rain = viewChild.required<ElementRef<HTMLCanvasElement>>('rain');

  constructor() {
    const gone = inject(DestroyRef);
    effect(stop => {
      if (!this.west()) return;
      const t = this.time(), air = AIR[`${this.weather()}-${t}`]?.[0], wet = this.weather() === 'rain' || this.weather() === 'storm';
      let old = false; stop(() => { old = true; });
      void Promise.all([hazed(`/rooms/palm-${t}.webp`, air, false, wet), hazed(`/rooms/palm-trunk-${t}.webp`, air, true, wet)]).then(([crown, trunk]) => { if (!old) this.pics.set({ crown, trunk }); });
    });
    // the birds, wherever on their way they are by now
    afterRenderEffect(() => {
      const f = this.flight(); if (!f) return;
      this.host.querySelectorAll<HTMLElement>('.bird').forEach(el => {
        if (el.getAnimations().length) return;
        const i = Number(el.dataset['i']), at = (p: { x: number; y: number }) => `translate(${p.x + (this.view() === 'bed' ? BED_BIRDS * PX : this.view() === 'balcony' || this.view() === 'rail' ? BIRD_SHIFT * PX : 0)}cqw, ${p.y * 0.5635}cqw)`, [a, b] = birdPath(i, f.starts[i]);
        el.animate([{ transform: at(a) }, { transform: at(b) }], { duration: BIRDS_MS, fill: 'both' }).currentTime = Date.now() - f.started;
      });
    });
    effect(stop => {
      const s = this.show(), f = this.fire()?.nativeElement, w = this.water()?.nativeElement; if (!s || !f) return; const [ox, oy] = this.view() === 'hillside' ? [520, 206] : [0, 0];      // (that plane's own corner)
      const copy = (from: HTMLCanvasElement, to: HTMLCanvasElement) => {
        if (!from.width) return;
        if (to.width !== from.width || to.height !== from.height) { to.width = from.width; to.height = from.height; }
        const g = to.getContext('2d')!; g.clearRect(0, 0, to.width, to.height); g.drawImage(from, 0, 0);
      };
      for (const [el, b] of [[f, SHOW_BOXES.main], [w, SHOW_BOXES.water]] as const) if (el) Object.assign(el.style, { left: `${(b[0] + ox) * PX}cqw`, top: `${(b[1] + oy) * PX}cqw`, width: `${b[2] * PX}cqw`, height: `${b[3] * PX}cqw` });
      showFromBalcony(true);
      const halt = onTick(() => { copy(s.main, f); if (w) copy(s.water, w); }, steady(60));
      stop(() => { halt(); showFromBalcony(false); });
    });
    // lightning: the desk's strikes (weather.ts), here at the same moment, from the same place, with the same flicker
    const on = (e: Event) => this.flash((e as CustomEvent<WorldStrike>).detail);
    window.addEventListener('world-strike', on);
    gone.onDestroy(() => window.removeEventListener('world-strike', on));
    let halt: (() => void) | undefined;
    afterNextRender(() => effectRain());
    const effectRain = () => { if (this.weather() === 'rain' || this.weather() === 'storm') halt ??= this.pour(); else { halt?.(); halt = undefined; } };
    let first = true;
    effect(() => { this.weather(); if (first) { first = false; return; } effectRain(); });
    gone.onDestroy(() => halt?.());
  }

  private flash(s: WorldStrike): void {
    if (this.weather() !== 'storm') return;
    // (on the desk a bolt over the middle goes down behind the monitor: here it is seen all the way to the water)
    const bolt = s.ground && s.x > 35 && s.x < 63 && s.bolt.length ? [`${s.bolt[0]} l${(s.x % 7) - 3},22 l${5 - (s.x % 9)},21 l${(s.x % 5) - 2},${28}`, ...s.bolt.slice(1)] : s.bolt;
    const pane = !this.west() && this.view() !== 'rail';
    this.strike.set({ x: pane ? 0 : s.x, y: s.y, bolt: pane ? [] : bolt });
    const k = pane ? (s.x > 60 ? 0.9 : 0.55) : 1, frames = (g: number): Keyframe[] => s.beats.map(([offset, o]) => ({ offset, opacity: Math.min(1, o * g) })), t = { duration: s.dur };
    requestAnimationFrame(() => requestAnimationFrame(() => {
      this.glow().nativeElement.animate(frames(s.power * k * (this.time() === 'night' ? 0.62 : 0.85)), t);      // (a bolt must stay the brightest thing in the sky)
      this.lit().nativeElement.animate(frames((this.time() === 'night' ? 0.3 : this.time() === 'evening' ? 0.34 : 0.26) * k * (s.seen ? 1 : 0.8)), t);
      if (s.seen && !pane) this.bolt().nativeElement.animate([{ opacity: 0, offset: 0 }, { opacity: 1, offset: 0.05 }, { opacity: 0.35, offset: 0.2 }, { opacity: s.again ? 0.9 : 0, offset: 0.33 }, { opacity: 0, offset: 0.5 }, { opacity: 0, offset: 1 }], t);
    }));
  }

  private drip(dt: number): void {
    const c = this.drops()?.nativeElement, g = c?.getContext('2d'); if (!c || !g || !c.clientWidth) return;
    const k = Math.min(devicePixelRatio || 1, 1.5), w = Math.round(c.clientWidth * k), h = Math.round(c.clientHeight * k), storm = this.weather() === 'storm';
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    this.beads.step(dt, storm); const [W, H] = this.glassBox(); g.setTransform(w / W, 0, 0, h / H, 0, 0); g.clearRect(0, 0, W, H); this.beads.draw(g, storm, this.time() === 'night' ? 0.55 : 1);
  }

  /** Rain falling between here and the sea; in a storm it is driven from left to right, as on the desk. Rain is mostly SEEN
   *  THROUGH (white lines looked fake, Robb): fine grey streaks a little lighter than the air behind them, soft at both ends,
   *  in depth: many faint short ones far off, falling slowly across the view, a few long quick ones close by. */
  private pour(): () => void {
    const c = this.rain().nativeElement, g = c.getContext('2d'); if (!g) return () => undefined;
    const drops = Array.from({ length: 620 }, (_, i) => { const z = i < 560 ? 0.3 + 0.4 * Math.random() : 0.75 + 0.35 * Math.random(); return { x: Math.random() * 1.3 - 0.25, y: Math.random() * 1.2 - 0.1, z, a: 0.6 + 0.4 * Math.random() }; }).sort((a, b) => a.z - b.z);
    const TONE: Record<string, string> = { morning: '196,204,212', afternoon: '176,190,204', evening: '182,168,158', night: '122,138,166' };
    const streak = document.createElement('canvas'); streak.width = 4; streak.height = 64; let tone = '';
    const paint = (rgb: string) => {
      const x = streak.getContext('2d')!; x.clearRect(0, 0, 4, 64);
      const l = x.createLinearGradient(0, 0, 0, 64); l.addColorStop(0, `rgba(${rgb},0)`); l.addColorStop(0.7, `rgba(${rgb},1)`); l.addColorStop(1, `rgba(${rgb},0)`); x.fillStyle = l; x.fillRect(1, 0, 2, 64);
    };
    let last = performance.now();
    this.beads.dry(); this.beads.wet(this.weather() === 'storm');
    const stop = onTick(now => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      this.drip(dt);
      const w = Math.round(c.clientWidth), h = Math.round(c.clientHeight); if (!w) return;
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      const storm = this.weather() === 'storm', slant = storm ? 0.42 : 0.06, turn = Math.atan(slant), rgb = TONE[this.time()];
      if (rgb !== tone) paint(tone = rgb);
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
      drops.forEach((d, i) => {
        const v = (storm ? 2.15 : 1.3) * (0.35 + 0.8 * d.z); d.y += v * dt; d.x += v * dt * slant * h / w;
        if (d.y > 1.08) { d.y = -0.1; d.x = Math.random() * 1.3 - 0.25; }
        if (!storm && i % 2) return;
        // (as long as it falls in the blink of an eye: the quicker, the longer)
        const len = h * v * (storm ? 0.03 : 0.026), a = d.a * (storm ? 0.3 : 0.36) * (0.45 + 0.55 * d.z);
        g.globalAlpha = a; g.setTransform(1, 0, 0, 1, d.x * w, d.y * h); g.rotate(-turn); g.drawImage(streak, -1, 0, 1.1 + 1.1 * d.z, len);
      });
    }, steady(60));
    return () => { this.beads.dry(); stop(); g.clearRect(0, 0, c.width, c.height); };
  }
}
