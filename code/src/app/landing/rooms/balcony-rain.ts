import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterRenderEffect, computed, inject, input, viewChild, viewChildren } from '@angular/core';
import { onTick, steady } from '../scene-clock';
import { Streaks } from '../weather/streaks';
import type { Weather } from '../weather/weather';
import { sizeOf } from '../view-size';

/* RAIN ON THE BALCONY ITSELF (Robb: water should fall on its front and on the rail in rain and storm). Everything happens at places in FEET (the plan's: x
 * north, y east from the rail, z up) and is looked up from where one stands, so a drop lands on the bar in every view alike:
 *   behind (between the coast and the room's picture)   water off the roof's front edge, falling past
 *   in front                                            splashes along the rail's bar, beads on it, drops that swell under it and its cables and let go,
 *                                                       splashes and rings on the wet front of the floor (how far in: make-wet.py, which also made
 *                                                       the wet floor's pictures: darker boards, and the sky in the water on them)
 * Small and soft, the colour of the sky behind it: rain is seen through, never drawn in white lines. */
export type RainView = 'living-w' | 'kitchen-w' | 'balcony-w' | 'balcony-n' | 'balcony-s';
interface Eye { x: number; y: number; dir: 'w' | 'n' | 's'; from: number; to: number; }
/** The spot, the way one looks, and the stretch of rail (x) that is seen. */
const EYES: Record<RainView, Eye> = {
  'living-w': { x: 21, y: 12, dir: 'w', from: 13.4, to: 30.6 }, 'kitchen-w': { x: 24.5, y: 25.8, dir: 'w', from: 13.4, to: 30.6 },
  'balcony-w': { x: 21, y: 2.2, dir: 'w', from: 18.6, to: 23.4 }, 'balcony-n': { x: 21, y: 2.2, dir: 'n', from: 23.1, to: 30.6 }, 'balcony-s': { x: 21, y: 2.2, dir: 's', from: 13.4, to: 18.9 },
};
const EYE_Z = 4.6, G = 32;
/** The bar's top face (y from, to; z), its underside, the cables' heights, the roof's edge. */
const BAR = [0.005, 0.085, 3.52] as const, UNDER = 3.385, CABLES = [2.9, 2.35, 1.8, 1.25], ROOF = { y: -0.3, z: 8.6 };
/** Where something stands before the rail or the floor (px of the picture): nothing is drawn there. */
const BEFORE: Record<RainView, readonly (readonly [number, number, number, number])[]> = {
  'living-w': [[394, 0, 431, 1024], [1319, 0, 1367, 1024], [0, 0, 106, 1024], [1000, 575, 1454, 1024], [272, 640, 402, 800], [530, 640, 632, 800]],
  'kitchen-w': [], 'balcony-w': [], 'balcony-n': [[640, 535, 1536, 1024]], 'balcony-s': [[0, 0, 1178, 1024]],
};
/** The sky's light on water: rgb, how strong. */
const TONE: Record<string, readonly [string, number]> = { morning: ['226,232,238', 0.8], afternoon: ['206,216,228', 0.72], evening: ['214,198,184', 0.6], night: ['150,166,196', 0.42] };
const rnd = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; born: number; life: number; floor: number; }
interface Ring { x: number; y: number; born: number; r: number; }
interface Hang { x: number; y: number; z: number; born: number; grow: number; r: number; }

@Component({
  selector: 'app-balcony-rain',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.on]': 'on()', '[class.night]': "time() === 'night'", '[style.--k]': 'tone()[1]' },
  template: `
    @if (!behind() && floor()) { @for (w of ['rain', 'storm']; track w) {
      <canvas #sheet class="wet" [class.now]="weather() === w" [attr.data-src]="'wet-' + from() + '-' + w"></canvas><canvas #sheet class="shine" [class.now]="weather() === w" [attr.data-src]="'shine-' + from() + '-' + w"></canvas>
    } }
    <canvas #c class="falls" aria-hidden="true"></canvas>`,
  styles: `
    :host { position: absolute; left: -0.15%; top: -9.122%; width: 100.3%; height: 118.245%; pointer-events: none; }
    canvas { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; transition: opacity 1.2s ease; }
    :host(.on) .falls { opacity: 1; }
    /* the wet floor: it gets wet in a few seconds, and dries slowly once the rain is over */
    .wet, .shine { transition: opacity 14s ease-in; }
    .now { opacity: 1; transition: opacity 2.5s ease; }
    .shine.now { opacity: calc(var(--k) * 0.85); }
    @media (prefers-reduced-motion: reduce) { canvas.falls { display: none; } }
  `,
})
export class BalconyRain {
  readonly from = input.required<RainView>();
  readonly time = input.required<string>();
  readonly weather = input.required<Weather>();
  readonly behind = input(false);
  protected readonly on = computed(() => this.weather() === 'rain' || this.weather() === 'storm');
  protected readonly tone = computed(() => TONE[this.time()] ?? TONE['afternoon']);
  protected readonly floor = computed(() => this.from() === 'living-w' || this.from() === 'balcony-n' || this.from() === 'balcony-s');
  private readonly sheets = viewChildren<ElementRef<HTMLCanvasElement>>('sheet');
  private readonly c = viewChild.required<ElementRef<HTMLCanvasElement>>('c');

