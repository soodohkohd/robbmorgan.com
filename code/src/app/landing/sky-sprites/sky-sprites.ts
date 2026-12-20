import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, signal, viewChild } from '@angular/core';

const W = 1670, H = 200, CQW = 100 / 1670;
/** The cloud sprites (code/public/sky/cloud-<n>.png, from artifacts/make-cloud-sprites.py): [w, h] scene px. */
const SETS: Record<string, [number, number][]> = {
  // the mid-day photo's clouds above the monitor
  cloud: [[140, 40], [142, 63], [216, 57], [86, 27]],
  // the same clouds in evening light (make-cloud-sprites.py)
  'cloud-e': [[140, 40], [142, 63], [216, 57], [86, 27]],
  'cloud-d': [[140, 40], [142, 63], [216, 57], [86, 27]],
};

/** One deck of clouds: `gap` px between clouds on average (sparse = large),
 *  the band of heights their TOPS may take, their size range, how solid
 *  they are, and how fast the deck goes relative to the weather's speed
 *  (high, near clouds pass quicker than the far ones low over the hills). */
interface Deck { gap: number; y: [number, number]; scale: [number, number]; alpha: [number, number]; speed: number; seed: number; }
/** Per time of day: the decks, and how much the sprites are softened (px blur). */
const SKIES: Record<string, { decks: Deck[]; soft: number; stretch: number; sprite?: string; use?: number; lit?: string; moon?: [number, number, number]; mask?: string; stars?: number }> = {
  // Morning (Robb: "mid-day clouds but sparse and softer", like the photo's own
  // morning cloud: soft, fluffy, long and low). The real mid-day clouds,
  // softened, drawn out sideways a little, never fully solid.
  morning: {
    soft: 0.9, stretch: 1.3, use: 4,
    decks: [
      { gap: 880, y: [12, 52], scale: [1.25, 1.8], alpha: [0.82, 1], speed: 1.25, seed: 11 },
      { gap: 760, y: [64, 100], scale: [0.8, 1.15], alpha: [0.62, 0.86], speed: 0.7, seed: 29 },
    ],
  },
  // Mid-day: the photo's own clouds, as they are (crisp, bright), in about
  // the amount the picture has: small ones high up, the bigger banks lower.
  afternoon: {
    // (as they are in the picture: not softened, stretched or thinned; Robb: stay with the original look)
    soft: 0, stretch: 1,
    decks: [
      { gap: 360, y: [4, 36], scale: [0.9, 1.15], alpha: [1, 1], speed: 1.25, seed: 71 },
      { gap: 420, y: [40, 66], scale: [0.95, 1.2], alpha: [1, 1], speed: 0.95, seed: 83 },
      { gap: 300, y: [62, 96], scale: [0.9, 1.15], alpha: [1, 1], speed: 0.7, seed: 97 },
      { gap: 260, y: [96, 122], scale: [0.95, 1.25], alpha: [0.92, 1], speed: 0.5, seed: 113 },
    ],
  },
  // Evening: the same clouds in sunset light (cloud-e-<n>.png: gold tops,
  // dusky bodies), a broken deck about as full as the photo's.
  evening: {
    soft: 0.15, stretch: 1.05, sprite: 'cloud-e',
    decks: [
      { gap: 330, y: [2, 36], scale: [1.0, 1.5], alpha: [0.85, 1], speed: 1.25, seed: 131 },
      { gap: 280, y: [32, 70], scale: [1.1, 1.6], alpha: [0.85, 1], speed: 0.95, seed: 149 },
      { gap: 230, y: [66, 100], scale: [0.9, 1.35], alpha: [0.8, 1], speed: 0.7, seed: 167 },
      { gap: 200, y: [100, 128], scale: [0.9, 1.3], alpha: [0.7, 0.95], speed: 0.5, seed: 181 },
    ],
  },
  // Night (Robb: "I won't notice or hardly see the clouds until they get close
  // to the moon and then are highlighted by the light of the moon"). The
  // night sky is EMPTY (base-night.png: the painted clouds taken out, the moon kept); over it drift
  // clouds barely lighter than the dark (cloud-d), and within `moon`'s radius
  // (x, y, radius, scene px) the same clouds are drawn moonlit (cloud-n),
  // strongest right beside the moon and falling away from it.
  night: {
    // (fewer and fainter than first shown: Robb, "too much"; and a low deck, so there is movement under the moon too)
    soft: 0.3, stretch: 1.15, sprite: 'cloud-d', lit: 'cloud-n', moon: [1574.5, 126, 230], mask: 'evening', stars: 260,
    decks: [
      { gap: 620, y: [6, 50], scale: [1.1, 1.6], alpha: [0.95, 1], speed: 1.25, seed: 211 },
      { gap: 560, y: [56, 104], scale: [1.0, 1.45], alpha: [0.95, 1], speed: 0.9, seed: 223 },
      { gap: 520, y: [118, 152], scale: [0.75, 1.1], alpha: [0.9, 1], speed: 0.6, seed: 239 },
    ],
  },
};

