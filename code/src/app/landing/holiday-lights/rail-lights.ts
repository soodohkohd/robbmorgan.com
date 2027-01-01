import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, computed, input, viewChild } from '@angular/core';
import { seasonalShown } from '../../seasonal';
import { onTick, steady } from '../scene-clock';
import { COLORS, DIM_LEVEL, DIM_MS, HALLOWEEN } from './holiday-lights';
import { sizeOf } from '../view-size';

/* The monitor's Christmas lights along the BALCONY'S RAILING (Robb; tag christmas-lights, and at Halloween halloween-lights in orange and purple): the same bulbs, colours and random
 * twinkle, hung in small uneven swags under the rail's top bar, behind the door frames. Coordinates: px of the living-w picture.
 *
 * A CANVAS of its own, not an SVG in the page: as an SVG with blended glows, repainted at every twinkle, it made Chrome drop the
 * room's picture under it for one frame as a turn began (the bare view outside flashed through, white by day. Robb). */
const RAIL = { x0: 272, x1: 1393, y: 517, span: 76, sag: 12, gap: 31, scale: 0.92 };
const FRAMES = [[395.5, 430.5], [1319.5, 1366.5]] as const;      // the door frames, in front of it
const BOX = [255, 496, 1155, 70] as const;
const BULB = typeof Path2D === 'undefined' ? null : new Path2D('M3.6,-2.2 C7.2,-3.1 10.8,-1.8 12.4,0 C10.8,1.8 7.2,3.1 3.6,2.2 Z');

const WIRE: readonly [number, number][] = (() => {
  const n = Math.round((RAIL.x1 - RAIL.x0) / RAIL.span), w = (RAIL.x1 - RAIL.x0) / n;
  return Array.from({ length: Math.ceil((RAIL.x1 - RAIL.x0) / 3) + 1 }, (_, i) => {
    const d = Math.min(RAIL.x1 - RAIL.x0, i * 3), k = Math.min(n - 1, Math.floor(d / w)), u = d / w - k;
    return [RAIL.x0 + d, RAIL.y + RAIL.sag * (0.8 + 0.4 * ((k * 0.618) % 1)) * 4 * u * (1 - u)] as [number, number];
  });
})();
const BULBS: readonly { x: number; y: number; turn: number; c: number }[] = (() => {
  const out: { x: number; y: number; turn: number; c: number }[] = []; let walked = 0, next = RAIL.gap / 2;
  for (let k = 1; k < WIRE.length; k++) {
    const [ax, ay] = WIRE[k - 1], [bx, by] = WIRE[k], seg = Math.hypot(bx - ax, by - ay);
    while (walked + seg >= next) {
      const t = (next - walked) / seg, i = out.length, tilt = (i % 2 ? -1 : 1) * (22 + (i * 37) % 17);     // (either side of straight down, as on the monitor)
      out.push({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t, turn: Math.atan2(by - ay, bx - ax) + (90 + tilt) * Math.PI / 180, c: i % COLORS.length });
      next += RAIL.gap;
    }
    walked += seg;
  }
  return out;
})();

/** The same strand from where one stands at the rail (`from`, a view of the balcony): each bulb is the very one seen from the living room, looked up on the
 *  rail (63.7 px a foot there, 21 ft north; the wire hangs 2.1 ft before the eye and as far under it as it does there). -> place and size, px of that view. */
type From = 'living' | 'w' | 'n' | 's';
function seen(from: From, x: number, y: number): { x: number; y: number; k: number } | null {
  if (from === 'living') return { x, y, k: 1 };
  const along = (x - 768) / 63.7, down = (y - 442) / 63.7, near = 2.12;
  if (from === 'w') return { x: 768 + 768 * along / near, y: 442 + 768 * down / near, k: 768 / near / 63.7 };
  const z = from === 'n' ? along : -along; if (z < 1.7) return null;
  return { x: 768 + (from === 'n' ? -1 : 1) * 768 * near / z, y: 442 + 768 * down / z, k: 768 / z / 63.7 };
}
const FULL = [0, 79, 1536, 866] as const;

