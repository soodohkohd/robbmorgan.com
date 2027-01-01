/* RAIN DROPS ON A WINDOW PANE: beads that grow, run down as teardrops, wipe what is in their way and leave a clear trail. Used by
 * the desk's window (weather.ts) and by the window beside it (rooms/outside.ts). Coordinates: that view's px. */
interface Drop { x: number; y: number; r: number; vy: number; sliding: boolean; wob: number; lastTrail: number; bottom: number; }
interface Dot { x: number; y: number; r: number; }
/** The wet streak a running drop leaves behind: one segment per frame, fading out. */
interface Trail { x1: number; y1: number; x2: number; y2: number; w: number; age: number; baked?: boolean; }
export type Pane = readonly [number, number, number, number];
const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

export class GlassDrops {
  private drops: Drop[] = [];
  private dots: Dot[] = [];
  private trails: Trail[] = [];
  /** `share`: how much glass this is against the desk's (1): as many drops to the foot. `end`: how far down the glass goes under a drop. */
  constructor(private readonly panes: readonly Pane[], private readonly share = 1, private readonly end: (d: { x: number; bottom: number }) => number = d => d.bottom) {}

  /** The glass is already beaded when you arrive. */
  wet(storm: boolean): void {
    for (let i = 0; i < (storm ? 500 : 160) * this.share; i++) { const [x0, y0, x1, y1] = this.pane(); this.dots.push({ x: rand(x0, x1), y: rand(y0, y1), r: rand(0.7, 2.2) }); }
    for (let i = 0; i < (storm ? 35 : 12) * this.share; i++) {
      const [x0, y0, x1, y1] = this.pane();
      this.drops.push({ x: rand(x0, x1), y: rand(y0, y1 - 20), r: rand(2.4, 4.6), vy: 0, sliding: false, wob: Math.random() * 6.28, lastTrail: 0, bottom: y1 });
    }
  }
  dry(): void { this.drops = []; this.dots = []; this.trails = []; }

  private pane(): Pane {
    // weight panes by area so drops spread evenly
    const areas = this.panes.map(([a, b, c, d]) => (c - a) * (d - b));
    let t = Math.random() * areas.reduce((s, v) => s + v, 0);
    for (let i = 0; i < this.panes.length; i++) { t -= areas[i]; if (t <= 0) return this.panes[i]; }
    return this.panes[0];
  }

  step(dt: number, storm: boolean): void {
    const slant = storm ? 0.42 : 0.06;       // (in a storm the drops are pushed sideways as they run)
    if (this.dots.length < (storm ? 700 : 220) * this.share) {
      for (let i = 0, n = (storm ? 100 : 25) * this.share * dt; i < n; i++) {
        const [x0, y0, x1, y1] = this.pane();
        this.dots.push({ x: rand(x0, x1), y: rand(y0, y1), r: rand(0.7, 2.2) });
      }
    }
    if (Math.random() < (storm ? 5 : 1.4) * this.share * dt) {
      const [x0, y0, x1, y1] = this.pane();
      this.drops.push({ x: rand(x0, x1), y: rand(y0, y1 - 60), r: rand(2.4, 4.6), vy: 0, sliding: false,
        wob: Math.random() * 6.28, lastTrail: 0, bottom: y1 });
    }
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
    // (where the glass ends under a drop depends on where it is NOW)
    this.drops = this.drops.filter(d => d.y < this.end(d) + 10).slice(-160);
    for (const t of this.trails) t.age += dt;
    this.trails = this.trails.filter(t => t.age < 4).slice(-6000);
    if (this.dots.length > 2000) this.dots.splice(0, this.dots.length - 2000);
  }

