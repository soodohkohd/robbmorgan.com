import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { layerReady, mountLayer, onSceneMix, sceneDissolving, sceneShare, unmountLayer } from '../scene-fade';
import { easeStep, onTick } from '../scene-clock';

/** Frames in each surf loop, and how long a frame lasts (the night sea is slower): as artifacts/make-beach-wave.py bakes them. */
const N = 144, FRAME_MS: Record<string, number> = { night: 110 }, DEFAULT_MS = 85;
const url = (time: string) => `https://robbmorganmedia.blob.core.windows.net/media/beach-wave-${time}.webp`;

/* eslint-disable @typescript-eslint/no-explicit-any */
/** True where the browser can decode an animated image frame by frame (WebCodecs ImageDecoder). */
export const WAVE_CANVAS = typeof (globalThis as any).ImageDecoder !== 'undefined';

/** Where the surf is in its loop (in frames, fractional). Module scope: it outlives the desk, and a change of time of day. */
let pos = 0;

interface Reel { time: string; dec: any; frame: any; idx: number; busy: boolean; }

/** Does this browser's decoder keep the picture's transparency? Safari 27's does not: every see-through pixel came back
 *  solid black, a black box round the surf (Robb, Dec 30 2026). (More than half of every frame is see-through, and which
 *  half changes from frame to frame, so it cannot be cut out again with a mask.) Asked once; if not, the landing falls
 *  back to the plain CSS image, which Safari shows correctly. */
let alphaOk: Promise<boolean> | undefined;
const keepsAlpha = (dec: any): Promise<boolean> => (alphaOk ??= (async () => {
  const { image } = await dec.decode({ frameIndex: 0 });
  const c = document.createElement('canvas'); c.width = 326; c.height = 204;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(image, 0, 0, 326, 204); image.close?.();
  const px = g.getImageData(0, 0, 326, 204).data;
  for (let i = 3; i < px.length; i += 4) if (px[i] === 0) return true;
  return false;
})());

/** The surf loops, fetched and opened once each. Module scope, so the landing can have a time's loop IN HAND before it
 *  starts a change of scene (`prepareSurf`): the loop is ~1 MB from blob storage, and when it arrived after the scene
 *  had changed, the old time's surf stood on the new bay as a dark or pale block, then faded out and popped back
 *  (Robb's video, Dec 22 2026). */
