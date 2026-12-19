import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { seasonalShown } from '../../seasonal';

/**
 * July 4th DESK FLAG (tag `july-4-flag`, see app/seasonal.ts): the US desk
 * flag from the photo Robb supplied, cut out, standing in the succulent pot.
 * All scenes.
 *
 * Images from artifacts/make-desk-flag.py: flag/flag.png (the cut-out
 * photo at 3x) and flag/leaves-<time>.png, the succulent's real leaves
 * around the stick's base cut from each scene, drawn ON TOP so the stick
 * goes in behind them. Positions are scene px (1 px = 100/1670 cqw). Lit
 * per time of day like the bunting.
 */
@Component({
  selector: 'app-desk-flag',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-time]': 'time()' },
  template: `
    @if (show()) {
      <!-- three flags fanned in the pot: upright, then 14 and 28 deg left.
           Each carries a shade layer masked to its own shape (the photo
           stays untouched), shaded like the terracotta pot below it -->
      @for (f of flags; track f) {
        <div class="flag" [class]="f" aria-hidden="true">
          <img src="/flag/flag.png" alt="" />
          <div class="shade"></div>
        </div>
      }
      <img class="leaves" [src]="'/flag/leaves-' + time() + '.png'" alt="" aria-hidden="true" />
    }
  `,
  styles: `
    :host { display: contents; }
    img, .flag, .shade { position: absolute; pointer-events: none; }
    /* 199 x 529 px at 3x = 66.3 x 176.3 scene px; the pole (x 39.2 in it) stands at scene x 120, tip at y 305, foot ~480 */
    .flag {
      left: calc(72.8 * 0.05988cqw);
      top: calc(303.8 * 0.05988cqw);
      width: calc(66.3 * 0.05988cqw);
      height: calc(176.3 * 0.05988cqw);
      transform-origin: 59% 100%;
      /* the shade gradient runs along the SCENE's horizontal, so a tilted
         flag counter-rotates it */
      --tilt: 0deg;
    }
    .flag img { inset: 0; width: 100%; height: 100%; }
    /* same size; pole foot 8 px further left each, tilted around that foot */
    .flag.second { left: calc(64.8 * 0.05988cqw); transform: rotate(-14deg); --tilt: 14deg; }
    .flag.third { left: calc(56.8 * 0.05988cqw); transform: rotate(-28deg); --tilt: 28deg; }

    /* Shading ON the flag, modelled on the pot: lit from the window behind /
       right, so the LEFT edge is in deep shade, the light peaks ~75% across
       and falls off a little at the right edge; a touch deeper low down. */
    .shade {
      inset: 0;
      -webkit-mask: url(/flag/flag.png) 0 0 / 100% 100% no-repeat;
      mask: url(/flag/flag.png) 0 0 / 100% 100% no-repeat;
      background:
        linear-gradient(calc(90deg + var(--tilt)),
          rgba(40, 14, 4, 0.85) 0%, rgba(40, 14, 4, 0.64) 20%, rgba(40, 14, 4, 0.36) 44%,
          rgba(40, 14, 4, 0.12) 64%, rgba(40, 14, 4, 0.04) 76%, rgba(40, 14, 4, 0.26) 100%),
        radial-gradient(110% 50% at 30% 100%, rgba(35, 12, 4, 0.4), rgba(35, 12, 4, 0) 75%);
      mix-blend-mode: multiply;
    }

    /* per-scene grades, as the pot reads: soft shade by day, the shared
       sunset grade in the evening, and at night a DARKER warm version that
       keeps the red, white and blue (the pot keeps its terracotta at night) */
    .flag img { filter: brightness(0.82) contrast(0.88) saturate(0.82) sepia(0.12) blur(0.3px); }
    :host([data-time='morning']) .flag img { filter: brightness(0.86) contrast(0.88) saturate(0.8) blur(0.3px); }
    :host([data-time='evening']) .flag img { filter: sepia(0.8) saturate(2.1) hue-rotate(-24deg) brightness(0.74) contrast(0.95) blur(0.3px); }
    :host([data-time='night']) .flag img { filter: brightness(0.5) saturate(1.05) sepia(0.18) contrast(0.95) blur(0.3px); }
    /* evening and night: the pot's shaded left side goes relatively darker
       (left ~17-20% of its lit peak vs ~22% by day), and at night its right
       edge falls off hard too (~32% vs ~57%), so the shade deepens to match */
    :host([data-time='evening']) .shade,
    :host([data-time='night']) .shade {
      background:
        linear-gradient(calc(90deg + var(--tilt)),
          rgba(30, 10, 3, 0.95) 0%, rgba(30, 10, 3, 0.85) 16%, rgba(30, 10, 3, 0.62) 36%,
          rgba(30, 10, 3, 0.3) 56%, rgba(30, 10, 3, 0.06) 72%, rgba(30, 10, 3, 0.3) 100%),
        radial-gradient(110% 50% at 30% 100%, rgba(25, 8, 3, 0.45), rgba(25, 8, 3, 0) 75%);
    }
    :host([data-time='night']) .shade {
      background:
        linear-gradient(calc(90deg + var(--tilt)),
          rgba(30, 10, 3, 0.95) 0%, rgba(30, 10, 3, 0.85) 16%, rgba(30, 10, 3, 0.62) 36%,
          rgba(30, 10, 3, 0.3) 56%, rgba(30, 10, 3, 0.06) 70%, rgba(30, 10, 3, 0.55) 100%),
        radial-gradient(110% 50% at 30% 100%, rgba(25, 8, 3, 0.45), rgba(25, 8, 3, 0) 75%);
    }
    /* leaves-<time>.png covers scene px 96-150 x 446-500 */
    .leaves {
      left: calc(96 * 0.05988cqw);
      top: calc(446 * 0.05988cqw);
      width: calc(54 * 0.05988cqw);
      height: calc(54 * 0.05988cqw);
    }
  `,
})
export class DeskFlag {
  readonly time = input<string>('afternoon');
  readonly show = computed(() => seasonalShown('july-4-flag'));
  readonly flags = ['first', 'second', 'third'] as const;
}
