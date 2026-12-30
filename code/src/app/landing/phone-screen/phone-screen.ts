import { Component, DestroyRef, ElementRef, afterNextRender, inject, input, effect, viewChild } from '@angular/core';

/** Flat phone screen (360 x 780) -> the iPhone on the desk, scene px from .phone-app's corner
 *  (a homography; printed by artifacts/make-phone-apps.py). */
const PHONE_H = [0.35024645, -0.075655954, 60.375, 0.040899857, 0.16904038, 3.75, -4.0896516e-05, -0.00020642513];
const FLAT_W = 360, FLAT_H = 780, GAP = 24;          // flat px; GAP = the black between two apps in a swipe
const K = 3, W = 192 * K, H = 186 * K;               // the canvas: .phone-app's box at 3x
const STRIP = 6;                                     // flat rows bent at a time
const SWIPE_MS = 550;

/**
 * The iPhone's screen: a row of app screens side by side, `slide` the one in view; a change of `slide` swipes to it.
 * Drawn to a canvas, bent to the phone a few rows at a time, and cut to its screen (rounded corners, notch) by
 * phone/mask.webp. (A CSS matrix3d did this in Chrome, but WebKit dropped its perspective: the picture fell short of
 * the phone's foot.) Opening, closing and timing: Landing, and .phone-app in styles.scss.
 */
@Component({
  selector: 'app-phone-screen',
  template: `<canvas #c width="${W}" height="${H}"></canvas>`,
  styles: `:host { display: block; } canvas { display: block; width: 100%; height: 100%; }`,
})
export class PhoneScreen {
  readonly apps = input.required<readonly string[]>();
  readonly slide = input(0);
  /** Not in view: a change of slide just jumps there. */
  readonly open = input(false);

  private canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('c');
  private pics: HTMLImageElement[] = [];
  private mask?: HTMLImageElement;
  private at = 0;                                    // where the row stands, in apps
  private raf = 0;

  constructor() {
    afterNextRender(() => {
      this.at = this.slide();
      const load = (src: string) => { const i = new Image(); i.onload = () => this.draw(); i.src = src; return i; };
      this.mask = load('/phone/mask.webp');
      this.pics = this.apps().map(a => load(`/phone/${a}.webp`));
    });
    effect(() => this.go(this.slide()));
    inject(DestroyRef).onDestroy(() => { if (this.raf) cancelAnimationFrame(this.raf); });
  }

  private go(to: number): void {
    if (typeof window === 'undefined' || to === this.at) return;
    cancelAnimationFrame(this.raf);
    if (!this.open() || matchMedia('(prefers-reduced-motion: reduce)').matches) { this.at = to; this.draw(); return; }
    const from = this.at;
    let t0 = 0;
    const step = (now: number) => {
      t0 ||= now;
      const t = Math.min(1, (now - t0) / SWIPE_MS);
      this.at = from + (to - from) * (1 - (1 - t) ** 3);           // quick off the finger, easing to rest
      this.draw();
      if (t < 1) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  private draw(): void {
    const ctx = this.canvas().nativeElement.getContext('2d');
    if (!ctx || !this.mask?.complete || !this.mask.naturalWidth) return;
    const [a, b, c, d, e, f, g, h] = PHONE_H;
    const to = (u: number, v: number) => { const w = g * u + h * v + 1; return [(a * u + b * v + c) / w * K, (d * u + e * v + f) / w * K]; };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, W, H);
    for (let v = 0; v < FLAT_H; v += STRIP) {
      const rows = Math.min(STRIP + 1, FLAT_H - v);                 // (one row over the next strip: no seam)
      const p = to(0, v), q = to(FLAT_W, v), r = to(0, v + rows);
      ctx.setTransform((q[0] - p[0]) / FLAT_W, (q[1] - p[1]) / FLAT_W, (r[0] - p[0]) / rows, (r[1] - p[1]) / rows, p[0], p[1]);
      this.pics.forEach((pic, i) => {
        const x = (i - this.at) * (FLAT_W + GAP);
        if (Math.abs(x) < FLAT_W + GAP && pic.complete && pic.naturalWidth) ctx.drawImage(pic, 0, v, FLAT_W, rows, x, 0, FLAT_W, rows);
      });
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(this.mask, 0, 0, W, H);
  }
}