  constructor() {
    inject(DestroyRef).onDestroy(() => this.falling?.end());
    // (each sheet of water is coloured ONCE: as a colour behind a CSS mask, Safari cut it out again under every splash)
    afterRenderEffect(() => {
      const sky = this.tone()[0];
      for (const { nativeElement: c } of this.sheets()) {
        const key = `${c.dataset['src']} ${sky}`; if (c.dataset['of'] === key) continue; c.dataset['of'] = key;
        const im = new Image(); im.src = `/rooms/${c.dataset['src']}.png`;
        void im.decode().then(() => { if (c.dataset['of'] !== key) return; c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d')!; g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = c.classList.contains('wet') ? 'rgb(14,9,7)' : `rgb(${sky})`; g.fillRect(0, 0, c.width, c.height); }, () => undefined);
      }
    });
    afterRenderEffect(stop => {
      const c = this.c().nativeElement; if (!this.on() || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const g = this.behind() ? null : c.getContext('2d');
      stop(g ? this.front(c, g) : this.roof(c));
    });
  }

  /** A place in the balcony -> px of the picture, and px a foot there. */
  private at(x: number, y: number, z: number): [number, number, number] | null {
    const e = EYES[this.from()], ahead = e.dir === 'w' ? e.y - y : e.dir === 'n' ? x - e.x : e.x - x; if (ahead < 0.5) return null;
    const side = e.dir === 'w' ? x - e.x : e.dir === 'n' ? y - e.y : e.y - y, k = 768 / ahead; return [768 + side * k, 442 + (EYE_Z - z) * k, k];
  }
  private hid(px: number, py: number): boolean { return BEFORE[this.from()].some(([a, b, c, d]) => px > a && px < c && py > b && py < d); }
  private fit(c: HTMLCanvasElement, g: CanvasRenderingContext2D): boolean {
    const w = Math.round(sizeOf(c).w * Math.min(devicePixelRatio || 1, 2)), h = Math.round(w * 1024 / 1536); if (!w) return false;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.setTransform(w / 1536, 0, 0, w / 1536, 0, 0); return true;
  }
  /** Water in the air: a short soft streak, along its way. */
  private streak(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, w: number, a: number, rgb: string): void {
    const l = g.createLinearGradient(x0, y0, x1, y1); l.addColorStop(0, `rgba(${rgb},0)`); l.addColorStop(0.75, `rgba(${rgb},${a})`); l.addColorStop(1, `rgba(${rgb},${a * 0.5})`);
    g.strokeStyle = l; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  }
  /** A drop that sits or hangs: dark at its upper edge, the sky's light in its lower half, one small glint. */
  private bead(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, a: number, rgb: string): void {
    if (ry < 0.8) { g.fillStyle = `rgba(${rgb},${a * 0.8})`; g.fillRect(x - rx, y - ry, rx * 2, ry * 2); return; }
    g.fillStyle = `rgba(8,9,12,${a * 0.5})`; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 6.3); g.fill();
    g.fillStyle = `rgba(${rgb},${a * 0.5})`; g.beginPath(); g.ellipse(x, y + ry * 0.3, rx * 0.74, ry * 0.56, 0, 0, 6.3); g.fill();
    g.fillStyle = `rgba(255,255,255,${a * 0.75})`; g.beginPath(); g.ellipse(x - rx * 0.3, y - ry * 0.4, rx * 0.2, ry * 0.18, 0, 0, 6.3); g.fill();
  }

  /** Water off the roof's front edge: it gathers at the same spots and lets go again and again, some a drop at a time, a few nearly a string. */
  private falling?: Streaks;
  private roof(c: HTMLCanvasElement): () => void {
    const falling = (this.falling ??= new Streaks(c));
    const e = EYES[this.from()], storm = this.weather() === 'storm', [rgb, k] = this.tone(), n = Math.round((e.to - e.from) / (storm ? 0.36 : 0.52));
    const sites = Array.from({ length: n }, (_, i) => ({ x: e.from + (i + 0.15 + 0.7 * rnd(i + 3)) * (e.to - e.from) / n, every: (0.5 + 2.1 * rnd(i + 40) ** 2) * (storm ? 0.55 : 1), at: rnd(i + 90) * 9, big: 0.7 + 0.6 * rnd(i + 7) }));
    const fall = Math.sqrt(2 * ROOF.z / G) + 0.1;
    return onTick(now => {
      const w = Math.round(sizeOf(c).w * Math.min(devicePixelRatio || 1, 2)), h = Math.round(w * 1024 / 1536), px = w / 1536; if (!w) return;
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      const t = now / 1000;
      for (const s of sites) for (let m = Math.floor((t + s.at) / s.every); m >= 0; m--) {
        const own = 0.75 * s.every * rnd(m * 1.7 + s.at), dt = t + s.at - m * s.every - own; if (dt > fall) break; if (dt < 0) continue;       // (never quite regular)
        const z = ROOF.z - 0.5 * G * dt * dt, drift = (storm ? 1.5 : 0.12) * dt * dt, long = Math.min(0.5, 0.05 + G * dt * 0.016), p = this.at(s.x + drift, ROOF.y, z), q = this.at(s.x + drift - (storm ? 0.09 : 0.004) * long * 8, ROOF.y, z + long); if (!p || !q || z < -3) continue;
        falling.add(q[0] * px, q[1] * px, p[0] * px, p[1] * px, Math.max(0.8, 0.0085 * s.big * p[2]) * px, k * 0.72);
      }
      falling.draw(rgb);
    }, steady(60));
  }

  private front(c: HTMLCanvasElement, g: CanvasRenderingContext2D): () => void {
    const view = this.from(), e = EYES[view], storm = this.weather() === 'storm', [rgb, k] = this.tone(), near = view.startsWith('balcony'), len = e.to - e.from, rand = (a: number, b: number) => a + Math.random() * (b - a);
    const bits: Bit[] = [], rings: Ring[] = [], hangs: Hang[] = []; let last = 0, dueBar = 0, dueFloor = 0;
    // (along the rail in a side view what is near is large and rare, what is far small: the same water a foot everywhere)
    const beads = near ? Array.from({ length: Math.round(len * 34) }, (_, i) => ({ x: e.from + len * rnd(i * 3.1 + 5), y: BAR[0] + 0.072 * rnd(i * 1.9 + 2), r: 0.004 + 0.012 * rnd(i * 2.3 + 9) ** 2.2, at: rnd(i + 300) * 60, life: 9 + 24 * rnd(i + 500) })) : [];
    for (let i = 0; i < len * (near ? 5 : 3); i++) hangs.push(this.hang(e, performance.now() / 1000 - rand(0, 4)));
    const splash = (x: number, y: number, z: number, t: number, big: number) => { for (let i = 0, n = 2 + Math.floor(Math.random() * 4); i < n; i++) { const a = Math.random() * 6.28, v = rand(0.5, 2) * big; bits.push({ x, y, z, vx: Math.cos(a) * v + (storm ? 1.6 : 0.1), vy: Math.sin(a) * v * 0.7 + (storm ? 0.5 : 0), vz: rand(1.5, 3.6) * big, r: rand(0.0025, 0.0062) * big, born: t, life: 0.5, floor: z }); } };
    return onTick(now => {
      if (!this.fit(c, g)) return; const t = now / 1000, dt = last ? Math.min(0.05, t - last) : 0.016; last = t;
      // ---- the bar: a wet gleam along it, beads, splashes
      dueBar += dt * len * (storm ? 20 : 10); while (dueBar > 1) { dueBar--; splash(rand(e.from, e.to), rand(BAR[0], BAR[1]), BAR[2], t, storm ? 1.15 : 0.9); }
      dueFloor += dt * len * (near ? 0.6 : 1) * (storm ? 11 : 4); while (dueFloor > 1) { dueFloor--; const x = rand(e.from, e.to), y = 0.2 + (storm ? 2.3 : 1.15) * Math.random() ** 1.7; splash(x, y, 0, t, 0.8); rings.push({ x, y, born: t, r: rand(0.05, 0.11) }); }
      for (const b of beads) {
        const u = ((t + b.at) % b.life) / b.life, p = this.at(b.x, b.y, BAR[2]); if (!p) continue; const r = b.r * p[2] * (0.45 + 0.55 * Math.min(1, u * 1.6)), a = Math.min(1, u * 8, (1 - u) * 14);
        // (lying on the bar, seen from above and before it: flatter than round)
        if (!this.hid(p[0], p[1])) this.bead(g, p[0], p[1], r, r * (e.dir === 'w' ? 0.5 : 0.62), a * k * 1.15, rgb);
      }
      // ---- under the bar and the cables a drop swells, hangs a moment, and lets go
      hangs.forEach((h, i) => {
        const age = t - h.born, u = Math.min(1, age / h.grow), z = h.z - Math.max(0, age - h.grow) ** 2 * 0.5 * G, p = this.at(h.x, h.y, z); if (!p || z < 0.02) { if (z < 0.02 && p) rings.push({ x: h.x, y: h.y + 0.1, born: t, r: 0.05 }); hangs[i] = this.hang(e, t); return; }
        if (this.hid(p[0], p[1])) return; const r = h.r * p[2] * Math.sqrt(u);
        if (u < 1) this.bead(g, p[0], p[1] + r * 0.9, r * (1 - 0.16 * u), r * (0.8 + 0.5 * u), k * 1.2, rgb); else { const v = (age - h.grow) * G * 0.016 * p[2]; this.streak(g, p[0], p[1] - v - r, p[0], p[1] + r, Math.max(0.8, r * 1.2), k * 0.85, rgb); }
      });
      // ---- rings on the wet boards
      for (let i = rings.length - 1; i >= 0; i--) {
        const o = rings[i], u = (t - o.born) / 0.42; if (u >= 1) { rings.splice(i, 1); continue; }
        const p = this.at(o.x, o.y, 0.005); if (!p || this.hid(p[0], p[1])) continue; const r = o.r * p[2] * (0.25 + 0.75 * Math.sqrt(u)); g.strokeStyle = `rgba(${rgb},${(1 - u) * k * 0.5})`; g.lineWidth = Math.max(0.6, 0.004 * p[2]); g.beginPath(); g.ellipse(p[0], p[1], r, r * Math.min(0.9, EYE_Z * p[2] / 768), 0, 0, 6.3); g.stroke();
      }
      // ---- what the splashes throw up (far off they are specks: all those of one strength in one stroke)
      const specks: number[][] = [[], [], [], []];
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i]; b.vz -= G * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const age = t - b.born; if (age > b.life || b.z < b.floor && b.vz < 0) { bits.splice(i, 1); continue; }
        const p = this.at(b.x, b.y, b.z), q = this.at(b.x - b.vx * 0.012, b.y - b.vy * 0.012, b.z - b.vz * 0.012); if (!p || !q || this.hid(p[0], p[1])) continue;
        const a = Math.min(1, (b.life - age) * 6);
        if (!near) { specks[Math.min(3, Math.floor(a * 4))].push(q[0], q[1], p[0], p[1]); continue; }
        this.streak(g, q[0], q[1], p[0], p[1], Math.max(0.75, b.r * p[2]), k * 0.9 * a, rgb);
      }
      g.lineWidth = 0.8; g.lineCap = 'round';
      specks.forEach((s, i) => { if (!s.length) return; g.strokeStyle = `rgba(${rgb},${k * 0.72 * (i + 0.5) / 3.5})`; g.beginPath(); for (let n = 0; n < s.length; n += 4) { g.moveTo(s[n], s[n + 1]); g.lineTo(s[n + 2], s[n + 3]); } g.stroke(); });
    }, steady(60));
  }
  private hang(e: Eye, born: number): Hang { const bar = Math.random() < 0.6; return { x: e.from + Math.random() * (e.to - e.from), y: bar ? 0.06 : 0.02, z: bar ? UNDER : CABLES[Math.floor(Math.random() * CABLES.length)], born, grow: 0.8 + Math.random() * 4.5, r: 0.008 + Math.random() * 0.007 }; }
}
