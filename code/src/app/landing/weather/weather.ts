import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, effect,
  inject, input, viewChild,
} from '@angular/core';

/**
 * Weather on the window (landing). Everything is masked to the window GLASS
 * (public/glass/mask-<time>.png from artifacts/make-glass-masks.py): the
 * monitor, frames, books, mug and radio are in front; it shows faintly behind
 * the sheer curtain.
 *
 *  rain / storm  the outside goes grey and soft through wet glass
 *                (backdrop-filter), distant rain falls, and drops bead on the
 *                glass, grow, and run down it leaving a trail (canvas).
 *                storm = heavier, slanted left -> right with the wind; the
 *                drops on the glass are blown sideways as they run.
 *  fog           a marine layer: drifting bands of haze low over the ocean,
 *                the view washed out and soft.
 *  wind          (and storm) the palms sway harder: landing toggles
 *                .scene.windy, which scales the palm-breeze sway.
 *
 * Coordinates: the canvas is drawn in scene px (1670 x 941).
 */

export type Weather = 'clear' | 'rain' | 'storm' | 'fog' | 'wind';

interface Drop { x: number; y: number; r: number; vy: number; sliding: boolean; wob: number; lastTrail: number; bottom: number; }
interface Dot { x: number; y: number; r: number; }
/** The wet streak a running drop leaves behind: one segment per frame, fading out. */
interface Trail { x1: number; y1: number; x2: number; y2: number; w: number; age: number; }
interface Streak { x: number; y: number; len: number; v: number; a: number; }

/** Where the glass is (scene px), for spawning: [x0, y0, x1, y1]. */
const PANES: [number, number, number, number][] = [
  [255, 0, 521, 358],      // left window, right of the curtain, down to the radio
  [509, 300, 521, 500],    // the strip of glass right of the radio, down to the desk
  [570, 0, 1085, 120],     // middle window, above the monitor
  [1085, 0, 1378, 507],    // middle window, right of the monitor
  [1420, 0, 1670, 507],    // right window
];
const W = 1670, H = 941;
const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

