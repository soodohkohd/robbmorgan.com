import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { seasonalShown } from '../../seasonal';

/**
 * St. Patrick's SHAMROCK WINDOW CLINGS (tag `st-patricks-clings`, see
 * app/seasonal.ts): green vinyl shamrock stickers on the window glass, a few
 * on each window (left pane right of the curtain, the strip above the
 * monitor, the right window), at varied sizes and angles. Clings are flat
 * printed vinyl, so they're drawn: three heart leaves and a stem, a vinyl
 * gradient, a glossy highlight, a thin darker edge, slightly see-through so
 * the view behind shows faintly. All scenes, lit per time of day (backlit
 * by the day, dim at night). One SVG in scene px (viewBox 1670 x 941).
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

// One heart-shaped leaf, its point at the origin, pointing up (unit px).
const LEAF = 'M0,0 C-5,-5 -13,-10 -12.5,-18.5 C-12,-25.5 -3.5,-27 0,-20.5 C3.5,-27 12,-25.5 12.5,-18.5 C13,-10 5,-5 0,0 Z';
const STEM = 'M0,1 C1,10 4,18 9,24';

@Component({
  selector: 'app-shamrock-clings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-time]': 'time()' },
  template: `
    @if (show()) {
      <svg class="clings" viewBox="0 0 1670 941" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="sc-vinyl" x1="0" y1="-1" x2="0" y2="1" gradientUnits="objectBoundingBox">
            <stop offset="0" stop-color="#3fb860" />
            <stop offset="1" stop-color="#1c7a37" />
          </linearGradient>
          <linearGradient id="sc-gloss" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#fff" stop-opacity="0.55" />
            <stop offset="0.45" stop-color="#fff" stop-opacity="0" />
          </linearGradient>
        </defs>
        @for (c of clings; track $index) {
          <g [attr.transform]="'translate(' + c.x + ' ' + c.y + ') rotate(' + c.r + ') scale(' + c.s + ')'">
            <path class="stem" [attr.d]="stem" />
            @for (a of angles; track a) {
              <g [attr.transform]="'rotate(' + a + ')'">
                <path class="leaf" [attr.d]="leaf" />
                <path class="gloss" [attr.d]="leaf" />
                <path class="vein" d="M0,-2 L0,-16" />
              </g>
            }
          </g>
        }
      </svg>
    }
  `,
  styles: `
    :host { display: contents; }
    .clings {
      position: absolute; inset: 0; width: 100%; height: 100%;
      pointer-events: none;
      opacity: 0.9;                     /* vinyl: the view shows faintly through */
    }
    .leaf { fill: url(#sc-vinyl); stroke: #155c29; stroke-width: 0.8; }
    .gloss { fill: url(#sc-gloss); }
    .vein { stroke: rgba(255, 255, 255, 0.28); stroke-width: 0.7; stroke-linecap: round; }
    .stem { fill: none; stroke: #1c7a37; stroke-width: 2.6; stroke-linecap: round; }
    :host([data-time='evening']) .clings { filter: sepia(0.75) saturate(1.9) hue-rotate(-22deg) brightness(0.82); }
    :host([data-time='night']) .clings { filter: brightness(0.42) saturate(0.8); opacity: 0.85; }
  `,
})
export class ShamrockClings {
  readonly time = input<string>('afternoon');
  readonly show = computed(() => seasonalShown('st-patricks-clings'));
  readonly clings = CLINGS;
  readonly angles = [0, 120, 240];
  readonly leaf = LEAF;
  readonly stem = STEM;
}
