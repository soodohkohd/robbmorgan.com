import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { seasonalShown } from '../../seasonal';

/**
 * New Year's BALLOONS (tag `new-year-balloons`): the foil bouquet from Robb's
 * photo (artifacts/make-ny-balloons.py), TIED TO THE SUCCULENT. Three layers
 * on the same 484 x 449 canvas: the main bunch (balloons-main.png) and the
 * two silver balloons (balloon-silver-r/-l.png), each swaying around the
 * tie point on its OWN string with its own period, so they drift
 * independently. The plant's real leaves (succulent-<time>.png) go on top
 * so the strings vanish into it.
 *
 * Lighting: indoors, in front of the curtain, lit from the window BEHIND
 * them, so the faces we see are in soft shade: dimmer, lower contrast,
 * slightly soft (depth of field), and tinted to each scene's light.
 *
 * Scene px (1 px = 100/1670 cqw). Image: 300 x 278 at (-10, 10), scale
 * 0.62. Tie point in the plant: (78, 470).
 */
const K = 300 / 484, BX = -10, BY = 10, TIE: [number, number] = [78, 470];
const str = ([ix, iy]: [number, number]) => {
  const x0 = BX + ix * K, y0 = BY + iy * K, [x1, y1] = TIE;
  const cx = (x0 + x1) / 2 + (x0 < x1 ? -6 : 6), cy = (y0 + y1) / 2 + 10;
  return `M${x0.toFixed(1)},${y0.toFixed(1)} Q${cx.toFixed(1)},${cy.toFixed(1)} ${x1},${y1}`;
};

@Component({
  selector: 'app-ny-balloons',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-time]': 'time()' },
  template: `
    @if (show()) {
      @for (l of layers; track l.img) {
        <div class="sway" [class]="'sway ' + l.cls">
          <svg class="strings" viewBox="0 0 1670 941" preserveAspectRatio="none" aria-hidden="true">
            @for (d of l.strings; track $index) { <path [attr.d]="d" /> }
          </svg>
          <img class="balloons" [src]="'/new-year/' + l.img" alt="" aria-hidden="true" />
        </div>
      }
      <img class="succulent" [src]="'/new-year/succulent-' + time() + '.png'" alt="" aria-hidden="true" />
    }
  `,
  styles: `
    :host { display: contents; }
    .sway {
      position: absolute; inset: 0; pointer-events: none;
      transform-origin: calc(78 * 0.05988cqw) calc(470 * 0.05988cqw);
      animation: ny-sway ease-in-out infinite alternate;
    }
    .main { animation-duration: 6s; }
    .silver-r { animation: ny-sway-wide 4.3s ease-in-out -1.7s infinite alternate; }
    .silver-l { animation: ny-sway-wide 7.4s ease-in-out -3.1s infinite alternate; }
    @keyframes ny-sway-wide {
      0%   { transform: rotate(-2.8deg); }
      100% { transform: rotate(2.6deg); }
    }
    @keyframes ny-sway {
      0%   { transform: rotate(-1.4deg); }
      100% { transform: rotate(1.4deg); }
    }
    .strings { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
    .strings path { fill: none; stroke: rgba(225, 222, 214, 0.6); stroke-width: 0.9; }
    .balloons {
      position: absolute;
      left: calc(-10 * 0.05988cqw);
      top: calc(10 * 0.05988cqw);
      width: calc(300 * 0.05988cqw);
      height: calc(278 * 0.05988cqw);
      /* backlit by the window: in soft shade, a touch soft */
      filter: brightness(0.8) contrast(0.88) saturate(0.85) sepia(0.12) blur(0.35px);
    }
    .succulent {
      position: absolute; pointer-events: none;
      left: 0;
      top: calc(425 * 0.05988cqw);
      width: calc(152 * 0.05988cqw);
      height: calc(80 * 0.05988cqw);
    }
    :host([data-time='morning']) .balloons { filter: brightness(0.84) contrast(0.88) saturate(0.8) blur(0.35px); }
    :host([data-time='evening']) .balloons { filter: sepia(0.8) saturate(2.1) hue-rotate(-24deg) brightness(0.74) contrast(0.95) blur(0.35px); }
    :host([data-time='evening']) .strings path { stroke: rgba(220, 175, 120, 0.55); }
    :host([data-time='night']) .balloons { filter: brightness(0.3) saturate(0.55) sepia(0.3) hue-rotate(180deg) contrast(0.9) blur(0.35px); }
    :host([data-time='night']) .strings path { stroke: rgba(120, 125, 140, 0.45); }
    @media (prefers-reduced-motion: reduce) { .sway { animation: none; } }
  `,
})
export class NyBalloons {
  readonly time = input<string>('afternoon');
  readonly show = computed(() => seasonalShown('new-year-balloons'));
  readonly layers = [
    { cls: 'main', img: 'balloons-main.png', strings: [[245, 350], [390, 415], [85, 190]].map(p => str(p as [number, number])) },
    { cls: 'silver-r', img: 'balloon-silver-r.png', strings: [str([400, 205])] },
    { cls: 'silver-l', img: 'balloon-silver-l.png', strings: [str([110, 440])] },
  ];
}
