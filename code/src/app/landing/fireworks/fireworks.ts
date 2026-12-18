import {
  ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, afterNextRender, inject, viewChild,
} from '@angular/core';
import { seasonalShown } from '../../seasonal';

/**
 * Seasonal FIREWORKS over the night ocean: New Year's Eve (tag
 * `new-year-fireworks`) and July 4th (`july-4-fireworks`). Landing mounts it
 * with the other night-sky layers, so it only ever plays in the NIGHT scene.
 *
 * Distant shells over the coast and the ocean: a rocket rises from below the
 * horizon, bursts, and its stars fall with gravity and air drag, twinkling
 * as they burn out, while the burst briefly lights the sky. Shell types:
 * peony, chrysanthemum (long trails), willow (drooping gold), ring, and
 * crackle (glitter). The show alternates singles, pairs and an occasional
 * rapid finale volley.
 *
 * Only in the LEFT window, over the bay and the lit coastline, IN FRONT of
 * the distant hills (they're closer than the ridge). One canvas, additive
 * blending, masked by night/fireworks-mask.png: the left pane of the glass
 * mask (glass/mask-night.png, x < 516), so the frame covers them. Shells
 * that go up behind the curtain show through it: a second canvas copies each
 * frame, masked to the curtain (night/fireworks-curtain-mask.png), blurred
 * and dimmed like the weave in front of it. A third canvas mirrors the show
 * onto the bay's water (night/fireworks-water-mask.png), squashed by the
 * viewing angle and broken up by an animated ripple displacement. Masks
 * come from artifacts/make-fireworks-masks.py.
 * Coordinates are scene px (1670 x 941) scaled to the canvas.
 */

type Kind = 'peony' | 'chrys' | 'willow' | 'ring' | 'crackle';
interface Spark {
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; col: string; size: number;
  trail: number; drag: number; g: number; twinkle: boolean; px?: number; py?: number;
  ox: number; oy: number; reach: number;
}
interface Rocket { x: number; y: number; vy: number; vx: number; burstY: number; kind: Kind; cols: string[]; r: number; gold: boolean; }
interface Flash { x: number; y: number; r: number; life: number; col: string; }

/** Where shells burst (scene px): only the LEFT window, over the bay and
 *  the lit coastline (between the curtain's edge ~300 and the frame ~516). */
const ZONES: [number, number, number, number][] = [
  [345, 45, 480, 165],     // the open pane
  [345, 45, 480, 165],
  [140, 50, 320, 165],     // behind the sheer curtain (seen softened through it)
];
/** Rockets go up from the shoreline; stars burn out above the city lights. */
const LAUNCH_Y = 262;
/** The far edge of the bay's water: reflections mirror about it, squashed. */
const WATER_Y = 214;
const SQUASH = 0.55;
const FLOOR_Y = 320;

const PALETTES = {
  'new-year': ['#ffd27a', '#ffc04d', '#f0f2f8', '#dfe5ee', '#5dff8f', '#3ee07a'],   // gold, silver, green only
  'july-4': ['#ff3b3b', '#ff5e5e', '#ffffff', '#f2f6ff', '#3d7bff', '#5b93ff'],     // red, white, blue only
};

const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)];