const REELS = new Map<string, Promise<Reel | null>>();
function reelFor(time: string): Promise<Reel | null> {
  let p = REELS.get(time);
  if (!p) {
    p = (async () => {
      const res = await fetch(url(time), { mode: 'cors' });
      if (!res.ok) throw new Error('surf ' + res.status);
      const dec = new (globalThis as any).ImageDecoder({ data: await res.arrayBuffer(), type: 'image/webp', preferAnimation: true });
      await dec.tracks.ready;
      if (!(await keepsAlpha(dec))) return null;
      return { time, dec, frame: null, idx: -1, busy: false } as Reel;
    })().catch(() => null);
    REELS.set(time, p);
  }
  return p;
}
/** Resolves when `time`'s surf loop is in hand (at once where the surf is a plain CSS image). */
export function prepareSurf(time: string): Promise<void> {
  return WAVE_CANVAS ? reelFor(time).then(() => undefined) : Promise.resolve();
}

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
  /** The time of day that is coming next (Landing names it before it changes the scene): got ready out of sight. */
  readonly next = input('');
  /** How rough the sea is, 0..1 (storm 1, wind 0.55): the white water is made heavier and a little wider. */
  readonly rough = input(0);
  readonly failed = output<void>();
  readonly waiting = signal(false);
  private readonly cv = viewChild.required<ElementRef<HTMLCanvasElement>>('cv');
  private readonly fx = viewChild.required<ElementRef<HTMLCanvasElement>>('fx');
  private cur: Reel | null = null;
  private old: Reel | null = null;
  private fadeAt = 0;
  private halt?: () => void;
  private last = 0;
  private want = '';
  private dead = false;
  private prefetched = false;
  private roughNow = 0;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (!WAVE_CANVAS || matchMedia('(prefers-reduced-motion: reduce)').matches) { if (!WAVE_CANVAS) this.failed.emit(); return; }
      mountLayer('surf');
      // (during a change of scene the surf is redrawn on the dissolve's own clock, so its mix is this frame's)
      destroyRef.onDestroy(onSceneMix(() => { if (this.old) this.step(performance.now()); }));
      this.go(this.time());
      this.halt = onTick(now => this.step(now), { next: now => this.nextStep(now), early: 0 });
    });
    effect(() => { const t = this.time(); if (this.halt) this.go(t); });
    effect(() => { const t = this.next(); if (t && this.halt) this.prepare(t); });
    destroyRef.onDestroy(() => {
      this.dead = true; this.halt?.(); unmountLayer('surf');
      // (the loops stay open, at module scope, for the next visit to the desk; only the frames in hand are let go)
      this.cur?.frame?.close?.(); this.old?.frame?.close?.();
      if (this.cur) { this.cur.frame = null; this.cur.idx = -1; } if (this.old) { this.old.frame = null; this.old.idx = -1; }
    });
  }

  private held: Reel | null = null;
  /** The time of day that is COMING: its loop is opened and brought to the current frame out of sight, and Landing is
   *  told (scene-fade.ts). */
  private prepare(time: string): void {
    if (this.cur?.time === time) { layerReady('surf', time); return; }
    void reelFor(time).then(async r => {
      if (this.dead) return;
      if (r && r !== this.cur) { await this.decode(r, Math.floor(pos) % N); if (r.frame) this.held = r; }
      layerReady('surf', time);
    });
  }

  /** Switch to `time`: its loop is fetched if need be, brought to the current frame, then cross-faded in. */
  private go(time: string): void {
    this.want = time;
    // (got ready beforehand: the swap happens NOW, in the same frame as the scene image's)
    const h = this.held;
    if (h && h.time === time && h.frame && h !== this.cur) {
      this.held = null;
      this.old?.frame?.close?.(); if (this.old) { this.old.frame = null; this.old.idx = -1; }
      this.old = this.waiting() ? null : this.cur; this.cur = h; this.fadeAt = this.old ? performance.now() : 0;
      this.waiting.set(false);
      return;
    }
    let here = false;
    // (not in hand within 1.5 s: the old loop fades away. The landing has the loop fetched BEFORE it changes the scene,
    //  so this is for a failed fetch only; at 60 ms one slow frame was enough to send the surf off and pop it back.)
    if (this.cur && this.cur.time !== time) setTimeout(() => { if (!here && this.want === time) this.waiting.set(true); }, 1500);
    void reelFor(time).then(async r => {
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
      if (!this.prefetched) { this.prefetched = true; setTimeout(() => { if (!this.dead) for (const t of ['morning', 'afternoon', 'evening', 'night']) void reelFor(t); }, 4000); }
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

  /** When there is something new to draw: the loop's next picture is due. While the picture is being changed, the sea is
   *  building or settling, or the frame wanted is not decoded yet, sooner. */
  private nextStep(now: number): number {
    const cur = this.cur;
    if (!cur) return now + 60;
    if (this.old) return now;
    if (!cur.frame || Math.abs(this.rough() - this.roughNow) > 0.01) return now + 27;
    const ms = FRAME_MS[cur.time] ?? DEFAULT_MS, at = pos + (now - this.last) / ms;
    return now + (Math.floor(at) + 1 - at) * ms;
  }

  private step(now: number): void {
    const cur = this.cur;
    if (!cur) { this.last = now; return; }
    // (a long gap, a hidden tab: the surf picks up where it was, it does not leap ahead)
    const dt = this.last ? Math.min(250, now - this.last) : 0; this.last = now;
    pos = (pos + dt / (FRAME_MS[cur.time] ?? DEFAULT_MS)) % N;
    const idx = Math.floor(pos);
    // (its picture is drawn as soon as it is decoded, not at the next step, which may be a whole picture later)
    if (cur.idx !== idx) void this.decode(cur, idx).then(() => { if (!this.dead && cur === this.cur && !this.old) this.paint(false, 1, false); });
    // (the dissolve follows the SCENE's, read off the two scene images each frame: how much of the view is the new
    //  time's picture is how much of the surf is the new time's surf. On a clock of its own, started when its frame
    //  was decoded, the surf ran behind the scene: the old surf stood on the new bay as a dark or pale block. Robb.)
    const share = this.old ? sceneShare(cur.time) : 1;
    // (the swap comes a moment BEFORE the dissolve is started: until it is, the old loop is all that shows)
    const early = !!this.old && !sceneDissolving() && now - this.fadeAt < 250;
    const fading = !!this.old && (early || share < 0.995) && now - this.fadeAt < 3000;
    if (this.old && fading) void this.decode(this.old, idx);
    if (this.old && !fading) { this.old.frame?.close?.(); this.old.frame = null; this.old.idx = -1; this.old = null; }
    this.roughNow += (this.rough() - this.roughNow) * easeStep(0.03, dt / 1000);
    this.paint(early, share, fading);
  }

  private paint(early: boolean, share: number, fading: boolean): void {
    const cur = this.cur, g = this.cv().nativeElement.getContext('2d');
    if (!cur) return;
    if (!g || !cur.frame) return;
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, 326, 204);
    if (this.old?.frame && fading) {
      // a true dissolve, alpha included (the palms along the shore are cut out of every frame)
      const p = early ? 0 : share;
      g.globalAlpha = 1 - p; g.drawImage(this.old.frame, 0, 0, 326, 204);
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = p; g.drawImage(cur.frame, 0, 0, 326, 204);
    } else g.drawImage(cur.frame, 0, 0, 326, 204);
    // ROUGH SEA (Robb, Dec 21: bigger white edges in a storm and in wind, on this shore too). The loops are baked, so
    // the foam cannot be re-made; it is thickened instead: the frame's brightest parts (the foam) are added back on
    // top, a little spread out, so the white line is heavier and wider. Eased in and out with the weather.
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
