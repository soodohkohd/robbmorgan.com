import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { seasonalShown } from '../../seasonal';
import { DOOR_GLASS } from '../rooms/door-glass';

/**
 * St. Patrick's SHAMROCK WINDOW CLINGS (tag `st-patricks-clings`, see app/seasonal.ts): soft green vinyl, stuck
 * on the glass at varied sizes and angles: the desk's windows, and the balcony's sliding doors (`doors`; they slide with the
 * panels). Pictures from artifacts/st-patricks/make-clovers.py: plain vinyl with soft shading. Rejected by Robb: drawn with outlines
 * and gloss (cartoonish), and photographed clover leaves. The light comes from BEHIND them: glowing by day, deep at sunset and night.
 */
interface Cling { x: number; y: number; s: number; r: number; }

/** Scene px: on the glass, clear of the frames, mullion and monitor. */
const CLINGS: Cling[] = [
  { x: 372, y: 78, s: 1.35, r: -12 },
  { x: 468, y: 158, s: 0.95, r: 16 },
  { x: 404, y: 236, s: 0.75, r: -4 },
  { x: 700, y: 58, s: 1.1, r: 8 },
  { x: 965, y: 50, s: 0.85, r: -15 },
  { x: 1508, y: 92, s: 1.3, r: 10 },
  { x: 1604, y: 190, s: 0.9, r: -20 },
  { x: 1530, y: 300, s: 0.7, r: 6 },
];
/** The balcony's sliding doors (Robb, Dec 31 2026), left panel, right panel: px of the living-w picture. Clear of the palms. */
const PANELS: Cling[][] = [
  [{ x: 512, y: 178, s: 1.4, r: -12 }, { x: 655, y: 262, s: 0.95, r: 15 }, { x: 778, y: 152, s: 1.1, r: 6 }, { x: 545, y: 382, s: 0.85, r: 21 }, { x: 742, y: 418, s: 1.25, r: -17 }],
  [{ x: 966, y: 172, s: 1.2, r: 11 }, { x: 1104, y: 132, s: 0.9, r: -14 }, { x: 1232, y: 226, s: 1.4, r: 9 }, { x: 1000, y: 494, s: 1.05, r: -5 }, { x: 1284, y: 404, s: 0.8, r: 19 }],
];

@Component({
  selector: 'app-shamrock-clings',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-time]': 'time()' },
  template: `
    @if (show()) {
      @if (doors()) {
        <div class="doors" [class.open]="open()">
          @for (panel of panels; track $index) { <svg class="sheet" viewBox="0 0 1536 1024" preserveAspectRatio="none" aria-hidden="true"><ng-container *ngTemplateOutlet="leaves; context: { $implicit: panel }" /></svg> }
        </div>
      } @else {
        <svg class="window" viewBox="0 0 1670 941" preserveAspectRatio="none" aria-hidden="true"><ng-container *ngTemplateOutlet="leaves; context: { $implicit: clings }" /></svg>
      }
    }
    <ng-template #leaves let-all>
      @for (c of all; track $index) {
        <svg:image [attr.href]="'/st-patricks/clover-' + ($index % 4 + 1) + '.webp'" x="-37" y="-37" width="74" height="74"
          [attr.transform]="'translate(' + c.x + ' ' + c.y + ') rotate(' + c.r + ') scale(' + c.s + ')'" />
      }
    </ng-template>
  `,
  styles: [DOOR_GLASS, `
    :host { display: contents; }
    .window { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
    /* thin vinyl: a little of the view comes through */
    svg { opacity: 0.9; filter: brightness(0.88); }
    :host([data-time='morning']) svg { filter: brightness(1.04) saturate(0.86); }
    :host([data-time='evening']) svg { filter: sepia(0.4) saturate(1.35) hue-rotate(-12deg) brightness(0.72); }
    :host([data-time='night']) svg { filter: brightness(0.36) saturate(0.8); }
    /* a grey sky behind the doors */
    :host([data-time='dull-afternoon']) svg { filter: brightness(0.72) saturate(0.68); }
    :host([data-time='dull-evening']) svg { filter: sepia(0.45) saturate(1.1) hue-rotate(-12deg) brightness(0.56); }
  `],
})
export class ShamrockClings {
  readonly time = input<string>('afternoon');
  readonly show = computed(() => seasonalShown('st-patricks-clings'));
  /** On the balcony's sliding doors instead of the desk's window; `open`: slid open. (`time` is the room's light there.) */
  readonly doors = input(false);
  readonly open = input(false);
  readonly clings = CLINGS;
  readonly panels = PANELS;
}