@Component({
  selector: 'app-fireworks',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (theme()) {
    <canvas #c aria-hidden="true"></canvas>
    <canvas #t class="through" aria-hidden="true"></canvas>
    <svg width="0" height="0" aria-hidden="true" style="position:absolute">
      <filter id="fw-ripple" x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence type="fractalNoise" baseFrequency="0.015 0.22" numOctaves="2" seed="7" result="n">
          <animate attributeName="baseFrequency" dur="6s" repeatCount="indefinite"
                   values="0.015 0.22; 0.017 0.26; 0.014 0.2; 0.015 0.22" />
        </feTurbulence>
        <feDisplacementMap in="SourceGraphic" in2="n" scale="10" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
    <canvas #r class="reflection" aria-hidden="true"></canvas>
  }`,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; }
    canvas {
      position: absolute; inset: 0; width: 100%; height: 100%;
      -webkit-mask: url(/night/fireworks-mask.png) no-repeat 0 0 / 100% 100%;
      mask: url(/night/fireworks-mask.png) no-repeat 0 0 / 100% 100%;
    }
    /* the same show seen THROUGH the sheer curtain: a copy of the canvas,
       softened and dimmed, only where the curtain hangs over the window */
    canvas.through {
      -webkit-mask: url(/night/fireworks-curtain-mask.png) no-repeat 0 0 / 100% 100%;
      mask: url(/night/fireworks-curtain-mask.png) no-repeat 0 0 / 100% 100%;
      filter: blur(1.6px);
      opacity: 0.5;
      mix-blend-mode: screen;
    }
    /* their REFLECTION on the bay: the show mirrored about the far water
       line, squashed by the viewing angle, broken up by rippling water */
    canvas.reflection {
      -webkit-mask: url(/night/fireworks-water-mask.png) no-repeat 0 0 / 100% 100%;
      mask: url(/night/fireworks-water-mask.png) no-repeat 0 0 / 100% 100%;
      filter: url(#fw-ripple) blur(0.6px);
      opacity: 0.7;
      mix-blend-mode: screen;
    }
    @media (prefers-reduced-motion: reduce) { canvas { display: none; } }
  `,
})
export class Fireworks {
  /** Which show, if any: the date window or the scene picker's Season pick. */
  readonly theme = computed<'new-year' | 'july-4' | null>(() =>
    seasonalShown('new-year-fireworks') ? 'new-year' : seasonalShown('july-4-fireworks') ? 'july-4' : null);
  private canvas = viewChild<ElementRef<HTMLCanvasElement>>('c');
  private through = viewChild<ElementRef<HTMLCanvasElement>>('t');
  private reflection = viewChild<ElementRef<HTMLCanvasElement>>('r');

