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
 *  - A RARE SHOOTING STAR: a thin streak that flashes across clear sky in
 *    under a second, every 40-110 s. Its layer is masked by
 *    night/sky-mask.png (clear sky only), so it passes behind clouds, the
 *    palms, the window frames and the curtain.
 *
 * Coordinates are scene px converted to cqw (1 px = 100/1670 cqw).
 */

interface Meteor { id: number; x: number; y: number; ang: number; dist: number; len: number; ms: number; b: number; }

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
              [style.--ang]="m.ang + 'deg'" [style.--dist]="m.dist * px + 'cqw'"
              [style.--len]="m.len * px + 'cqw'" [style.--b]="m.b"
              [style.animation-duration.ms]="m.ms"></span>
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
    /* A streak: bright head, tail fading behind it. Rotated to its heading,
       then it travels --dist along it, brightening then burning out. */
    .meteor {
      position: absolute;
      width: var(--len);
      height: max(1px, 0.08cqw);
      transform-origin: 100% 50%;
      background: linear-gradient(90deg, rgba(220, 232, 255, 0), rgba(235, 242, 255, 0.55) 70%, #fff);
      border-radius: 1px;
      filter: drop-shadow(0 0 0.15cqw rgba(200, 220, 255, 0.9));
      opacity: 0;
      animation: meteor-fly linear forwards;
    }
    @keyframes meteor-fly {
      0%   { transform: rotate(var(--ang)) translateX(calc(var(--len) * -1)) scaleX(0.2); opacity: 0; }
      15%  { opacity: var(--b); }
      70%  { opacity: var(--b); }
      100% { transform: rotate(var(--ang)) translateX(calc(var(--dist) - var(--len))) scaleX(1); opacity: 0; }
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
    this.schedule(dev ? 1500 : rand(8_000, 25_000), dev);
    inject(DestroyRef).onDestroy(() => this.timers.forEach(clearTimeout));
  }

  private schedule(ms: number, dev = false): void {
    this.timers.push(setTimeout(() => {
      this.launch();
      this.schedule(dev ? rand(4_000, 7_000) : rand(40_000, 110_000), dev);
    }, ms));
  }

  private launch(): void {
    const [x0, y0, x1, y1] = ZONES[Math.floor(Math.random() * ZONES.length)];
    const toLeft = Math.random() < 0.5;
    const m: Meteor = {
      id: ++this.id,
      x: rand(x0, x1), y: rand(y0, y1),
      // shallow, falling: 15-35 deg below horizontal, either direction
      ang: toLeft ? 180 - rand(15, 35) : rand(15, 35),
      dist: rand(140, 260),
      len: rand(70, 120),
      ms: rand(550, 950),
      b: rand(0.75, 1),
    };
    this.meteors.update(list => [...list, m]);
    this.timers.push(setTimeout(() => this.meteors.update(list => list.filter(v => v.id !== m.id)), m.ms + 100));
  }
}
