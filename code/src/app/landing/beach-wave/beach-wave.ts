import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, output, signal, viewChild } from '@angular/core';

/** Frames in each surf loop, and how long a frame lasts (the night sea is slower): as artifacts/make-beach-wave.py bakes them. */
const N = 144, FRAME_MS: Record<string, number> = { night: 110 }, DEFAULT_MS = 85;
/** The scene's own crossfade. */
const FADE_MS = 700;
const url = (time: string) => `https://robbmorganmedia.blob.core.windows.net/media/beach-wave-${time}.webp`;

/* eslint-disable @typescript-eslint/no-explicit-any */
/** True where the browser can decode an animated image frame by frame (WebCodecs ImageDecoder). */
export const WAVE_CANVAS = typeof (globalThis as any).ImageDecoder !== 'undefined';

/** Where the surf is in its loop (in frames, fractional). Module scope: it outlives the desk, and a change of time of day. */
let pos = 0;

interface Reel { time: string; dec: any; frame: any; idx: number; busy: boolean; }

/**
 * The left-side surf, played on ONE clock for every time of day (Robb, Dec 21 2026: switching the time of day must not
 * touch the waves; a wave about to break is still about to break in the new scene).
 *
 * The four surf loops are the same motion baked over each scene (artifacts/make-beach-wave.py), one animated WebP per
 * time. As CSS images each has its own clock and starts again from frame 0 when it is swapped in. Here their frames
 * are decoded by hand (ImageDecoder) and drawn to a canvas at a position kept in `pos`, so a new time of day shows the
 * SAME frame of its own loop, cross-faded in over the scene's 700 ms. The old loop keeps playing until the new one's
 * file has arrived. Needs the blob container to allow cross-origin reads (CORS, set Dec 21 2026). Where the browser has
 * no ImageDecoder, or a file cannot be read, `failed` fires and the landing falls back to the CSS image.
 */
