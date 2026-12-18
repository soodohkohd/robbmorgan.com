import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { seasonalShown } from '../../seasonal';

/**
 * New Year's BANNER (tag `new-year-banner`, see app/seasonal.ts): the gold
 * "HAPPY NEW YEAR" letter banner from the photo Robb supplied, cut out by
 * artifacts/make-ny-banner.py (new-year/banner.png, 746 x 107), strung
 * across the top of the middle window, frame to mullion. All scenes (Dec 31 - Jan 1), lit per
 * time of day.
 */
@Component({
  selector: 'app-ny-banner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-time]': 'time()' },
  template: `@if (show()) { <img class="banner" src="/new-year/banner.png" alt="" aria-hidden="true" /> }`,
  styles: `
    :host { display: contents; }
    /* 746 x 107 scaled to span the middle window at the top, from the
       left window frame (~572) to the mullion (~1382): 810 x 116 scene px,
       the string's ends just under the top of the frame. The photo's string
       rises to the right: turned 1.5 deg to hang level. */
    .banner {
      position: absolute;
      left: calc(572 * 0.05988cqw);
      top: calc(-6 * 0.05988cqw);
      width: calc(810 * 0.05988cqw);
      height: calc(116.2 * 0.05988cqw);
      transform: rotate(1.5deg);
      pointer-events: none;
      filter: drop-shadow(0.1cqw 0.15cqw 0.15cqw rgba(0, 0, 0, 0.45));
    }
    :host([data-time='evening']) .banner { filter: sepia(0.8) saturate(2.1) hue-rotate(-24deg) brightness(0.74) contrast(0.95); }
    :host([data-time='night']) .banner { filter: brightness(0.48) saturate(0.75); }
  `,
})
export class NyBanner {
  readonly time = input<string>('afternoon');
  readonly show = computed(() => seasonalShown('new-year-banner'));
}
