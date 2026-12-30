/* RAIN DROPS ON A WINDOW PANE: beads that grow, run down as teardrops, wipe what is in their way and leave a clear trail. Used by
 * the desk's window (weather.ts) and by the window beside it (rooms/outside.ts). Coordinates: that view's px. */
interface Drop { x: number; y: number; r: number; vy: number; sliding: boolean; wob: number; lastTrail: number; bottom: number; }
interface Dot { x: number; y: number; r: number; }
/** The wet streak a running drop leaves behind: one segment per frame, fading out. */
interface Trail { x1: number; y1: number; x2: number; y2: number; w: number; age: number; }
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