@Component({
  selector: 'app-beach-wave',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #cv width="326" height="204" aria-hidden="true"></canvas><canvas #fx class="fx" width="326" height="204" aria-hidden="true"></canvas>`,
  host: { '[class.wait]': 'waiting()' },
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; transition: opacity 700ms ease; }
    /* the new time's loop has not arrived yet: the old one fades out with the old scene (it must not sit, in the old
       colours, on the new scene), and the surf fades back in, at the right frame, when the file is there */
    :host(.wait) { opacity: 0; }
    canvas { display: block; width: 100%; height: 100%; }
    /* the extra white water of a rough sea, SCREENED over the surf: black adds nothing, whatever its alpha (added on
       the surf canvas itself, the layer's soft edge drew a dark outline round the band) */
    .fx { position: absolute; inset: 0; mix-blend-mode: screen; }
  `,
})
export class BeachWave {
  readonly time = input.required<string>();
  /** How rough the sea is, 0..1 (storm 1, wind 0.55): the white water is made heavier and a little wider. */
  readonly rough = input(0);
  readonly failed = output<void>();
  readonly waiting = signal(false);
  private readonly cv = viewChild.required<ElementRef<HTMLCanvasElement>>('cv');
  private readonly fx = viewChild.required<ElementRef<HTMLCanvasElement>>('fx');
  private reels = new Map<string, Promise<Reel | null>>();
  private cur: Reel | null = null;
  private old: Reel | null = null;
  private fadeAt = 0;
  private raf = 0;
  private last = 0;
  private want = '';
  private dead = false;
  private prefetched = false;
  private roughNow = 0;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (!WAVE_CANVAS || matchMedia('(prefers-reduced-motion: reduce)').matches) { if (!WAVE_CANVAS) this.failed.emit(); return; }
      this.go(this.time());
      const tick = (now: number) => { this.step(now); this.raf = requestAnimationFrame(tick); };
      this.raf = requestAnimationFrame(tick);
    });
    effect(() => { const t = this.time(); if (this.raf) this.go(t); });
    destroyRef.onDestroy(() => {
      this.dead = true; cancelAnimationFrame(this.raf);
      this.reels.forEach(p => void p.then(r => { r?.frame?.close?.(); r?.dec?.close?.(); }));
    });
  }

  private reel(time: string): Promise<Reel | null> {
    let p = this.reels.get(time);
    if (!p) {
      p = (async () => {
        const res = await fetch(url(time), { mode: 'cors' });
        if (!res.ok) throw new Error('surf ' + res.status);
        const dec = new (globalThis as any).ImageDecoder({ data: await res.arrayBuffer(), type: 'image/webp', preferAnimation: true });
        await dec.tracks.ready;
        return { time, dec, frame: null, idx: -1, busy: false } as Reel;
      })().catch(() => null);
      this.reels.set(time, p);
    }
    return p;
  }

  /** Switch to `time`: its loop is fetched if need be, brought to the current frame, then cross-faded in. */
  private go(time: string): void {
    this.want = time;
    let here = false;
    // (not in hand within 60 ms: the old loop fades away with the old scene)
    if (this.cur && this.cur.time !== time) setTimeout(() => { if (!here && this.want === time) this.waiting.set(true); }, 60);
    void this.reel(time).then(async r => {
      if (this.dead || this.want !== time) return;
      if (!r) { if (!this.cur) this.failed.emit(); return; }
      if (r === this.cur) return;
      await this.decode(r, Math.floor(pos) % N);
      if (this.dead || this.want !== time || !r.frame) return;
      this.old?.frame?.close?.(); if (this.old) { this.old.frame = null; this.old.idx = -1; }
      here = true;
      const wasWaiting = this.waiting();
      this.old = wasWaiting ? null : this.cur; this.cur = r; this.fadeAt = this.old ? performance.now() : 0;
      this.waiting.set(false);
      // (the other times' loops are fetched in the background once the first is playing, ~5 MB in all, so a later
      //  switch has its loop in hand and the surf never has to wait)
      if (!this.prefetched) { this.prefetched = true; setTimeout(() => { if (!this.dead) for (const t of ['morning', 'afternoon', 'evening', 'night']) void this.reel(t); }, 4000); }
    });
  }

  private async decode(r: Reel, idx: number): Promise<void> {
    if (r.busy || r.idx === idx) return;
    r.busy = true;
    try {
      const out = await r.dec.decode({ frameIndex: idx });
      r.frame?.close?.(); r.frame = out.image; r.idx = idx;
    } catch { /* keep the frame it has */ } finally { r.busy = false; }
  }

  private step(now: number): void {
    const cur = this.cur;
    if (!cur) { this.last = now; return; }
    // (a long gap, a hidden tab: the surf picks up where it was, it does not leap ahead)
    const dt = this.last ? Math.min(250, now - this.last) : 0; this.last = now;
    pos = (pos + dt / (FRAME_MS[cur.time] ?? DEFAULT_MS)) % N;
    const idx = Math.floor(pos);
    void this.decode(cur, idx);
    const fading = !!this.old && now - this.fadeAt < FADE_MS;
    if (this.old && fading) void this.decode(this.old, idx);
    if (this.old && !fading) { this.old.frame?.close?.(); this.old.frame = null; this.old.idx = -1; this.old = null; }
    const g = this.cv().nativeElement.getContext('2d');
    if (!g || !cur.frame) return;
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, 326, 204);
    if (this.old?.frame && fading) {
      // a true dissolve, alpha included (the palms along the shore are cut out of every frame)
      const u = (now - this.fadeAt) / FADE_MS, p = u * u * (3 - 2 * u);
      g.globalAlpha = 1 - p; g.drawImage(this.old.frame, 0, 0, 326, 204);
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = p; g.drawImage(cur.frame, 0, 0, 326, 204);
    } else g.drawImage(cur.frame, 0, 0, 326, 204);
    // ROUGH SEA (Robb, Dec 21: bigger white edges in a storm and in wind, on this shore too). The loops are baked, so
    // the foam cannot be re-made; it is thickened instead: the frame's brightest parts (the foam) are added back on
    // top, a little spread out, so the white line is heavier and wider. Eased in and out with the weather.
    this.roughNow += (this.rough() - this.roughNow) * 0.03;
    const fx = this.fx().nativeElement.getContext('2d');
    if (fx) {
      fx.clearRect(0, 0, 326, 204);
      if (this.roughNow > 0.02) {
        // (a hard cut, so ONLY the foam is kept: with a soft one the blue water was lifted too, and the band's own outline showed on the bay)
        fx.globalAlpha = 0.6 * this.roughNow; fx.filter = 'brightness(0.58) contrast(6) blur(1.4px)';
        fx.drawImage(cur.frame, 0, 0, 326, 204);
      }
    }
  }
}
