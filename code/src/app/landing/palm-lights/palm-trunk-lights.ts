import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import { seasonalShown } from '../../seasonal';

/**
 * SEASONAL (tag: 'palm-lights', with palm-lights.ts): a thin strand of
 * warm-white lights spiral-wrapped up the trunks of the three tall palms.
 * NIGHT scene only (landing.html gates it like the stars).
 *
 * Unlike the crown lights, the trunks don't sway (only the crowns are
 * .palm-breeze-* layers), so this is one static SVG in scene px, mounted
 * UNDER the palm-breeze layers: the swaying crowns paint over the top of
 * each strand, so nothing ever drifts apart.
 *
 * Trunk centerlines were traced from background-night.png (scene px,
 * 1670 x 941). The strand is a helix around each; bulbs on the back of the
 * trunk are hidden and edge bulbs are dimmer, which sells the wrap.
 * Deterministic, so the layout is stable across loads.
 */

/** Trunk centerlines, top -> bottom, in scene px. */
const TRUNKS: readonly (readonly [number, number])[][] = [
  // palm1 (left, beside the monitor) — crown sway bbox ends at y ~169
  [[1124, 172], [1121, 210], [1116.5, 250], [1111.5, 300], [1103.5, 352], [1102, 360]],
  // palm2 (middle) — crown bbox ends at y ~184; trunk runs to the treeline
  [[1276.5, 186], [1272, 220], [1265.5, 260], [1261, 300], [1257, 340], [1255, 360],
   [1254, 380], [1252, 410], [1251, 432]],
  // palm3 (right, by the mullion) — crown bbox ends at y ~243
  [[1374, 248], [1371, 260], [1367.5, 280], [1363, 300], [1359, 320], [1355.5, 340],
   [1351.5, 360], [1347, 380], [1343, 400], [1341, 412]],
];
const HALF_WIDTH = 3.4;  // helix radius, scene px (trunks are ~8 px wide)
const PITCH = 14;        // vertical rise per full wrap, scene px
const STEP_DEG = 45;     // angle between bulbs along the strand

interface Bulb { x: number; y: number; b: number; v: number; d: number }

function centerX(pts: readonly (readonly [number, number])[], y: number): number {
  for (let k = 1; k < pts.length; k++) {
    const [x0, y0] = pts[k - 1];
    const [x1, y1] = pts[k];
    if (y >= y0 && y <= y1) return x0 + ((x1 - x0) * (y - y0)) / (y1 - y0);
  }
  return pts[pts.length - 1][0];
}

function buildBulbs(): Bulb[] {
  const out: Bulb[] = [];
  TRUNKS.forEach((pts, t) => {
    const y0 = pts[0][1];
    const y1 = pts[pts.length - 1][1];
    const phase = t * 1.7;
    for (let i = 0; ; i++) {
      const y = y0 + (i * STEP_DEG * PITCH) / 360;
      if (y > y1) break;
      const a = (i * STEP_DEG * Math.PI) / 180 + phase;
      const depth = Math.cos(a); // 1 = facing the viewer, -1 = behind the trunk
      if (depth < -0.15) continue;
      const n = out.length;
      out.push({
        x: +(centerX(pts, y) + HALF_WIDTH * Math.sin(a)).toFixed(1),
        y: +y.toFixed(1),
        b: +(0.4 + 0.5 * Math.max(0, depth)).toFixed(2),
        v: n % 3,
        d: -(((n * 0.618) % 1) * 4).toFixed(2),
      });
    }
  });
  return out;
}

@Component({
  selector: 'app-palm-trunk-lights',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (show()) {
      <svg class="trunk-lights" viewBox="0 0 1670 941" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <radialGradient id="ptl-glow">
            <stop offset="0" stop-color="#fff1d6" stop-opacity="0.9" />
            <stop offset="0.4" stop-color="#ffdca8" stop-opacity="0.3" />
            <stop offset="1" stop-color="#ffdca8" stop-opacity="0" />
          </radialGradient>
        </defs>
        @for (p of bulbs; track $index) {
          <g [class]="'bulb t' + p.v" [style.--b]="p.b" [style.animation-delay.s]="p.d">
            <circle [attr.cx]="p.x" [attr.cy]="p.y" r="2.4" fill="url(#ptl-glow)" class="glow" />
            <circle [attr.cx]="p.x" [attr.cy]="p.y" r="0.6" class="core" />
          </g>
        }
      </svg>
    }
  `,
  styles: `
    :host { display: contents; }
    .trunk-lights {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      animation: ptl-fade-in 1.2s ease-out both;
    }
    .core { fill: #fffaf0; }
    .glow { mix-blend-mode: screen; }
    .bulb {
      opacity: var(--b);
      animation-timing-function: ease-in-out;
      animation-iteration-count: infinite;
    }
    .t0 { animation-name: ptl-twinkle-a; animation-duration: 3.1s; }
    .t1 { animation-name: ptl-twinkle-b; animation-duration: 4.3s; }
    .t2 { animation-name: ptl-twinkle-a; animation-duration: 5.2s; }
    @keyframes ptl-twinkle-a {
      0%, 100% { opacity: var(--b); }
      40%      { opacity: calc(var(--b) * 0.55); }
      55%      { opacity: calc(var(--b) * 0.9); }
    }
    @keyframes ptl-twinkle-b {
      0%, 100% { opacity: var(--b); }
      25%      { opacity: calc(var(--b) * 0.8); }
      70%      { opacity: calc(var(--b) * 0.5); }
    }
    @keyframes ptl-fade-in {
      from { opacity: 0; }
      to   { opacity: 1; }
    }
  `,
})
export class PalmTrunkLights {
  /** Date window, or the scene picker's Season pick (reactive). */
  readonly show = computed(() => seasonalShown('palm-lights'));
  readonly bulbs = buildBulbs();
}
