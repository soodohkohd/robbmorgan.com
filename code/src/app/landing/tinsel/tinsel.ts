import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { seasonalShown } from '../../seasonal';

/**
 * New Year's TINSEL GARLAND (tag `new-year-tinsel`, see app/seasonal.ts):
 * gold and silver tinsel draped in swags along the top of the desk monitor.
 * All scenes (Dec 31 - Jan 1).
 *
 * One inline SVG in scene px (viewBox 1670 x 941). Each strand is a fuzzy
 * rope: hundreds of fine metallic filaments sprouting from a core that sags
 * between the hang points, in several golds and silvers, with small glints
 * that catch the light at random (a light timer, like the Christmas lights'
 * twinkle; skipped under prefers-reduced-motion). Geometry is seeded, so it
 * is the same on every load. Lit per time of day.
 */

const LEFT_X = 562, RIGHT_X = 1080, TOP_Y = 124;
const SWAGS = 4;
const STRANDS = [
  { sag: 26, dy: 0, cols: ['#d9b35a', '#f0d48a', '#b8913c', '#fff0c0'] },   // gold, the longer swag
  { sag: 16, dy: 2, cols: ['#c9ccd2', '#eef0f4', '#9ea3ac', '#ffffff'] },  // silver, the shorter one
];
const GLINTS = 46;

function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
}

interface Fil { d: string; c: string; o: number; w: number; }
interface Glint { x: number; y: number; r: number; }

function build(): { fils: Fil[]; glints: Glint[] } {
  const r = rng(11);
  const fils: Fil[] = [];
  const core: [number, number][] = [];
  const span = (RIGHT_X - LEFT_X) / SWAGS;
  for (const st of STRANDS) {
    for (let x = LEFT_X; x <= RIGHT_X; x += 0.9) {
      const u = ((x - LEFT_X) / span) % 1;
      const y = TOP_Y + st.dy + st.sag * Math.sin(Math.PI * u);
      core.push([x, y]);
      for (let k = 0; k < 3; k++) {
        const a = r() * Math.PI * 2, len = 2.5 + r() * 4.5;
        const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len * 0.85 + 0.6;
        fils.push({
          d: `M${x.toFixed(1)},${y.toFixed(1)} L${x2.toFixed(1)},${y2.toFixed(1)}`,
          c: st.cols[Math.floor(r() * st.cols.length)],
          o: 0.55 + r() * 0.45, w: 0.35 + r() * 0.35,
        });
      }
    }
  }
  const glints: Glint[] = [];
  for (let i = 0; i < GLINTS; i++) {
    const [x, y] = core[Math.floor(r() * core.length)];
    glints.push({ x: x + (r() - 0.5) * 6, y: y + (r() - 0.5) * 5, r: 1 + r() * 1.3 });
  }
  return { fils, glints };
}

@Component({
  selector: 'app-tinsel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-time]': 'time()' },
  template: `
    @if (show()) {
      <svg class="tinsel" viewBox="0 0 1670 941" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <radialGradient id="ts-glint">
            <stop offset="0" stop-color="#fff" stop-opacity="1" />
            <stop offset="0.35" stop-color="#fff6d8" stop-opacity="0.55" />
            <stop offset="1" stop-color="#fff6d8" stop-opacity="0" />
          </radialGradient>
          <filter id="ts-soft"><feGaussianBlur stdDeviation="0.25" /></filter>
        </defs>
        <g filter="url(#ts-soft)">
          @for (f of fils; track $index) {
            <path [attr.d]="f.d" [attr.stroke]="f.c" [attr.stroke-opacity]="f.o" [attr.stroke-width]="f.w" />
          }
        </g>
        @for (g of glints; track $index) {
          <circle class="glint" [attr.cx]="g.x" [attr.cy]="g.y" [attr.r]="g.r * 3"
                  fill="url(#ts-glint)" [style.opacity]="levels()[$index]" />
        }
      </svg>
    }
  `,
  styles: `
    :host { display: contents; }
    .tinsel {
      position: absolute; inset: 0; width: 100%; height: 100%;
      pointer-events: none; overflow: visible;
      filter: drop-shadow(0 0.12cqw 0.15cqw rgba(0, 0, 0, 0.35));
    }
    path { fill: none; stroke-linecap: round; }
    .glint { mix-blend-mode: screen; transition: opacity 160ms ease-in-out; }
    :host([data-time='evening']) .tinsel { filter: sepia(0.3) brightness(0.85) drop-shadow(0 0.12cqw 0.15cqw rgba(0, 0, 0, 0.4)); }
    :host([data-time='night']) .tinsel { filter: brightness(0.5) saturate(0.7); }
  `,
})
export class Tinsel {
  readonly time = input<string>('afternoon');
  readonly show = computed(() => seasonalShown('new-year-tinsel'));
  private readonly geo = build();
  readonly fils = this.geo.fils;
  readonly glints = this.geo.glints;
  /** Per-glint brightness: mostly off, flashing briefly at random. */
  readonly levels = signal<number[]>(this.glints.map(() => 0));

  constructor() {
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    const until = this.glints.map(() => 0);
    const id = setInterval(() => {
      if (!this.show()) return;
      const now = performance.now();
      const lv = [...this.levels()];
      let changed = false;
      for (let i = 0; i < lv.length; i++) {
        if (until[i] && now >= until[i]) { until[i] = 0; lv[i] = 0; changed = true; }
        else if (!until[i] && Math.random() < 0.025) { until[i] = now + 150 + Math.random() * 450; lv[i] = 0.5 + Math.random() * 0.5; changed = true; }
      }
      if (changed) this.levels.set(lv);
    }, 120);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
  }
}
