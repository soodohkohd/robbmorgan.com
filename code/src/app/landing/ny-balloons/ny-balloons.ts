import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { seasonalShown } from '../../seasonal';

/**
 * New Year's BALLOONS (tag `new-year-balloons`, see app/seasonal.ts): the foil
 * balloon bouquet from the photo Robb supplied (artifacts/make-ny-balloons.py
 * -> new-year/balloons.png, 484 x 449; ribbons, knots and trapped
 * background removed), TIED TO THE SUCCULENT: it floats above
 * the pot in front of the curtain, strings running down into the plant, and
 * the plant's real leaves (new-year/succulent-<time>.png, cut from each
 * scene) are drawn on top so the strings disappear into it. Balloons and
 * strings sway together around the tie point. All scenes, lit per time of day.
 *
 * Scene px (1 px = 100/1670 cqw). Balloons: 300 x 278 at (-10, 10), scale
 * 0.62 of the image. Tie point in the plant: (78, 470).
 */
const K = 300 / 484, BX = -10, BY = 10, TIE: [number, number] = [78, 470];
/** Where each string leaves the bouquet (image px: under each balloon). */
const KNOTS: [number, number][] = [[245, 350], [110, 420], [390, 415], [85, 190], [400, 200]];

@Component({
  selector: 'app-ny-balloons',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-time]': 'time()' },
  template: `
    @if (show()) {
      <div class="sway">
        <svg class="strings" viewBox="0 0 1670 941" preserveAspectRatio="none" aria-hidden="true">
          @for (d of strings; track $index) { <path [attr.d]="d" /> }
        </svg>
        <img class="balloons" src="/new-year/balloons.png" alt="" aria-hidden="true" />
      </div>
      <img class="succulent" [src]="'/new-year/succulent-' + time() + '.png'" alt="" aria-hidden="true" />
    }
  `,
  styles: `
    :host { display: contents; }
    .sway {
      position: absolute; inset: 0; pointer-events: none;
      /* sway around the tie point in the plant (78, 470) */
      transform-origin: calc(78 * 0.05988cqw) calc(470 * 0.05988cqw);
      animation: ny-sway 6s ease-in-out infinite alternate;
    }
    @keyframes ny-sway {
      0%   { transform: rotate(-1.4deg); }
      100% { transform: rotate(1.4deg); }
    }
    .strings { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
    .strings path { fill: none; stroke: rgba(235, 232, 225, 0.75); stroke-width: 0.9; }
    .balloons {
      position: absolute;
      left: calc(-10 * 0.05988cqw);
      top: calc(10 * 0.05988cqw);
      width: calc(300 * 0.05988cqw);
      height: calc(278 * 0.05988cqw);
      filter: saturate(0.9) brightness(0.95) drop-shadow(0.3cqw 0.4cqw 0.5cqw rgba(0, 0, 0, 0.3));
    }
    .succulent {
      position: absolute; pointer-events: none;
      left: 0;
      top: calc(425 * 0.05988cqw);
      width: calc(152 * 0.05988cqw);
      height: calc(80 * 0.05988cqw);
    }
    :host([data-time='evening']) .balloons { filter: sepia(0.35) saturate(1.1) brightness(0.8) drop-shadow(0.3cqw 0.4cqw 0.5cqw rgba(0, 0, 0, 0.35)); }
    :host([data-time='evening']) .strings path { stroke: rgba(230, 190, 140, 0.7); }
    :host([data-time='night']) .balloons { filter: brightness(0.45) saturate(0.7); }
    :host([data-time='night']) .strings path { stroke: rgba(150, 150, 160, 0.5); }
    @media (prefers-reduced-motion: reduce) { .sway { animation: none; } }
  `,
})
export class NyBalloons {
  readonly time = input<string>('afternoon');
  readonly show = computed(() => seasonalShown('new-year-balloons'));
  /** Each string hangs with a little slack from its knot down to the tie. */
  readonly strings = KNOTS.map(([ix, iy]) => {
    const x0 = BX + ix * K, y0 = BY + iy * K, [x1, y1] = TIE;
    const cx = (x0 + x1) / 2 + (x0 < x1 ? -6 : 6), cy = (y0 + y1) / 2 + 10;
    return `M${x0.toFixed(1)},${y0.toFixed(1)} Q${cx.toFixed(1)},${cy.toFixed(1)} ${x1},${y1}`;
  });
}