  /** `k`: how much light there is for them to catch (night 0.55). */
  draw(ctx: CanvasRenderingContext2D, storm: boolean, k: number): void {
    const slant = storm ? 0.42 : 0.06;
    // THE STILL WATER (beads, and the streaks that only fade) is a picture of its own, made anew a dozen times a second and laid down whole: they were up to
    // ten thousand separate strokes on EVERY frame, most of what rain cost the processor. Streaks younger than the picture are drawn live.
    const c = ctx.canvas, now = performance.now();
    if (!this.still) this.still = document.createElement('canvas');
    if (now - this.stillAt > 80 || this.still.width !== c.width || this.still.height !== c.height || this.stillK !== k) {
      this.stillAt = now; this.stillK = k;
      if (this.still.width !== c.width || this.still.height !== c.height) { this.still.width = c.width; this.still.height = c.height; }
      const g = this.still.getContext('2d')!; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.setTransform(ctx.getTransform());
      // beads on the glass: a dark rim and a bright lower lip (refraction)
      for (const [fill, dy, kr] of [[`rgba(20,28,36,${0.3 * k})`, -0.25, 1], [`rgba(235,242,250,${0.45 * k})`, 0.2, 0.6]] as const) {
        g.fillStyle = fill; g.beginPath();
        for (const p of this.dots) { const x = p.x, y = p.y + p.r * dy, r = p.r * kr; g.moveTo(x + r, y); g.arc(x, y, r, 0, 6.283); }
        g.fill();
      }
      for (const t of this.trails) t.baked = true;
      this.streaks(g, this.trails, k);
    }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(this.still, 0, 0); ctx.restore();
    const fresh: Trail[] = []; for (let i = this.trails.length - 1; i >= 0 && !this.trails[i].baked; i--) fresh.push(this.trails[i]);
    if (fresh.length) this.streaks(ctx, fresh, k);

    // the bigger drops: round beads at rest, TEARDROPS once they run
    for (const d of this.drops) {
      const r = d.r;
      if (!d.sliding) { const q = this.resting(k), w = r * 2.5; ctx.drawImage(q, d.x - w / 2, d.y - w / 2, w, w); continue; }      // (all alike but for their size)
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

  private still?: HTMLCanvasElement;
  private stillAt = 0;
  private stillK = 0;
  private rest?: { k: number; c: HTMLCanvasElement };
  /** Wet trails: clear water. The rivulet doesn't tint the glass, only its two edges catch the light (bright on one side, a darker refraction on
   *  the other) with the view showing through the middle; drying over ~4 s (in sixteen steps, each one stroke). */
  private streaks(g: CanvasRenderingContext2D, trails: readonly Trail[], k: number): void {
    g.lineCap = 'butt'; g.lineWidth = 0.5;
    const by: Trail[][] = Array.from({ length: 16 }, () => []);
    for (const t of trails) by[Math.min(15, Math.max(0, Math.floor(t.age * 4)))].push(t);
    by.forEach((list, q) => {
      if (!list.length) return;
      const f = (1 - (q + 0.5) / 16) * k;
      for (const [col, s] of [[`rgba(245,250,255,${0.1 * f})`, 0.5], [`rgba(15,22,30,${0.05 * f})`, -0.5]] as const) {
        g.strokeStyle = col; g.beginPath(); for (const t of list) { g.moveTo(t.x1 + t.w * s, t.y1); g.lineTo(t.x2 + t.w * s, t.y2); } g.stroke();
      }
    });
  }
  /** A drop at rest, drawn once (r = 1 is 20 px of it): dark rim on top, bright lip at the bottom (it refracts the sky), one glint. */
  private resting(k: number): HTMLCanvasElement {
    if (this.rest?.k === k) return this.rest.c;
    const c = document.createElement('canvas'); c.width = c.height = 50; const g = c.getContext('2d')!; g.translate(25, 25); g.scale(20, 20);
    const l = g.createRadialGradient(0, 0.3, 0.1, 0, 0, 1.05);
    l.addColorStop(0, `rgba(240,246,252,${0.4 * k})`); l.addColorStop(0.55, `rgba(190,205,220,${0.12 * k})`); l.addColorStop(0.85, `rgba(15,22,30,${0.34 * k})`); l.addColorStop(1, 'rgba(15,22,30,0.05)');
    g.fillStyle = l; g.beginPath(); g.arc(0, 0, 1, 0, 6.283); g.fill();
    g.strokeStyle = `rgba(15,22,30,${0.25 * k})`; g.lineWidth = 0.18; g.stroke();
    g.strokeStyle = `rgba(245,250,255,${0.45 * k})`; g.lineWidth = 0.22; g.beginPath(); g.arc(0, 0, 0.78, 0.35, Math.PI - 0.35); g.stroke();
    g.fillStyle = `rgba(255,255,255,${0.6 * k})`; g.beginPath(); g.arc(-0.35, -0.35, 0.2, 0, 6.283); g.fill();
    this.rest = { k, c }; return c;
  }
}