  private sparks: Spark[] = [];
  private rockets: Rocket[] = [];
  private flashes: Flash[] = [];
  private nextAt = 0;
  private volley = 0;
  private raf = 0;
  private last = 0;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const tick = (t: number) => {
        this.raf = requestAnimationFrame(tick);
        this.frame(t);
      };
      this.raf = requestAnimationFrame(tick);
    });
    destroyRef.onDestroy(() => cancelAnimationFrame(this.raf));
  }

  private frame(t: number): void {
    const el = this.canvas()?.nativeElement;
    const theme = this.theme();
    if (!el || !theme) { this.last = t; return; }
    const dt = Math.min(0.05, this.last ? (t - this.last) / 1000 : 0.016);
    this.last = t;
    if (document.hidden) return;

    // size the canvas to its box (device pixels)
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.round(el.clientWidth * dpr), h = Math.round(el.clientHeight * dpr);
    if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
    const ctx = el.getContext('2d');
    if (!ctx || !w) return;
    const k = w / 1670;                                   // scene px -> canvas px

    // midnight on New Year's: the first 2 minutes of Jan 1 are one long finale
    const nowD = new Date();
    if (theme === 'new-year' && nowD.getMonth() === 0 && nowD.getDate() === 1
        && nowD.getHours() === 0 && nowD.getMinutes() < 2 && this.volley < 2) this.volley = 6;

    // the show: singles and pairs, now and then a rapid finale volley
    if (t >= this.nextAt) {
      this.launch(theme);
      if (this.volley > 0) { this.volley--; this.nextAt = t + rand(160, 420); }
      else if (Math.random() < 0.08) { this.volley = Math.floor(rand(6, 12)); this.nextAt = t + rand(200, 400); }
      else this.nextAt = t + (Math.random() < 0.35 ? rand(150, 350) : rand(600, 1700));
    }

    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';

    // sky glow from each burst (NOT reflected: drawn before the stars, and the
    // reflection copies a stars-only snapshot taken below)
    this.flashes = this.flashes.filter(f => (f.life -= dt) > 0);
    for (const f of this.flashes) {
      const a = Math.max(0, f.life / 0.45) ** 2 * 0.22;
      const g = ctx.createRadialGradient(f.x * k, f.y * k, 0, f.x * k, f.y * k, f.r * k);
      g.addColorStop(0, hexA(f.col, a));
      g.addColorStop(1, hexA(f.col, 0));
      ctx.fillStyle = g;
      ctx.fillRect((f.x - f.r) * k, (f.y - f.r) * k, f.r * 2 * k, f.r * 2 * k);
    }

    // rockets: a faint rising spark with a short tail, bursting at its height
    this.rockets = this.rockets.filter(r => {
      r.x += r.vx * dt; r.y += r.vy * dt; r.vy += 60 * dt;
      const tg = ctx.createLinearGradient(r.x * k, r.y * k, (r.x - r.vx * 0.12) * k, (r.y - r.vy * 0.12) * k);
      tg.addColorStop(0, 'rgba(255, 230, 180, 0.9)');
      tg.addColorStop(1, 'rgba(255, 160, 80, 0)');
      ctx.strokeStyle = tg;
      ctx.lineWidth = 1.4 * k;
      ctx.beginPath(); ctx.moveTo(r.x * k, r.y * k); ctx.lineTo((r.x - r.vx * 0.12) * k, (r.y - r.vy * 0.12) * k); ctx.stroke();
      if (r.y <= r.burstY || r.vy >= -20) { this.burst(r); return false; }
      return true;
    });

    // stars
    this.sparks = this.sparks.filter(s => {
      s.life -= dt;
      if (s.life <= 0) return false;
      s.px = s.x; s.py = s.y;
      const d = Math.exp(-s.drag * dt);
      s.vx *= d; s.vy = s.vy * d + s.g * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
      const f = s.life / s.max;                           // 1 -> 0
      let a = f < 0.35 ? f / 0.35 : 1;
      if (s.twinkle && f < 0.6) a *= Math.random() < 0.5 ? 0.25 : 1;
      // fade in as it spreads from the burst point: stacked there, the stars
      // summed into a solid white disc
      a *= Math.min(1, Math.hypot(s.x - s.ox, s.y - s.oy) / s.reach) ** 2;
      if (a <= 0.02) return true;
      if (s.trail > 0) {
        ctx.strokeStyle = hexA(s.col, a * 0.6);
        ctx.lineWidth = s.size * 0.8 * k;
        ctx.beginPath();
        ctx.moveTo(s.x * k, s.y * k);
        ctx.lineTo((s.x - s.vx * s.trail) * k, (s.y - s.vy * s.trail) * k);
        ctx.stroke();
      }
      const rr = s.size * k * (0.6 + 0.4 * f);
      ctx.fillStyle = hexA(s.col, a * 0.12);              // soft glow around each star
      ctx.beginPath(); ctx.arc(s.x * k, s.y * k, rr * 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = hexA(s.col, a);
      ctx.beginPath(); ctx.arc(s.x * k, s.y * k, rr, 0, Math.PI * 2); ctx.fill();
      // white-hot just after the burst, but only once the stars have spread
      // (stacked at the burst point they summed into a solid white disc)
      const spread = Math.hypot(s.vx, s.vy) < 55;
      if (f > 0.8 && f < 0.93 && !spread) {
        ctx.fillStyle = `rgba(255, 250, 235, ${((0.93 - f) / 0.13 * 0.45 * a).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(s.x * k, s.y * k, rr * 0.7, 0, Math.PI * 2); ctx.fill();
      }
      return s.y < FLOOR_Y;
    });

    // the copy seen through the curtain
    const tc = this.through()?.nativeElement;
    if (tc) {
      if (tc.width !== w || tc.height !== h) { tc.width = w; tc.height = h; }
      const t2 = tc.getContext('2d');
      if (t2) { t2.clearRect(0, 0, w, h); t2.drawImage(el, 0, 0); }
    }

    // the reflection: mirrored about the far water line, squashed
    const rc = this.reflection()?.nativeElement;
    if (rc) {
      if (rc.width !== w || rc.height !== h) { rc.width = w; rc.height = h; }
      const r2 = rc.getContext('2d');
      if (r2) {
        r2.setTransform(1, 0, 0, 1, 0, 0);
        r2.clearRect(0, 0, w, h);
        // y' = WATER + SQUASH * (WATER - y)
        r2.setTransform(1, 0, 0, -SQUASH, 0, WATER_Y * k * (1 + SQUASH));
        r2.drawImage(this.starsOnly(w, h), 0, 0);
      }
    }
  }

  /** The stars (no sky glow, no rockets) on their own buffer, for the
   *  reflection: reflecting the broad glow lit a visible patch of water. */
  private buf?: HTMLCanvasElement;
  private starsOnly(w: number, h: number): HTMLCanvasElement {
    const b = this.buf ??= document.createElement('canvas');
    if (b.width !== w || b.height !== h) { b.width = w; b.height = h; }
    const c = b.getContext('2d')!;
    c.clearRect(0, 0, w, h);
    c.globalCompositeOperation = 'lighter';
    const k = w / 1670;
    for (const s of this.sparks) {
      const f = s.life / s.max;
      let a = (f < 0.35 ? f / 0.35 : 1) * Math.min(1, Math.hypot(s.x - s.ox, s.y - s.oy) / s.reach) ** 2;
      if (a <= 0.02) continue;
      c.fillStyle = hexA(s.col, a);
      c.beginPath(); c.arc(s.x * k, s.y * k, s.size * k * 1.1, 0, Math.PI * 2); c.fill();
    }
    return b;
  }

  private launch(theme: 'new-year' | 'july-4'): void {
    const [x0, y0, x1, y1] = pick(ZONES);
    const burstY = rand(y0, y1);
    const x = rand(x0, x1);
    const kinds: Kind[] = theme === 'new-year'
      ? ['peony', 'chrys', 'willow', 'willow', 'ring', 'crackle', 'chrys']
      : ['peony', 'peony', 'chrys', 'ring', 'crackle', 'willow'];
    const kind = pick(kinds);
    const pal = PALETTES[theme];
    const c1 = pick(pal);
    const cols = Math.random() < 0.35 ? [c1, pick(pal)] : [c1];
    const r = rand(30, 55) * (kind === 'willow' ? 1.15 : 1);   // sized to the narrow window
    this.rockets.push({ x: x + rand(-10, 10), y: LAUNCH_Y, vx: rand(-8, 8), vy: -rand(240, 300), burstY, kind, cols, r, gold: theme === 'new-year' });
  }

  private burst(r: Rocket): void {
    const n = r.kind === 'ring' ? 60 : r.kind === 'willow' ? 110 : r.kind === 'crackle' ? 90 : 130;
    const speed = r.r * 1.55;                         // reaches ~radius r before drag stops it
    const tilt = rand(0, Math.PI);
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + rand(-0.05, 0.05);
      // a sphere seen from afar: spread the stars over the disc, denser at the rim
      let sp = speed * (r.kind === 'ring' ? 1 : Math.sqrt(rand(0.15, 1)));
      let vx = Math.cos(ang) * sp, vy = Math.sin(ang) * sp;
      if (r.kind === 'ring') { vx *= 0.75; vy *= (Math.abs(Math.cos(tilt)) * 0.6 + 0.25) * 0.75; }
      const col = r.kind === 'willow' && r.gold ? pick(['#ffcf6e', '#ffd98c', '#ffbf55']) : r.cols[i % r.cols.length];
      const willow = r.kind === 'willow';
      this.sparks.push({
        x: r.x, y: r.y, vx, vy, ox: r.x, oy: r.y, reach: r.r * 0.55,
        life: willow ? rand(2.4, 3.4) : rand(1.1, 1.8), max: 0,
        col, size: willow ? 1.1 : rand(1.3, 1.9),
        trail: r.kind === 'chrys' || willow ? 0.13 : 0.06,
        drag: willow ? 1.9 : 1.6, g: willow ? 34 : 26,
        twinkle: r.kind === 'crackle' || (willow && Math.random() < 0.4),
      });
    }
    for (const s of this.sparks) if (!s.max) s.max = s.life;
    this.flashes.push({ x: r.x, y: r.y, r: r.r * 2.6, life: 0.45, col: r.cols[0] });
  }
}

function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}
