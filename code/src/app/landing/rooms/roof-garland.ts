import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, computed, input, viewChild } from '@angular/core';
import { seasonalShown } from '../../seasonal';
import { onTick, steady } from '../scene-clock';
import { blow } from './plants';
import { sizeOf } from '../view-size';

/* THE GARLANDS ON THE BALCONY'S ROOF (Robb, Dec 31 2026: out of the office, along the outside of the roof): the July 4th bunting
 * (tag july-4-bunting) and Thanksgiving's autumn leaves (tag thanksgiving-garland). Pictures lit for each hour from
 * artifacts/apartment/make-roof-garlands.cjs. They hang on the roof's OUTER face, so its edge, the side walls and the door
 * frames are in front of them. Out in the open: every swag hangs by its two ends and swings on a spring in the wind that also
 * moves the plants (`blow`), the left ones first; the leaves flutter on their stems as well.
 *
 * One canvas, plainly painted over (see rail-lights.ts for why no SVG). Coordinates: px of the living-w picture. */
const BOX = [278, 189, 1099, 96] as const;                       // the opening, under the roof's edge
const FRAMES = [[395.5, 427.5], [1319.5, 1366.5]] as const;      // the door frames
const X0 = 280, N = 7, SPAN = 1095 / N, TOP = 186;   // (hung just above the edge: no sky between the cloth and the roof)
/** The sheets (the script's numbers), drawn twice as large. */
const PAD = 6, CW = 170, CH = 80, R = 32, LEAF = 52, K = 2;
const SAG = 34;

interface Leaf { x: number; y: number; s: number; r: number; flip: number; fs: number; n: number; back: number; seed: number }
/** The leaves of each swag (x from its middle, y from the edge), and the bunches it hangs from. The same every visit. */
const LEAVES: { swags: Leaf[][]; knots: Leaf[] } = (() => {
  let a = 1121; const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const leaf = (x: number, y: number, tangent: number, back: number, big = 1): Leaf => {
    const flip = rnd() < 0.5 ? -1 : 1;                           // (the pictures' stems point left: a quarter turn hangs them stem up)
    return { x: x + (rnd() - 0.5) * 7, y: y + (rnd() - 0.62) * 12, s: (30 + rnd() * 15) * big, r: flip * Math.PI / 2 + tangent + (rnd() - 0.5) * 1.8, flip, fs: 0.55 + rnd() * 0.45, n: Math.floor(rnd() * 6), back, seed: rnd() };
  };
  const swags = Array.from({ length: N }, () => {
    const n = Math.round(SPAN / 4.6), all = Array.from({ length: n + 1 }, (_, i) => { const u = i / n; return leaf(SPAN * (u - 0.5), 4 + SAG * Math.sin(Math.PI * u), Math.atan2(SAG * Math.PI * Math.cos(Math.PI * u), SPAN), (i + 1) % 2); });
    return all.sort((p, q) => q.back - p.back);
  });
  const knots = Array.from({ length: (N + 1) * 5 }, (_, i) => leaf(X0 + SPAN * Math.floor(i / 5) + (rnd() - 0.5) * 14, 4 + rnd() * 9, 0, 0, 1.12));
  return { swags, knots };
})();