@Component({
  selector: 'app-weather',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-wx]': 'kind()', '[attr.data-time]': 'time()', '[attr.data-part]': 'part()' },
  template: `
    <!-- fog seen THROUGH the sheer curtain (fabric untouched): baked per scene -->
    <div class="curtain-fog" aria-hidden="true"></div>
    <div class="wx" aria-hidden="true">
      <div class="wet"></div>
      <div class="fog">
        <i class="haze"></i>
        <i class="band b1"></i><i class="band b2"></i><i class="band b3"></i><i class="band b4"></i>
        <!-- left window: a bank resting on the ridge, and the marine layer
             along the shore -->
        <i class="band ridge"></i><i class="band ridge r2"></i><i class="band shore"></i><i class="band shore s2"></i>
      </div>
      <canvas #c></canvas>
    </div>
  `,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; display: block; }
    .curtain-fog {
      position: absolute; left: 0; top: 0;
      width: calc(330 / 1670 * 100%); height: calc(420 / 941 * 100%);
      background: url(/glass/curtain-fog-afternoon.webp) 0 0 / 100% 100% no-repeat;
      opacity: 0; transition: opacity 1.2s ease;
    }
    :host([data-time='morning']) .curtain-fog { background-image: url(/glass/curtain-fog-morning.webp); }
    :host([data-time='evening']) .curtain-fog { background-image: url(/glass/curtain-fog-evening.webp); }
    :host([data-time='night']) .curtain-fog { background-image: url(/glass/curtain-fog-night.webp); }
    :host([data-part='outside'][data-wx='fog']) .curtain-fog { opacity: 1; }
    /* rain / storm: the same softened view through the fabric, just less of it */

    /* the window glass, per scene (artifacts/make-glass-masks.py) */
    .wx {
      position: absolute; inset: 0;
      --glass: url(/glass/mask-afternoon.png);
      -webkit-mask: var(--glass) 0 0 / 100% 100% no-repeat;
      mask: var(--glass) 0 0 / 100% 100% no-repeat;
    }
    :host([data-time='morning']) .wx { --glass: url(/glass/mask-morning.png); }
    :host([data-time='evening']) .wx { --glass: url(/glass/mask-evening.png); }
    :host([data-time='night']) .wx { --glass: url(/glass/mask-night.png); }
    /* the fog layer: through the sheer curtain too */
    :host([data-part='outside']) .wx { --glass: url(/glass/fog-afternoon.png); }
    :host([data-part='outside'][data-time='morning']) .wx { --glass: url(/glass/fog-morning.png); }
    :host([data-part='outside'][data-time='evening']) .wx { --glass: url(/glass/fog-evening.png); }
    :host([data-part='outside'][data-time='night']) .wx { --glass: url(/glass/fog-night.png); }
    /* rain / storm overcast: also greys the view through the whole curtain */
    :host([data-part='outside']:is([data-wx='rain'], [data-wx='storm'])) .wx { --glass: url(/glass/wet-afternoon.png); }
    :host([data-part='outside']:is([data-wx='rain'], [data-wx='storm'])[data-time='morning']) .wx { --glass: url(/glass/wet-morning.png); }
    :host([data-part='outside']:is([data-wx='rain'], [data-wx='storm'])[data-time='evening']) .wx { --glass: url(/glass/wet-evening.png); }
    :host([data-part='outside']:is([data-wx='rain'], [data-wx='storm'])[data-time='night']) .wx { --glass: url(/glass/wet-night.png); }
    .wx > * { position: absolute; inset: 0; opacity: 0; transition: opacity 1.2s ease; }
    canvas { width: 100%; height: 100%; }

    /* --- rain: wet glass, grey sky --- */
    .wet {
      --tint: 92, 102, 112;
      /* low grey overcast: heaviest in the sky, lighter over the water */
      background: linear-gradient(to bottom, rgba(var(--tint), 0.62) 0%, rgba(var(--tint), 0.5) 20%,
        rgba(var(--tint), 0.32) 40%, rgba(var(--tint), 0.26) 100%);
      -webkit-backdrop-filter: blur(1.6px) saturate(0.35) brightness(0.78) contrast(0.85);
      backdrop-filter: blur(1.6px) saturate(0.35) brightness(0.78) contrast(0.85);
    }
    :host([data-time='evening']) .wet { --tint: 88, 78, 84; }
    :host([data-time='night']) .wet { --tint: 12, 16, 26; }
    :host([data-wx='rain']) .wet, :host([data-wx='rain']) canvas { opacity: 1; }
    :host([data-wx='storm']) .wet, :host([data-wx='storm']) canvas { opacity: 1; }
    :host([data-wx='storm']) .wet {
      -webkit-backdrop-filter: blur(2.2px) saturate(0.25) brightness(0.62) contrast(0.85);
      backdrop-filter: blur(2.2px) saturate(0.25) brightness(0.62) contrast(0.85);
    }

    /* --- fog: marine layer over the ocean (horizon ~ y 190 = 20%) --- */
    .fog {
      --f: 226, 231, 235;
      -webkit-backdrop-filter: contrast(0.93) saturate(0.9);
      backdrop-filter: contrast(0.93) saturate(0.9);   /* no blur: it smears the frames into the haze */
    }
    :host([data-time='morning']) .fog { --f: 236, 236, 238; }
    :host([data-time='evening']) .fog { --f: 232, 196, 168; }
    :host([data-time='night']) .fog {
      --f: 62, 72, 92;
      -webkit-backdrop-filter: contrast(0.8);
      backdrop-filter: contrast(0.8);
    }
    :host([data-wx='fog']) .fog { opacity: 1; }
    .haze {
      position: absolute; inset: 0;
      background: linear-gradient(to bottom,
        rgba(var(--f), 0.9) 0%, rgba(var(--f), 0.9) 14%, rgba(var(--f), 0.86) 19.5%,
        rgba(var(--f), 0.62) 23%, rgba(var(--f), 0.32) 28%, rgba(var(--f), 0.14) 36%,
        rgba(var(--f), 0.06) 50%);   /* the whole sky socked in (no clouds), mountains faint, the view below clearing */
    }
    .band {
      position: absolute;
      height: 9%;
      border-radius: 50%;
      background: radial-gradient(closest-side, rgba(var(--f), 0.28), rgba(var(--f), 0));
      filter: blur(6px);
      animation: fog-drift linear infinite alternate;
    }
    .b1 { left: -10%; width: 70%; top: 15%; animation-duration: 70s; }
    .b2 { left: 40%; width: 75%; top: 19%; animation-duration: 95s; animation-delay: -30s; }
    .b3 { left: 10%; width: 60%; top: 25%; height: 7%; animation-duration: 80s; animation-delay: -55s; opacity: 0.8; }
    .b4 { left: 55%; width: 55%; top: 31%; height: 6%; animation-duration: 110s; animation-delay: -12s; opacity: 0.6; }
    /* scene px: ridge ~y 135-185, shore / coast ~y 215-300, x 260-520 */
    .ridge { left: 12%; width: 24%; top: 12.6%; height: 8%; animation-duration: 60s; }
    .ridge.r2 { left: 19%; width: 16%; top: 15.4%; height: 6%; animation-duration: 75s; animation-delay: -25s; }
    .shore { left: 11%; width: 26%; top: 22.5%; height: 9%; animation-duration: 65s; animation-delay: -10s; }
    .shore.s2 { left: 19%; width: 17%; top: 27%; height: 8%; animation-duration: 85s; animation-delay: -40s; }
    .ridge, .shore { background: radial-gradient(closest-side, rgba(var(--f), 1) 30%, rgba(var(--f), 0)); filter: blur(4px); }
    .ridge { opacity: 1; }
    .shore { opacity: 0.4; }
    @keyframes fog-drift { from { transform: translateX(-8%); } to { transform: translateX(8%); } }
    :host([data-part='glass']) .wet, :host([data-part='glass']) .fog { display: none; }
    :host([data-part='outside']) canvas { display: none; }
    @media (prefers-reduced-motion: reduce) { .band { animation: none; } }
  `,
})
export class WeatherFx {
  readonly kind = input<Weather>('clear');
  readonly time = input<string>('afternoon');
  /** 'outside' = fog / overcast (behind the gull); 'glass' = drops + rain (in front). */
  readonly part = input<'outside' | 'glass'>('outside');

  private canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('c');
  private raf = 0;
  private last = 0;
  private drops: Drop[] = [];
  private dots: Dot[] = [];
  private streaks: Streak[] = [];
  private trails: Trail[] = [];

  constructor() {
    const host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
    afterNextRender(() => {
      const ro = new ResizeObserver(() => this.size(host));
      ro.observe(host);
      this.size(host);
      this.destroyCbs.push(() => ro.disconnect());
    });
    effect(() => {
      const k = this.kind();
      const raining = (k === 'rain' || k === 'storm') && this.part() === 'glass';
      if (raining && !this.raf) {
        // the glass is already beaded when you arrive
        for (let i = 0; i < (this.kind() === 'storm' ? 500 : 160); i++) {
          const [x0, y0, x1, y1] = this.pane();
          this.dots.push({ x: rand(x0, x1), y: rand(y0, y1), r: rand(0.7, 2.2) });
        }
        for (let i = 0; i < (this.kind() === 'storm' ? 35 : 12); i++) {
          const [x0, y0, x1, y1] = this.pane();
          this.drops.push({ x: rand(x0, x1), y: rand(y0, y1 - 20), r: rand(2.4, 4.6), vy: 0, sliding: false,
            wob: Math.random() * 6.28, lastTrail: 0, bottom: y1 });
        }
        this.last = performance.now();
        this.raf = requestAnimationFrame(t => this.frame(t));
      }
      if (!raining && this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; this.drops = []; this.dots = []; this.streaks = []; this.trails = []; this.clear(); }
    });
    inject(DestroyRef).onDestroy(() => { cancelAnimationFrame(this.raf); this.destroyCbs.forEach(f => f()); });
  }

  private destroyCbs: (() => void)[] = [];

  private size(host: HTMLElement): void {
    const r = host.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const c = this.canvas().nativeElement;
    c.width = Math.max(1, Math.round(r.width * dpr));
    c.height = Math.max(1, Math.round(r.height * dpr));
  }

  private clear(): void {
    const c = this.canvas().nativeElement;
    c.getContext('2d')?.clearRect(0, 0, c.width, c.height);
  }

  private pane(): [number, number, number, number] {
    // weight panes by area so drops spread evenly
    const areas = PANES.map(([a, b, c, d]) => (c - a) * (d - b));
    let t = Math.random() * areas.reduce((s, v) => s + v, 0);
    for (let i = 0; i < PANES.length; i++) { t -= areas[i]; if (t <= 0) return PANES[i]; }
    return PANES[0];
  }

  private frame(now: number): void {
    this.raf = requestAnimationFrame(t => this.frame(t));
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const storm = this.kind() === 'storm';
    const night = this.time() === 'night';
    // wind blows left -> right: rain slants that way, and in a storm the
    // drops on the glass are pushed sideways as they run
    const slant = storm ? 0.42 : 0.06;

    // --- spawn ---
    if (this.dots.length < (storm ? 700 : 220)) {
      for (let i = 0, n = (storm ? 100 : 25) * dt; i < n; i++) {
        const [x0, y0, x1, y1] = this.pane();
        this.dots.push({ x: rand(x0, x1), y: rand(y0, y1), r: rand(0.7, 2.2) });
      }
    }
    if (Math.random() < (storm ? 5 : 1.4) * dt) {
      const [x0, y0, x1, y1] = this.pane();
      this.drops.push({ x: rand(x0, x1), y: rand(y0, y1 - 60), r: rand(2.4, 4.6), vy: 0, sliding: false,
        wob: Math.random() * 6.28, lastTrail: 0, bottom: y1 });
    }
    for (let i = 0, n = (storm ? 520 : 260) * dt; i < n; i++) {
      this.streaks.push({ x: rand(storm ? 0 : 200, storm ? 1600 : 1700), y: rand(-60, 300), len: rand(14, 30), v: rand(700, 1000), a: rand(0.08, 0.2) });
    }

    // --- update ---
    for (const d of this.drops) {
      if (!d.sliding) {
        d.r += dt * rand(0, 0.5);
        if (d.r > 4 && Math.random() < 0.7 * dt) d.sliding = true;
        continue;
      }
      d.vy = Math.min(d.vy + 160 * dt, 60 + d.r * 22);
      const px = d.x, py = d.y;
      d.y += d.vy * dt;
      d.wob += dt * 3;
      d.x += Math.sin(d.wob) * (storm ? 3 : 6) * dt + slant * d.vy * dt * (storm ? 0.85 : 0.25);
      // the streak starts at the teardrop's tail
      this.trails.push({ x1: px, y1: py - d.r * 1.6, x2: d.x, y2: d.y - d.r * 1.6, w: d.r * 0.7, age: 0 });
      if (d.y - d.lastTrail > 7 && Math.random() < 0.6) {
        d.lastTrail = d.y;
        this.dots.push({ x: d.x + rand(-0.6, 0.6), y: d.y - d.r * 1.2, r: rand(0.5, 1.1) });
        d.r = Math.max(2.2, d.r - 0.04);
      }
    }
    // a running drop wipes (and absorbs) the beads in its path
    for (const d of this.drops) {
      if (!d.sliding) continue;
      const rr = (d.r + 1.5) ** 2;
      for (let i = this.dots.length - 1; i >= 0; i--) {
        const p = this.dots[i];
        if (p.y > d.y - 1 && p.y < d.y + d.r + 2 && (p.x - d.x) ** 2 + (p.y - d.y) ** 2 < rr) {
          this.dots.splice(i, 1);
          d.r = Math.min(6.5, d.r + 0.05);
        }
      }
    }
    // where the glass ends under a drop depends on where it is NOW: beside the
    // radio (x 502-521) the glass runs on down to the desk
    this.drops = this.drops.filter(d => d.y < (d.x >= 507 && d.x <= 521 ? 500 : d.bottom) + 10).slice(-160);
    for (const t of this.trails) t.age += dt;
    this.trails = this.trails.filter(t => t.age < 4).slice(-6000);
    if (this.dots.length > 2000) this.dots.splice(0, this.dots.length - 2000);
    for (const s of this.streaks) { s.y += s.v * dt; s.x += s.v * dt * slant; }
    this.streaks = this.streaks.filter(s => s.y < 560);

    // --- draw ---
    const c = this.canvas().nativeElement;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(c.width / W, 0, 0, c.height / H, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const k = night ? 0.55 : 1;

    // distant rain, outside
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = night ? 'rgba(170,185,210,0.5)' : 'rgba(225,232,240,0.9)';
    for (const s of this.streaks) {
      ctx.globalAlpha = s.a * k;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.len * slant, s.y - s.len);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // beads on the glass: a dark rim and a bright lower lip (refraction)
    for (const p of this.dots) {
      ctx.fillStyle = `rgba(20,28,36,${0.3 * k})`;
      ctx.beginPath(); ctx.arc(p.x, p.y - p.r * 0.25, p.r, 0, 6.283); ctx.fill();
      ctx.fillStyle = `rgba(235,242,250,${0.45 * k})`;
      ctx.beginPath(); ctx.arc(p.x, p.y + p.r * 0.2, p.r * 0.6, 0, 6.283); ctx.fill();
    }
    // wet trails: clear water. The rivulet doesn't tint the glass, only its
    // two edges catch the light (bright on one side, a darker refraction on
    // the other) with the view showing through the middle; drying over ~7 s
    ctx.lineCap = 'butt';
    ctx.lineWidth = 0.5;
    for (const t of this.trails) {
      const f = (1 - t.age / 4) * k;
      const h = t.w / 2;
      ctx.strokeStyle = `rgba(245,250,255,${0.1 * f})`;
      ctx.beginPath(); ctx.moveTo(t.x1 + h, t.y1); ctx.lineTo(t.x2 + h, t.y2); ctx.stroke();
      ctx.strokeStyle = `rgba(15,22,30,${0.05 * f})`;
      ctx.beginPath(); ctx.moveTo(t.x1 - h, t.y1); ctx.lineTo(t.x2 - h, t.y2); ctx.stroke();
    }

    // the bigger drops: round beads at rest, TEARDROPS once they run
    for (const d of this.drops) {
      const r = d.r;
      const tail = d.sliding ? Math.min(2.6, 1.3 + d.vy / 90) : 1;     // longer when faster
      const g = ctx.createRadialGradient(d.x, d.y + r * 0.3, r * 0.1, d.x, d.y, r * 1.05);
      g.addColorStop(0, `rgba(240,246,252,${0.4 * k})`);
      g.addColorStop(0.55, `rgba(190,205,220,${0.12 * k})`);
      g.addColorStop(0.85, `rgba(15,22,30,${0.34 * k})`);
      g.addColorStop(1, 'rgba(15,22,30,0.05)');
      ctx.fillStyle = g;
      ctx.save();
      if (d.sliding && storm) {          // the tail points back up-wind
        ctx.translate(d.x, d.y); ctx.rotate(-Math.atan(slant * 0.85)); ctx.translate(-d.x, -d.y);
      }
      ctx.beginPath();
      if (d.sliding) {
        const top = d.y - r * tail;
        ctx.moveTo(d.x, top);
        ctx.bezierCurveTo(d.x + r * 0.3, top + r * 0.6, d.x + r, d.y - r * 0.7, d.x + r, d.y);
        ctx.arc(d.x, d.y, r, 0, Math.PI);
        ctx.bezierCurveTo(d.x - r, d.y - r * 0.7, d.x - r * 0.3, top + r * 0.6, d.x, top);
      } else {
        ctx.arc(d.x, d.y, r, 0, 6.283);
      }
      ctx.fill();
      ctx.restore();
      // dark rim on top, bright lip at the bottom (it refracts the sky)
      ctx.strokeStyle = `rgba(15,22,30,${0.25 * k})`;
      ctx.lineWidth = Math.max(0.5, r * 0.18);
      ctx.stroke();
      ctx.strokeStyle = `rgba(245,250,255,${0.45 * k})`;
      ctx.lineWidth = Math.max(0.5, r * 0.22);
      ctx.beginPath(); ctx.arc(d.x, d.y, r * 0.78, 0.35, Math.PI - 0.35); ctx.stroke();
      ctx.fillStyle = `rgba(255,255,255,${0.6 * k})`;
      ctx.beginPath(); ctx.arc(d.x - r * 0.35, d.y - r * 0.35, Math.max(0.5, r * 0.2), 0, 6.283); ctx.fill();
    }
  }
}