/** How far each deck has drifted (scene px), module scope: the sky keeps its place across page trips. */
const drift: Record<string, number[]> = {};
let driftAt = 0;
const rnd = (k: number, s: number) => { const v = Math.sin(k * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };

/**
 * The drifting sky, version 2 (Dec 2026): an EMPTY sky (sky/base-<time>.png,
 * the photo's sky with its clouds taken out) and, over it, real clouds as
 * sprites, each a whole cloud with its own soft edge. Every cloud that
 * comes by is its own draw: its own sprite, size, height, mirroring and
 * strength (all from a hash of its index, so the sky is the same for every
 * visitor but never a repeating reel), and the decks go at different
 * speeds, so they pass one another. Nothing is cut from behind frames or
 * filled in: that is what every earlier version got wrong.
 * A 2D canvas (a handful of images), masked to the open sky by
 * sky/mask-<time>.png; mounted after the palm clean plate. Off under
 * reduced motion.
 */
@Component({
  selector: 'app-sky-sprites',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #cv aria-hidden="true"></canvas>`,
  host: { '[class.on]': 'ready() && !hidden()', '[style.--m]': 'maskUrl()' },
  styles: `
    :host {
      position: absolute; left: 0; top: 0; width: 100%; height: ${H * CQW}cqw; pointer-events: none; opacity: 0;
      -webkit-mask: var(--m) 0 0 / 100% 100% no-repeat; mask: var(--m) 0 0 / 100% 100% no-repeat;
      -webkit-mask-mode: luminance; mask-mode: luminance;
    }
    :host(.on) { opacity: 1; transition: opacity 350ms ease; }
    canvas { display: block; width: 100%; height: 100%; }
    @media (prefers-reduced-motion: reduce) { :host { display: none; } }
  `,
})
export class SkySprites {
  readonly time = input.required<string>();
  readonly hidden = input(false);
  /** Scene px / s: very slow on a clear or rainy day, quicker in wind. */
  readonly speed = input(2.2);
  readonly ready = signal(false);
  private readonly cv = viewChild.required<ElementRef<HTMLCanvasElement>>('cv');
  private base: HTMLImageElement | null = null;
  private sprites: HTMLImageElement[] = [];
  private lit: HTMLImageElement[] = [];
  private off: HTMLCanvasElement | null = null;
  maskUrl(): string { return `url(/sky/mask-${SKIES[this.time()]?.mask ?? this.time()}.png)`; }
  private raf = 0;
  private load = 0;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const vis = () => (document.hidden ? this.stop() : this.start());
      document.addEventListener('visibilitychange', vis);
      destroyRef.onDestroy(() => { document.removeEventListener('visibilitychange', vis); this.stop(); });
      this.fetch(this.time());
    });
    effect(() => { const t = this.time(); if (this.sprites.length) this.fetch(t); });
  }

  private fetch(time: string): void {
    const id = ++this.load;
    this.ready.set(false);
    if (!SKIES[time]) return;
    const img = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
    const sk = SKIES[time], set = sk.sprite ?? 'cloud', n = SETS[set].length;
    Promise.all([img(`/sky/base-${time}.png`), ...SETS[set].map((_, i) => img(`/sky/${set}-${i}.png`)), ...(sk.lit ? SETS[set].map((_, i) => img(`/sky/${sk.lit}-${i}.png`)) : [])]).then(([b, ...s]) => {
      if (id !== this.load) return;
      this.base = b; this.sprites = (s as HTMLImageElement[]).slice(0, n); this.lit = (s as HTMLImageElement[]).slice(n);
      this.draw(); this.ready.set(true); this.start();
    }, () => { /* no assets: the still sky shows */ });
  }

  private draw(): void {
    const sky = SKIES[this.time()], c = this.cv().nativeElement, base = this.base;
    if (!sky || (!base && !sky.moon)) return;
    const SPRITES = SETS[sky.sprite ?? 'cloud'].slice(0, sky.use ?? 99);
    const k = Math.min(devicePixelRatio || 1, 2) * c.clientWidth / W;
    const w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const g = c.getContext('2d')!;
    const now = performance.now(), dt = driftAt ? Math.min(2, (now - driftAt) / 1000) * this.speed() : 0;
    driftAt = now;
    const d = (drift[this.time()] ??= sky.decks.map(() => 0));
    const ts = now / 1000;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.globalAlpha = 1; g.filter = 'none'; g.imageSmoothingQuality = 'high';
    if (base) g.drawImage(base, 0, 0, W, H); else g.clearRect(0, 0, W, H);
    if (sky.stars) {
      // STARS, drawn UNDER the clouds (Robb: realism): the whole sky has them
      // now that it is clear, a passing cloud hides the ones behind it, and
      // they come back out as it moves on. More of the faint ones than the
      // bright; thinned out toward the moon (its glow drowns them) and toward
      // the horizon (haze); each twinkles on its own slow rhythm.
      const [mx, my] = sky.moon ?? [-999, -999];
      for (let n = 0; n < sky.stars; n++) {
        const r = (j: number) => rnd(n, 900 + j);
        const x = r(0) * W, y = Math.pow(r(1), 1.25) * 176;
        const near = Math.hypot(x - mx, y - my);
        if (near < 60 + r(2) * 150 || r(3) < (y - 120) / 90) continue;
        const mag = Math.pow(r(4), 2.6);                          // few bright, many faint
        const tw = 0.78 + 0.22 * Math.sin(ts * (0.5 + r(5) * 1.4) + r(6) * 6.283);
        g.globalAlpha = Math.min(1, (0.28 + 0.72 * mag) * tw);
        g.fillStyle = r(7) < 0.2 ? '#ffe9cf' : r(7) < 0.5 ? '#cfe0ff' : '#f2f6ff';
        const rad = 0.42 + 0.75 * mag;
        g.beginPath(); g.arc(x, y, rad, 0, 6.283); g.fill();
      }
      g.globalAlpha = 1;
    }
    g.filter = `blur(${(sky.soft * k).toFixed(2)}px)`;
    // far decks first, so the nearer clouds pass in front of them
    const paint = (g: CanvasRenderingContext2D, sprites: HTMLImageElement[], move: boolean) => sky.decks.map((deck, i) => ({ deck, i })).sort((a, b) => a.deck.speed - b.deck.speed).forEach(({ deck, i }) => {
      if (move) d[i] += dt * deck.speed;
      const span = 420;                                           // widest a cloud can be drawn
      for (let n = Math.floor((d[i] - W - span) / deck.gap); n <= Math.floor((d[i] + span) / deck.gap); n++) {
        const r = (j: number) => rnd(n, deck.seed + j);
        if (r(7) < 0.18) continue;                                // now and then no cloud at all: a longer clear stretch
        const id = Math.floor(r(1) * SPRITES.length), sc = deck.scale[0] + r(2) * (deck.scale[1] - deck.scale[0]);
        // Clouds CHANGE as they go (Robb): each one slowly turns into another
        // shape and back (a cross-fade between two real clouds, on its own
        // period of 1-3 minutes), swells and flattens a little, and thins
        // and thickens. All of it slow and smooth: seen at a glance nothing
        // moves but the drift; look back a minute later and the formation
        // is not the one that came in.
        const ph = r(9) * 6.283, per = 45 + r(10) * 60, w2 = 6.283 / per;
        // (held near one shape or the other most of the time: half-way between two shapes a cloud is a double image, a smear)
        const m0 = 0.5 - 0.5 * Math.cos(ts * w2 + ph), m1 = m0 * m0 * (3 - 2 * m0), mix = m1 * m1 * (3 - 2 * m1);
        const id2 = (id + 1 + Math.floor(r(11) * (SPRITES.length - 1))) % SPRITES.length;
        const sw = SPRITES[id][0] * sc * sky.stretch * (0.9 + r(5) * 0.3) * (1 + 0.13 * Math.sin(ts * w2 / 1.3 + ph * 2));
        const sh = SPRITES[id][1] * sc * (0.85 + r(6) * 0.3) * (1 + 0.16 * Math.sin(ts * w2 / 0.9 + ph * 3));
        const x = d[i] - (n * deck.gap + r(0) * deck.gap * 0.7) - sw / 2, y = deck.y[0] + r(3) * (deck.y[1] - deck.y[0]) + 3 * Math.sin(ts * w2 / 1.7 + ph);
        if (x > W + 10 || x + sw < -10) continue;
        const a = (deck.alpha[0] + r(4) * (deck.alpha[1] - deck.alpha[0])) * (0.84 + 0.16 * (0.5 + 0.5 * Math.sin(ts * w2 / 2.3 + ph * 5)));   // (gently: thinned further, the signed-off morning clouds went faint)
        const put = (k2: number, al: number, flip: boolean) => {
          if (al < 0.02) return;
          // the second shape keeps its own proportions, on the same centre
          const h2 = k2 === id ? sh : sw * SPRITES[k2][1] / SPRITES[k2][0] * (sh / (SPRITES[id][1] * sc)), y2 = y + (sh - h2) / 2;
          g.globalAlpha = Math.min(1, al);
          if (flip) { g.save(); g.translate(x + sw, y2); g.scale(-1, 1); g.drawImage(sprites[k2], 0, 0, sw, h2); g.restore(); }
          else g.drawImage(sprites[k2], x, y2, sw, h2);
        };
        put(id, a * (1 - mix * (sky.stars ? 0.35 : 0.7)), r(8) < 0.5);
        put(id2, a * mix, r(12) < 0.5);
      }
    });
    paint(g, this.sprites, true);
    if (sky.moon && this.lit.length) {
      // the moonlit copies, kept only round the moon (a soft radial window)
      const off = (this.off ??= document.createElement('canvas'));
      if (off.width !== w || off.height !== h) { off.width = w; off.height = h; }
      const o = off.getContext('2d')!;
      o.setTransform(k, 0, 0, k, 0, 0); o.globalCompositeOperation = 'source-over'; o.globalAlpha = 1; o.clearRect(0, 0, W, H);
      o.filter = `blur(${(sky.soft * k).toFixed(2)}px)`;
      paint(o, this.lit, false);
      o.filter = 'none'; o.globalAlpha = 1; o.globalCompositeOperation = 'destination-in';
      const [mx, my, mr] = sky.moon, gr = o.createRadialGradient(mx, my, 0, mx, my, mr);
      gr.addColorStop(0, 'rgba(0,0,0,0.95)'); gr.addColorStop(0.3, 'rgba(0,0,0,0.7)'); gr.addColorStop(0.65, 'rgba(0,0,0,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      o.fillStyle = gr; o.fillRect(0, 0, W, H);
      g.filter = 'none'; g.globalAlpha = 1; g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(off, 0, 0);
    }
  }

  private start(): void {
    if (this.raf || !this.ready() || document.hidden) return;
    let last = 0;
    const tick = (now: number) => { if (now - last > 66) { last = now; this.draw(); } this.raf = requestAnimationFrame(tick); };
    this.raf = requestAnimationFrame(tick);
  }
  private stop(): void { cancelAnimationFrame(this.raf); this.raf = 0; }
}
/** Dev only: `?clouds=<px>` starts every deck that far along. */
export function devDrift(time: string, px: number): void { const s = SKIES[time]; if (s) drift[time] = s.decks.map(k => px * k.speed); }
