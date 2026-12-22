import {
  ChangeDetectionStrategy, Component, DestroyRef, inject, isDevMode, signal,
} from '@angular/core';

/**
 * Night scene only (landing renders it with the night stars):
 *
 *  - The moon's path on the water is the photo's own, flowing with the rest of
 *    the ocean (ocean-flow). The separate glitter copy that sat over it is gone
 *    (Robb, Dec 22 2026): it needed a hole in the night water, which showed as a
 *    patch when the time of day changed. Only its shade remains (.moon-shade).
 *
 *  - A RARE SHOOTING STAR: a thin streak that falls through clear sky in
 *    0.2-0.8 s, every 75-240 s (first after 15-50 s). Its layer is masked by
 *    night/sky-mask.png (clear sky only), so it passes behind clouds, the
 *    palms, the window frames and the curtain.
 *
 * Coordinates are scene px converted to cqw (1 px = 100/1670 cqw).
 */

interface Meteor { id: number; x: number; y: number; ang: number; dist: number; ms: number; b: number; w: number; tint: string; }

/** Clear-sky launch zones (scene px): middle window above the monitor, the
 *  sky right of the monitor between the palms, the left window. */
const ZONES: [number, number, number, number][] = [
  [600, 8, 1040, 70],
  [1090, 8, 1330, 110],
  [300, 8, 500, 90],
];

const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

@Component({
  selector: 'app-night-sky',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- a cloud over the moon: its light on the water goes too. The same
         shape as the path, in the colour of the dark water, as strong as the
         moon is covered (--moon-cover, 0..1, set by sky-sprites.ts). -->
    <div class="moon-shade" aria-hidden="true"></div>
    <div class="meteors" aria-hidden="true">
      @for (m of meteors(); track m.id) {
        <span class="meteor"
              [style.left.cqw]="m.x * px" [style.top.cqw]="m.y * px"
              [style.width.cqw]="m.dist * px" [style.height.cqw]="m.w * px"
              [style.--ang]="m.ang + 'deg'" [style.--b]="m.b" [style.--tint]="m.tint"
              [style.--ms]="m.ms + 'ms'"><i></i></span>
      }
    </div>
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      pointer-events: none;
    }
    /* moon-path.png covers scene px 1440-1670 x 188-420 */
    .moon-shade {
      position: absolute;
      left: calc(1440 * 0.05988cqw);
      top: calc(188 * 0.05988cqw);
      width: calc(230 * 0.05988cqw);
      height: calc(232 * 0.05988cqw);
      background: rgb(9, 18, 31);
      /* (eased in below the horizon: at full strength right at the top it left a dark dash on the horizon line) */
      -webkit-mask-image: url(/night/moon-path.png), linear-gradient(to bottom, transparent 4%, #000 16%);
      mask-image: url(/night/moon-path.png), linear-gradient(to bottom, transparent 4%, #000 16%);
      -webkit-mask-size: 100% 100%; mask-size: 100% 100%;
      -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat;
      -webkit-mask-composite: source-in; mask-composite: intersect;
      filter: blur(1.6px);
      transform: scale(1.03);
      opacity: calc(var(--moon-cover, 0) * 0.86);
      transition: opacity 1.6s ease;
    }
    .meteors {
      position: absolute;
      inset: 0;
      -webkit-mask: url(/night/sky-mask.png) no-repeat 0 0 / 100% 100%;
      mask: url(/night/sky-mask.png) no-repeat 0 0 / 100% 100%;
    }
    /* A METEOR, as one really looks (Robb, Dec 22 2026: more realistic). The element is its whole PATH, turned to its
       heading; inside it a short streak (bright head, tail fading behind) runs from the start to the end. So the
       light APPEARS at a point, draws out, and when the head reaches the end and dies the tail runs in after it:
       nothing slides across the sky as a rod of fixed length (the old one did, like a tracer). It brightens along
       the way, is brightest about two thirds through, and is gone at once. */
    .meteor {
      position: absolute;
      transform-origin: 0 50%;
      transform: rotate(var(--ang));
      overflow: hidden;
      border-radius: 1px;
      opacity: 0;
      animation: meteor-glow var(--ms) linear forwards;
    }
    .meteor i {
      position: absolute;
      left: -36%;
      top: 0;
      width: 36%;
      height: 100%;
      background: linear-gradient(90deg, rgba(var(--tint), 0), rgba(var(--tint), 0.28) 55%, rgba(var(--tint), 0.75) 90%, #fff);
      animation: meteor-run var(--ms) cubic-bezier(0.3, 0.1, 0.7, 0.95) forwards;
    }
    @keyframes meteor-run { to { transform: translateX(378%); } }      /* (36% of the path -> right across it and out) */
    @keyframes meteor-glow {
      0%   { opacity: 0; }
      12%  { opacity: calc(var(--b) * 0.45); }
      62%  { opacity: var(--b); }
      80%  { opacity: calc(var(--b) * 0.7); }
      100% { opacity: 0; }
    }
    @media (prefers-reduced-motion: reduce) {
      .meteors { display: none; }
    }
  `,
})
export class NightSky {
  readonly px = 100 / 1670;
  readonly meteors = signal<Meteor[]>([]);
  private timers: ReturnType<typeof setTimeout>[] = [];
  private id = 0;

  constructor() {
    const dev = isDevMode() && new URLSearchParams(location.search).has('meteor');
    this.schedule(dev ? 1500 : rand(15_000, 50_000), dev);
    inject(DestroyRef).onDestroy(() => this.timers.forEach(clearTimeout));
  }

  private schedule(ms: number, dev = false): void {
    this.timers.push(setTimeout(() => {
      this.launch();
      this.schedule(dev ? rand(3_000, 5_000) : rand(75_000, 240_000), dev);   // (rare: on a moonlit night by a lit coast you wait minutes for one)
    }, ms));
  }

  private launch(): void {
    const [x0, y0, x1, y1] = ZONES[Math.floor(Math.random() * ZONES.length)];
    const x = rand(x0, x1), y = rand(y0, y1);
    // HEADING: meteors fall away from a point high in the sky, a different one each time. Seen from here that point is
    // somewhere above the top of the window, so every one comes DOWN, some nearly straight, some well to the left or
    // the right: from 25 to 80 deg below level. (The old ones were all 15-35 deg, either way: too flat, too alike.)
    const fx = x + rand(-520, 520), fy = -rand(160, 520);
    const ang = Math.max(25, Math.min(155, Math.atan2(y - fy, x - fx) * 180 / Math.PI));
    // Most are short, faint and quick; about one in six is a bright one: longer, a touch thicker, a little slower.
    const bright = Math.random() < 0.17;
    const dist = bright ? rand(170, 300) : 55 + 150 * Math.pow(Math.random(), 1.7);
    const speed = bright ? rand(380, 520) : rand(420, 700);                        // scene px a second
    const m: Meteor = {
      id: ++this.id, x, y, ang, dist,
      ms: Math.max(220, Math.round(dist * 1.36 / speed * 1000)),                                  // (the streak runs 1.36 path lengths: across, and out)
      b: bright ? rand(0.85, 1) : rand(0.35, 0.7),
      w: bright ? 1.5 : 1,
      // mostly white, some faintly blue, a few warm
      tint: Math.random() < 0.15 ? '255, 236, 208' : Math.random() < 0.5 ? '214, 228, 255' : '240, 244, 255',
    };
    this.meteors.update(list => [...list, m]);
    this.timers.push(setTimeout(() => this.meteors.update(list => list.filter(v => v.id !== m.id)), m.ms + 150));
  }
}