@Component({
  selector: 'app-roof-garland',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (kind()) { <div><canvas #c aria-hidden="true"></canvas></div> }`,
  styles: `
    /* (the picture's own box, as in rooms.scss) */
    div { position: absolute; left: -0.15%; top: -9.122%; width: 100.3%; height: 118.245%; pointer-events: none; }
    canvas { position: absolute; left: ${BOX[0] / 15.36}%; top: ${BOX[1] / 10.24}%; width: ${BOX[2] / 15.36}%; height: ${BOX[3] / 10.24}%; }
  `,
})
export class RoofGarland {
  /** The hour's light, as the room's picture (`dull-...` under a grey sky). */
  readonly light = input.required<string>();
  readonly windy = input(false);
  protected readonly kind = computed(() => (seasonalShown('july-4-bunting') ? 'bunting' : seasonalShown('thanksgiving-garland') ? 'leaves' : null));
  private readonly c = viewChild<ElementRef<HTMLCanvasElement>>('c');
  private wind = -1;
  private t = 40;
  private readonly swags = Array.from({ length: N }, (_, i) => ({ a: 0, v: 0, b: 0, bv: 0, seed: (i * 0.618) % 1 }));
  /** The picture on show, and the one coming in over it. */
  private is?: HTMLImageElement;
  private was?: HTMLImageElement;
  private fade = 1;
  private want = '';

  constructor() {
    afterRenderEffect(() => {
      const kind = this.kind(), src = kind ? `/rooms/roof-${kind}-${this.light()}.webp` : '';
      if (src === this.want) return;
      const same = !!src && this.want.startsWith(`/rooms/roof-${kind}-`);
      this.want = src; if (!same) this.is = this.was = undefined;
      if (!src) return;
      const im = new Image(); im.src = src;
      im.decode().then(() => { if (src !== this.want) return; this.was = this.is; this.is = im; this.fade = this.was ? 0 : 1; this.draw(); }, () => {});
    });
    afterRenderEffect(stop => {
      if (!this.c()) return;
      if (this.wind < 0) { this.wind = this.windy() ? 1 : 0; for (let i = 0; i < 240; i++) this.step(1 / 60); }      // (already moving when one looks)
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      let last = 0;
      stop(onTick(now => {
        const sec = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
        for (let left = sec; left > 0; left -= 1 / 90) this.step(Math.min(left, 1 / 90));
        this.fade = Math.min(1, this.fade + sec / 0.7); this.draw();
      }, steady(60)));
    });
  }

  private step(dt: number): void {
    this.t += dt * (1 + 0.5 * this.wind); this.wind += ((this.windy() ? 1 : 0) - this.wind) * (1 - Math.exp(-dt / 1.6));
    this.swags.forEach((s, i) => {
      const f = blow(X0 + SPAN * (i + 0.5), this.t, this.wind), n = Math.sin(this.t * (1.3 + s.seed) + s.seed * 30), w = 2 * Math.PI * (0.5 + 0.12 * s.seed), h = Math.tanh(f * 0.9);
      // carried over to the right, and its belly lifted toward us, each springing back at its own pace
      s.v += (w * w * (0.36 * h + 0.035 * n * (0.6 + h) - s.a) - 2 * 0.2 * w * s.v) * dt; s.a += s.v * dt;
      s.bv += (w * w * 1.5 * (0.26 * h * (1 + 0.5 * n) - s.b) - 2 * 0.24 * w * 1.22 * s.bv) * dt; s.b += s.bv * dt;
    });
  }

  private draw(): void {
    const c = this.c()?.nativeElement, g = c?.getContext('2d'); if (!c || !g || !this.is) return;
    const k = sizeOf(c).w * Math.min(devicePixelRatio || 1, 2) / BOX[2], w = Math.round(BOX[2] * k), h = Math.round(BOX[3] * k); if (!w) return;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, w, h);
    const base = () => g.setTransform(k, 0, 0, k, -BOX[0] * k, -BOX[1] * k), paint = this.kind() === 'bunting' ? this.bunting : this.leaves;
    // (the new hour's light comes in over the old: the same shapes in the same places)
    if (this.was && this.fade < 1) { base(); paint.call(this, g, this.was); g.globalAlpha = this.fade; } else this.was = undefined;
    base(); paint.call(this, g, this.is);
    base(); for (const [a, b] of FRAMES) g.clearRect(a, BOX[1], b - a, BOX[3]);
  }

  /** Swag i about its two hanging points: leaning over to the right, its belly up. */
  private hang(g: CanvasRenderingContext2D, i: number): void { const s = this.swags[i]; g.translate(X0 + SPAN * (i + 0.5), TOP); g.transform(1, 0, s.a, 1 - s.b, 0, 0); }

  private bunting(g: CanvasRenderingContext2D, im: HTMLImageElement): void {
    for (let i = 0; i < N; i++) { g.save(); this.hang(g, i); g.drawImage(im, i * CW * K, 0, CW * K, CH * K, -CW / 2, -PAD, CW, CH); g.restore(); }
    for (let i = 0; i <= N; i++) g.drawImage(im, 0, CH * K, R * K, R * K, X0 + SPAN * i - R / 2, TOP + 9 - R / 2, R, R);
  }

  private leaves(g: CanvasRenderingContext2D, im: HTMLImageElement): void {
    const one = (l: Leaf, at: number) => {
      const f = blow(at, this.t + l.seed * 0.5, this.wind), n = Math.sin(this.t * (2.6 + 2.4 * l.seed) + l.seed * 40) * Math.sin(this.t * (1.1 + l.seed) + l.seed * 17);
      g.save(); g.translate(l.x, l.y); g.rotate(l.r + f * (0.2 * n - 0.06)); g.scale(l.flip, l.fs * (1 - 0.2 * Math.min(1, f) * (0.5 + 0.5 * n)));
      g.drawImage(im, l.n * LEAF * K, l.back * LEAF * K, LEAF * K, LEAF * K, -l.s * 0.2, -l.s / 2, l.s, l.s); g.restore();
    };
    LEAVES.swags.forEach((all, i) => {
      g.save(); this.hang(g, i);
      g.strokeStyle = '#3d291a'; g.lineWidth = 1.1; g.beginPath(); for (let j = 0; j <= 20; j++) g.lineTo(SPAN * (j / 20 - 0.5), 2 + SAG * Math.sin(Math.PI * j / 20)); g.stroke();
      const mid = X0 + SPAN * (i + 0.5); for (const l of all) one(l, mid + l.x);
      g.restore();
    });
    g.save(); g.translate(0, TOP); for (const l of LEAVES.knots) one(l, l.x); g.restore();
  }
}
