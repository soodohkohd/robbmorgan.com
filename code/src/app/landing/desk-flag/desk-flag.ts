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
      <img class="flag" src="/flag/flag.png" alt="" aria-hidden="true" />
      <!-- a second flag in the same pot, leaning LEFT from its foot -->
      <img class="flag second" src="/flag/flag.png" alt="" aria-hidden="true" />
      <!-- and a third, further left and leaning more: a fan of three -->
      <img class="flag third" src="/flag/flag.png" alt="" aria-hidden="true" />
      <img class="leaves" [src]="'/flag/leaves-' + time() + '.png'" alt="" aria-hidden="true" />
    }
  `,
  styles: `
    :host { display: contents; }
    img { position: absolute; pointer-events: none; }
    /* 199 x 529 px at 3x = 66.3 x 176.3 scene px; the pole (x 39.2 in it) stands at scene x 120, tip at y 305, foot ~480 */
    .flag {
      left: calc(72.8 * 0.05988cqw);
      top: calc(303.8 * 0.05988cqw);
      width: calc(66.3 * 0.05988cqw);
      height: calc(176.3 * 0.05988cqw);
      /* in front of the curtain, lit from the window behind: soft shade */
      filter: brightness(0.82) contrast(0.88) saturate(0.82) sepia(0.12) blur(0.3px);
    }
    /* same size; its pole's foot (59% across, the bottom) 8 px left of the
       first's, tilted 14 deg left around that foot */
    .flag.third {
      left: calc(56.8 * 0.05988cqw);
      transform-origin: 59% 100%;
      transform: rotate(-28deg);
    }
    .flag.second {
      left: calc(64.8 * 0.05988cqw);
      transform-origin: 59% 100%;
      transform: rotate(-14deg);
    }
    :host([data-time='evening']) .flag { filter: sepia(0.8) saturate(2.1) hue-rotate(-24deg) brightness(0.74) contrast(0.95) blur(0.3px); }
    :host([data-time='night']) .flag { filter: brightness(0.24) saturate(0.5) sepia(0.3) hue-rotate(180deg) contrast(0.9) blur(0.3px); }
    :host([data-time='morning']) .flag { filter: brightness(0.86) contrast(0.88) saturate(0.8) blur(0.3px); }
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
}
