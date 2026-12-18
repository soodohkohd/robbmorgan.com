import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { seasonalShown } from '../../seasonal';

/**
 * July 4th BUNTING (tag `july-4-bunting`, see app/seasonal.ts): pleated
 * fabric swags draped along the top of the desk monitor, the classic
 * blue / white / red half-round bunting, gathered at each hang point under a
 * small rosette. All scenes.
 *
 * One inline SVG in scene px (viewBox 1670 x 941, like the Christmas
 * lights). Each swag's straight top edge hangs from the bezel; its bands are
 * crescents that deepen toward the middle, the pleats are fold shadows and
 * highlights fanning out from the gathers, and a soft shadow falls on the
 * bezel behind. Lit per time of day (dimmer and cooler at night, warmer in
 * the evening) so the fabric sits in the room's light.
 */

const LEFT_X = 562;
const RIGHT_X = 1080;
const TOP_Y = 122;         // the bezel's top edge
const SWAGS = 4;
const DEPTH = 34;          // how far each swag hangs at its middle
const STEPS = 28;

interface Swag { blue: string; white: string; red: string; shadow: string; folds: string[]; lights: string[]; stars: [number, number][]; }

function curve(x0: number, x1: number, base: number, sag: number, reverse = false): string {
  const pts: string[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const u = reverse ? 1 - i / STEPS : i / STEPS;
    const x = x0 + (x1 - x0) * u;
    const y = TOP_Y + base + sag * Math.sin(Math.PI * u);
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(' L');
}
const band = (x0: number, x1: number, a: [number, number], b: [number, number]) =>
  `M${curve(x0, x1, a[0], a[1])} L${curve(x0, x1, b[0], b[1], true)} Z`;

function build(): Swag[] {
  const span = (RIGHT_X - LEFT_X) / SWAGS;
  const out: Swag[] = [];
  for (let s = 0; s < SWAGS; s++) {
    const x0 = LEFT_X + span * s, x1 = x0 + span;
    // band boundaries: [offset at the gathers, extra sag in the middle]
    const c0: [number, number] = [0, 4], c1: [number, number] = [4, DEPTH * 0.38];
    const c2: [number, number] = [7, DEPTH * 0.68], c3: [number, number] = [10, DEPTH];
    const folds: string[] = [], lights: string[] = [];
    // pleats fan from each gather toward the hem
    for (let f = 1; f < 9; f++) {
      const u = f / 9;
      const xb = x0 + (x1 - x0) * u, yb = TOP_Y + c3[0] + c3[1] * Math.sin(Math.PI * u);
      const xg = u < 0.5 ? x0 + 3 : x1 - 3;
      const xm = xg + (xb - xg) * 0.25, ym = TOP_Y + 3;
      const d = `M${xm.toFixed(1)},${ym.toFixed(1)} Q${((xm + xb) / 2).toFixed(1)},${(TOP_Y + 6 + (yb - TOP_Y) * 0.4).toFixed(1)} ${xb.toFixed(1)},${(yb - 0.5).toFixed(1)}`;
      (f % 2 ? folds : lights).push(d);
    }
    const stars: [number, number][] = [];
    for (let k = 1; k < 8; k++) {
      const u = k / 8;
      stars.push([x0 + (x1 - x0) * u, TOP_Y + 2 + (c1[1] * 0.55) * Math.sin(Math.PI * u)]);
    }
    out.push({
      blue: band(x0, x1, c0, c1), white: band(x0, x1, c1, c2), red: band(x0, x1, c2, c3),
      shadow: band(x0 + 4, x1 - 4, [8, 6], [14, DEPTH + 6]),
      folds, lights, stars,
    });
  }
  return out;
}

@Component({
  selector: 'app-bunting',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-time]': 'time()' },
  template: `
    @if (show()) {
      <svg class="bunting" viewBox="0 0 1670 941" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="bt-shade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#fff" stop-opacity="0.18" />
            <stop offset="0.55" stop-color="#000" stop-opacity="0" />
            <stop offset="1" stop-color="#000" stop-opacity="0.28" />
          </linearGradient>
          <filter id="bt-soft"><feGaussianBlur stdDeviation="2.2" /></filter>
          <filter id="bt-fold" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="1.6" /></filter>
          <!-- cloth: slightly uneven edges, a faint weave, photo-soft -->
          <filter id="bt-cloth" x="-2%" y="-20%" width="104%" height="160%">
            <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" seed="4" result="warp" />
            <feDisplacementMap in="SourceGraphic" in2="warp" scale="2.2" xChannelSelector="R" yChannelSelector="G" result="d" />
            <feTurbulence type="fractalNoise" baseFrequency="0.9 0.35" numOctaves="1" seed="9" result="weave" />
            <feColorMatrix in="weave" type="matrix"
              values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -0.6 0.42" result="weaveA" />
            <feComposite in="weaveA" in2="d" operator="in" result="weaveIn" />
            <feBlend in="d" in2="weaveIn" mode="multiply" result="woven" />
            <feGaussianBlur in="woven" stdDeviation="0.45" />
          </filter>
        </defs>
        @for (s of swags; track $index) {
          <path class="shadow" [attr.d]="s.shadow" filter="url(#bt-soft)" />
          <g filter="url(#bt-cloth)">
          <path class="blue" [attr.d]="s.blue" />
          @for (p of s.stars; track $index) {
            <circle class="star" [attr.cx]="p[0]" [attr.cy]="p[1]" r="1.15" />
          }
          <path class="white" [attr.d]="s.white" />
          <path class="red" [attr.d]="s.red" />
          <g filter="url(#bt-fold)" [attr.clip-path]="'url(#bt-clip-' + $index + ')'">
            @for (d of s.folds; track $index) { <path class="fold" [attr.d]="d" /> }
            @for (d of s.lights; track $index) { <path class="sheen" [attr.d]="d" /> }
          </g>
          <path class="shade" [attr.d]="s.blue + ' ' + s.white + ' ' + s.red" fill="url(#bt-shade)" />
          </g>
          <clipPath [attr.id]="'bt-clip-' + $index"><path [attr.d]="s.blue + ' ' + s.white + ' ' + s.red" /></clipPath>
        }
        @for (x of gathers; track $index) {
          <g [attr.transform]="'translate(' + x + ' ' + (top + 3) + ')'" filter="url(#bt-cloth)">
            <circle r="7.6" class="rosette-red" />
            @for (w of pleats; track $index) { <path [attr.d]="w.d" [attr.class]="w.c" /> }
            <circle r="4.6" class="rosette-white" />
            <circle r="2.9" class="rosette-blue" />
            <circle r="7.6" class="rosette-shade" />
          </g>
        }
      </svg>
    }
  `,
  styles: `
    :host { display: contents; }
    .bunting {
      position: absolute; inset: 0; width: 100%; height: 100%;
      pointer-events: none; overflow: visible;
      filter: saturate(0.9);
    }
    :host([data-time='evening']) .bunting { filter: saturate(0.85) sepia(0.25) brightness(0.82); }
    :host([data-time='night']) .bunting { filter: saturate(0.6) brightness(0.42) hue-rotate(-8deg); }
    :host([data-time='morning']) .bunting { filter: saturate(0.85) brightness(0.97); }
    .shadow { fill: rgba(0, 0, 0, 0.45); }
    .blue  { fill: #1d3b8a; }
    .white { fill: #ece8df; }
    .red   { fill: #b3202c; }
    .star  { fill: #f3efe6; opacity: 0.9; }
    .fold  { fill: none; stroke: rgba(0, 0, 0, 0.34); stroke-width: 5; stroke-linecap: round; }
    .sheen { fill: none; stroke: rgba(255, 255, 255, 0.16); stroke-width: 4; stroke-linecap: round; }
    .pl-d { fill: rgba(0, 0, 0, 0.28); }
    .pl-l { fill: rgba(255, 255, 255, 0.12); }
    .rosette-red { fill: #a81d28; }
    .rosette-white { fill: #e8e3d8; }
    .rosette-blue { fill: #1d3b8a; }
    .rosette-shade { fill: none; stroke: rgba(0, 0, 0, 0.35); stroke-width: 1.2; }
  `,
})
export class Bunting {
  /** The scene's time of day (lighting). */
  readonly time = input<string>('afternoon');
  /** Date window, or the scene picker's Season pick (reactive). */
  readonly show = computed(() => seasonalShown('july-4-bunting'));
  readonly swags = build();
  readonly top = TOP_Y;
  /** Pleated fan of each rosette: alternating dark / light wedges. */
  readonly pleats = Array.from({ length: 18 }, (_, i) => {
    const a0 = (i / 18) * Math.PI * 2, a1 = ((i + 1) / 18) * Math.PI * 2;
    const p = (a: number, r: number) => `${(r * Math.cos(a)).toFixed(2)},${(r * Math.sin(a)).toFixed(2)}`;
    return { d: `M${p(a0, 4.4)} L${p(a0, 7.6)} L${p(a1, 7.6)} L${p(a1, 4.4)} Z`, c: i % 2 ? 'pl-d' : 'pl-l' };
  });
  readonly gathers = Array.from({ length: SWAGS + 1 }, (_, i) => LEFT_X + ((RIGHT_X - LEFT_X) / SWAGS) * i);
}