@Component({
  selector: 'app-rail-lights',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (show()) { <div><canvas #c aria-hidden="true" [style.left.%]="box()[0] / 15.36" [style.top.%]="box()[1] / 10.24" [style.width.%]="box()[2] / 15.36" [style.height.%]="box()[3] / 10.24"></canvas></div> }`,
  styles: `
    /* (the picture's own box, as in rooms.scss) */
    div { position: absolute; left: -0.15%; top: -9.122%; width: 100.3%; height: 118.245%; pointer-events: none; }
    canvas { position: absolute; }
  `,
})
export class RailLights {
  readonly from = input<From>('living');
  protected readonly box = computed(() => (this.from() === 'living' ? BOX : FULL));
  readonly show = computed(() => seasonalShown('christmas-lights') || this.halloween());
  private readonly halloween = computed(() => seasonalShown('halloween-lights'));
  private readonly c = viewChild<ElementRef<HTMLCanvasElement>>('c');

  constructor() {
    afterRenderEffect(stop => {
      const c = this.c()?.nativeElement, g = c?.getContext('2d'); if (!c || !g) return;
      const colors = this.halloween() ? HALLOWEEN : COLORS;
      const level = BULBS.map(() => 1), goal = BULBS.map(() => 1), until = BULBS.map(() => 0), rand = ([lo, hi]: readonly number[]) => lo + Math.random() * (hi - lo);
      this.draw(c, g, level, colors);
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      let width = sizeOf(c).w;
      stop(onTick(now => {
        let moved = sizeOf(c).w !== width; width = sizeOf(c).w;
        for (let i = 0; i < level.length; i++) {
          if (until[i] && now >= until[i]) { until[i] = 0; goal[i] = 1; }
          else if (!until[i] && Math.random() < 0.0125) { until[i] = now + rand(DIM_MS); goal[i] = rand(DIM_LEVEL); }
          const d = goal[i] - level[i]; if (Math.abs(d) > 0.01) { level[i] += d * 0.35; moved = true; }
        }
        if (moved) this.draw(c, g, level, colors);
      }, steady(20)));
    });
  }

  private draw(c: HTMLCanvasElement, g: CanvasRenderingContext2D, level: readonly number[], colors: readonly string[]): void {
    const B = this.box(), from = this.from();
    const k = sizeOf(c).w * Math.min(devicePixelRatio || 1, 2) / B[2], w = Math.round(B[2] * k), h = Math.round(B[3] * k); if (!w) return;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, w, h); g.setTransform(k, 0, 0, k, -B[0] * k, -B[1] * k);
    g.strokeStyle = '#142014'; g.lineWidth = 1.1; g.lineJoin = 'round'; g.beginPath(); let on = false; WIRE.forEach(([x, y]) => { const p = seen(from, x, y); if (!p) { on = false; return; } if (on) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); on = true; }); if (from === 'w') g.lineWidth = 5; else if (from !== 'living') g.lineWidth = 2.4; g.stroke();
    BULBS.forEach((b, i) => {
      const l = level[i], color = colors[b.c], p = seen(from, b.x, b.y); if (!p || p.x < -90 || p.x > 1626) return;
      g.save(); g.translate(p.x, p.y); g.rotate(from === 's' ? Math.PI - b.turn : b.turn); g.scale(RAIL.scale * p.k, RAIL.scale * p.k);
      const glow = g.createRadialGradient(9, 0, 0, 9, 0, 15); glow.addColorStop(0, color); glow.addColorStop(0.45, color + '66'); glow.addColorStop(1, color + '00');
      g.globalAlpha = l * 0.9; g.fillStyle = glow; g.fillRect(-6, -15, 30, 30);
      g.globalAlpha = 1; g.fillStyle = '#1d3a1f'; g.fillRect(-0.5, -2.3, 4.4, 4.6);
      g.fillStyle = color; g.fill(BULB!); g.fillStyle = `rgba(0,0,0,${(1 - l) * 0.65})`; g.fill(BULB!);
      g.fillStyle = `rgba(255,255,255,${0.55 * l})`; g.beginPath(); g.ellipse(8, -0.6, 2.6, 0.8, 0, 0, 6.3); g.fill(); g.restore();
    });
    if (from === 'living') for (const [a, b] of FRAMES) g.clearRect(a, B[1], b - a, B[3]);
  }
}
