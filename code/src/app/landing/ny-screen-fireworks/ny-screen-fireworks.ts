import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, inject, viewChild } from '@angular/core';

/**
 * New Year's: fireworks ON THE MONITOR SCREEN behind "Happy / New Year /
 * <year>" (tag `new-year-countdown`; mounted inside `.ny-screen` only while
 * the message shows, so it starts and stops with it). A small canvas show:
 * rockets leave from the bottom CENTRE and arc out to the left and right
 * (often in pairs), bursting at the top of the arc: peonies, rings and gold
 * willows, some with glitter, up to five shells in the air. Gold / silver /
 * green, the same palette as the window fireworks. Additive.
 */
const COLORS = ['#ffd27a', '#ffc04d', '#f0f2f8', '#dfe5ee', '#5dff8f', '#3ee07a'];
const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

interface Spark { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; drag: number; fall: number; glitter: boolean; }
interface Rocket { x: number; y: number; vx: number; vy: number; color: string; }

@Component({
  selector: 'app-ny-screen-fireworks',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #c aria-hidden="true"></canvas>`,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; }
    canvas { width: 100%; height: 100%; display: block; }
    @media (prefers-reduced-motion: reduce) { canvas { display: none; } }
  `,
})
export class NyScreenFireworks {
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('c');
  private readonly destroy = inject(DestroyRef);

  constructor() {
    let raf = 0;
    afterNextRender(() => {
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
      const el = this.canvas().nativeElement;
      const ctx = el.getContext('2d');
      if (!ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      let w = 0, h = 0;
      const size = () => {
        const r = el.getBoundingClientRect();
        w = Math.max(1, r.width); h = Math.max(1, r.height);
        el.width = Math.round(w * dpr); el.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      size();

      const sparks: Spark[] = [];
      const rockets: Rocket[] = [];
      let nextLaunch = 0;
      let last = performance.now();

      /** Every rocket leaves from the bottom CENTRE and arcs out to the left
       *  or right, bursting at the top of its arc (gravity G in canvas px/s²). */
      const G = () => 0.9 * h;
      const pickColor = () => COLORS[Math.floor(Math.random() * COLORS.length)];
      const launch = (side: -1 | 1) => {
        const bx = w / 2 + side * rand(0.14, 0.38) * w;   // burst x, left or right of centre
        const by = rand(0.1, 0.38) * h;                    // burst y (apex)
        const vy = -Math.sqrt(2 * G() * (h - by));         // just enough to reach the apex
        const t = -vy / G();                               // time to the apex
        rockets.push({ x: w / 2 + rand(-0.015, 0.015) * w, y: h, vx: (bx - w / 2) / t, vy, color: pickColor() });
      };
      const burst = (r: Rocket) => {
        const kind = Math.random();
        const willow = kind < 0.25;            // long, drooping gold trails
        const ring = !willow && kind < 0.45;   // a clean ring
        const n = Math.round(willow ? rand(55, 75) : ring ? rand(40, 56) : rand(70, 100));
        const speed = rand(0.3, 0.42) * h;
        const two = Math.random() < 0.45 ? pickColor() : r.color;
        for (let i = 0; i < n; i++) {
          const a = ring ? (i / n) * Math.PI * 2 : Math.random() * Math.PI * 2;
          const s = speed * (ring ? rand(0.92, 1) : Math.sqrt(Math.random()) * rand(0.85, 1.05));
          const max = willow ? rand(1.8, 2.6) : rand(1.2, 1.9);
          sparks.push({
            x: r.x, y: r.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: max, max,
            color: willow ? '#ffc04d' : i % 2 ? two : r.color,
            size: Math.max(0.9, h * (willow ? 0.0075 : 0.009)),
            drag: willow ? 2.4 : 1.5, fall: willow ? 0.2 : 0.14, glitter: !willow && Math.random() < 0.3,
          });
        }
      };

      const frame = (now: number) => {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (now >= nextLaunch && rockets.length < 5) {
          // often a pair, one each way; otherwise a single to a random side
          if (Math.random() < 0.4) { launch(-1); launch(1); }
          else launch(Math.random() < 0.5 ? -1 : 1);
          nextLaunch = now + rand(220, 650);
        }

        // fade the previous frame toward clear: short trails
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'lighter';

        for (let i = rockets.length - 1; i >= 0; i--) {
          const r = rockets[i];
          r.vy += G() * dt;
          r.x += r.vx * dt; r.y += r.vy * dt;
          // the climbing head plus a few falling sparks for its trail
          ctx.globalAlpha = 0.9;
          ctx.fillStyle = '#fff4d6';
          ctx.beginPath(); ctx.arc(r.x, r.y, Math.max(0.9, h * 0.007), 0, Math.PI * 2); ctx.fill();
          if (Math.random() < 0.7) sparks.push({ x: r.x, y: r.y, vx: rand(-6, 6), vy: rand(0, 12), life: 0.35, max: 0.35,
            color: '#ffc04d', size: Math.max(0.6, h * 0.005), drag: 3, fall: 0.05, glitter: false });
          if (r.vy >= 0) { burst(r); rockets.splice(i, 1); }
        }
        for (let i = sparks.length - 1; i >= 0; i--) {
          const p = sparks[i];
          p.life -= dt;
          if (p.life <= 0) { sparks.splice(i, 1); continue; }
          p.vx *= 1 - p.drag * dt; p.vy = p.vy * (1 - p.drag * dt) + p.fall * h * dt;
          p.x += p.vx * dt; p.y += p.vy * dt;
          const k = p.life / p.max;
          // glitter twinkles; everything crackles a little as it dies
          ctx.globalAlpha = (p.glitter && Math.random() < 0.45) || (k < 0.3 && Math.random() < 0.3) ? 0 : Math.min(1, k * 1.3);
          ctx.fillStyle = p.color;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.6 + 0.4 * k), 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
      const ro = new ResizeObserver(size);
      ro.observe(el);
      this.destroy.onDestroy(() => ro.disconnect());
    });
    this.destroy.onDestroy(() => cancelAnimationFrame(raf));
  }
}
