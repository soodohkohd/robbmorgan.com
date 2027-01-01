import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, viewChild } from '@angular/core';
import { onTick, steady } from '../scene-clock';
import { PLANTS } from './plants.data';
import { sizeOf } from '../view-size';

/* The two potted plants out on the balcony (Robb: wind and storm must move them, other days a little).
 *
 * A leaf does not change shape in the wind: it SWINGS, on its stalk, and springs back. So every leaf is a piece of its own
 * (artifacts/apartment/make-plants.py), rigid, hinged where it joins the wood, on a spring: heavy ones slow, small ones quick.
 * The stem bows from the soil up and carries the hinges. One gust passes from left to right, so the leaves on that side go
 * first. A leaf also turns a little about its own midrib, narrowing and catching the light: that is its flutter.
 * REJECTED: overlapping copies sliding apart (every leaf twice, "terrible"), and waves through the picture ("liquid plants"). */
const W = 1536, H = 1024;
/** The canvas in the picture's px. */
const AREA = [196, 470, 500, 290] as const;
/** The first plant stands behind the window's outer post (x 397-438): nothing of it beyond. */
const POST = 415;
const STRIPS = 14;

interface Leaf { s: readonly number[]; a: number; v: number; w: number; tw: number; tv: number; seed: number; soft: number; }
interface Plant { foot: readonly [number, number]; tall: number; stem: readonly number[]; leaves: Leaf[]; bow: number; bv: number; soft: number; }

const VERT = `attribute vec2 p; attribute vec3 q; uniform vec4 area; uniform vec2 size; varying vec3 uv;
void main() { vec2 c = (p - area.xy) / area.zw; uv = vec3(q.xy / size, q.z); gl_Position = vec4(c.x * 2.0 - 1.0, 1.0 - c.y * 2.0, 0.0, 1.0); }`;
const FRAG = `precision mediump float; varying vec3 uv; uniform sampler2D a, b; uniform float fade;
void main() { vec4 c = mix(texture2D(a, uv.xy), texture2D(b, uv.xy), fade); gl_FragColor = vec4(min(c.rgb * uv.z, c.a), c.a); }`;

/** The wind on the balcony at x, t: always from the left, never steady; a gust reaches what stands on the left first.
 *  `v`: 0 an ordinary day .. 1 wind or storm. (Also the garlands' on the roof.) */
export function blow(x: number, t: number, v: number): number {
  const u = t - x / 260, s = Math.sin;
  const gust = Math.max(0, 0.4 + 0.34 * s(u * 0.47) + 0.26 * s(u * 0.83 + 1.7) + 0.2 * s(u * 1.51 + 0.6) + 0.12 * s(u * 2.9 + 2.2));
  const air = 0.09 + 0.07 * s(u * 0.61 + 0.4) + 0.05 * s(u * 1.27 + 2);
  return air * (1 - v) + (0.4 + 1.6 * gust) * v;
}

@Component({
  selector: 'app-plants',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `<canvas #c></canvas>`,
  styles: `
    /* (the picture's own box, as .doors, without the window's outer post) */
    :host { position: absolute; left: -0.15%; top: -9.122%; width: 100.3%; height: 118.245%; pointer-events: none; clip-path: polygon(0 0, 25.85% 0, 25.85% 100%, 28.5% 100%, 28.5% 0, 100% 0, 100% 100%, 0 100%); transition: filter 1.2s ease; }
    canvas { position: absolute; left: ${AREA[0] / W * 100}%; top: ${AREA[1] / H * 100}%; width: ${AREA[2] / W * 100}%; height: ${AREA[3] / H * 100}%; }
  `,
})
export class Plants {
  readonly time = input.required<string>();
  readonly windy = input(false);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('c');
  private gl: WebGLRenderingContext | null = null;
  private u: Record<string, WebGLUniformLocation | null> = {};
  /** Per plant: the picture on show, the one coming in over it, and its size. */
  private tex: { was: WebGLTexture; is: WebGLTexture; size: [number, number] }[] = [];
  private shown = '';
  private fade = 1;
  private want = 0;
  private wind = 0;
  private t = 40;
  private last = 0;
  private readonly plants: Plant[] = PLANTS.map((p, i) => ({
    foot: p.foot, tall: p.tall, stem: p.sprites[0], bow: 0, bv: 0, soft: i ? 1.25 : 0.7,
    leaves: p.sprites.slice(1).map((s, j) => {
      const seed = Math.abs(Math.sin((j + 1) * 78.233 + i * 12.9) * 43758.5453) % 1;
      // (a leaf's own beat: the longer the slower. ~0.8 a second for the big ones, ~2 for the small)
      return { s, a: 0, v: 0, tw: 0, tv: 0, seed, w: 2 * Math.PI * Math.min(2.3, 5.4 / Math.sqrt(s[10] + 4)) * (0.88 + 0.24 * seed), soft: (i ? 1 : 0.62) * (0.8 + 0.4 * seed) };
    }),
  }));

  constructor() {
    const gone = inject(DestroyRef);
    afterNextRender(() => {
      if (!this.setup()) return;
      this.wind = this.windy() ? 1 : 0;
      for (let i = 0; i < 240; i++) this.step(1 / 60);         // (already moving when one looks)
      void this.show(this.time());
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      gone.onDestroy(onTick(now => this.frame(now), steady(60)));
    });
    effect(() => { const time = this.time(); if (this.gl) void this.show(time); });
    gone.onDestroy(() => { this.gl?.getExtension('WEBGL_lose_context')?.loseContext(); this.gl = null; });
  }

  private setup(): boolean {
    const c = this.canvas().nativeElement, opt = { premultipliedAlpha: true, antialias: true };
    const gl = (c.getContext('webgl2', opt) ?? c.getContext('webgl', opt)) as WebGLRenderingContext | null;
    if (!gl) return false;
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    const p = gl.getAttribLocation(prog, 'p'), q = gl.getAttribLocation(prog, 'q');
    gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(q); gl.vertexAttribPointer(q, 3, gl.FLOAT, false, 20, 8);
    for (const n of ['area', 'size', 'fade', 'a', 'b']) this.u[n] = gl.getUniformLocation(prog, n);
    gl.uniform4fv(this.u['area'], [...AREA]); gl.uniform1i(this.u['a'], 0); gl.uniform1i(this.u['b'], 1);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const blank = () => { const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); return t; };
    this.tex = PLANTS.map(() => ({ was: blank(), is: blank(), size: [1, 1] }));
    this.gl = gl;
    return true;
  }

  /** The plants in another hour's light, dissolved in over the ones that are up. */
  private async show(time: string): Promise<void> {
    if (time === this.shown) return;
    const id = ++this.want;
    const pics = await Promise.all(PLANTS.map(async p => { const i = new Image(); i.src = `/rooms/plant-${p.n}-${time}.webp`; await i.decode(); return i; })).catch(() => null);
    const gl = this.gl;
    if (!pics || !gl || id !== this.want) return;
    const first = !this.shown, mips = 'WebGL2RenderingContext' in window && gl instanceof WebGL2RenderingContext; this.shown = time;
    pics.forEach((im, i) => {
      const x = this.tex[i]; [x.was, x.is] = [x.is, x.was]; x.size = [im.naturalWidth, im.naturalHeight];
      gl.bindTexture(gl.TEXTURE_2D, x.is); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (mips) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, 0x813d /* TEXTURE_MAX_LEVEL: the pieces lie 2 px apart */, 1); }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    });
    this.fade = first ? 1 : 0;
    this.draw();
  }

  private step(dt: number): void {
    // (in wind everything comes quicker: the gusts, the eddies that shake the leaves, and the leaves' own springing)
    this.t += dt * (1 + 0.5 * this.wind); const t = this.t, tight = 1 + 0.22 * this.wind;
    this.wind += ((this.windy() ? 1 : 0) - this.wind) * (1 - Math.exp(-dt / 1.6));
    for (const p of this.plants) {
      // the stem: a slow, springy bow
      const f = blow(p.foot[0], t, this.wind), wb = 2 * Math.PI * 0.62 * tight;
      p.bv += (-wb * wb * (p.bow - 0.075 * f * p.soft) - 2 * 0.2 * wb * p.bv) * dt; p.bow += p.bv * dt;
      for (const l of p.leaves) {
        const [hx, hy, , dx, dy] = l.s.slice(8), b = blow(hx + hy * 0.4, t + l.seed * 0.5, this.wind), n = Math.sin(t * (3.1 + 2.7 * l.seed) + l.seed * 40) * Math.sin(t * (1.3 + l.seed) + l.seed * 17);
        // pushed over by the wind (across it most, along it hardly), and shaken by its eddies
        const push = l.soft * b * (-0.13 * dy + 0.035 + 0.11 * n);
        const w = l.w * tight; l.v += (w * w * (push - l.a) - 2 * 0.17 * w * l.v) * dt; l.a += l.v * dt;
        // about its own midrib
        const turn = l.soft * b * (0.35 * n + 0.22 * dx);
        l.tv += (w * w * 1.7 * (turn - l.tw) - 2 * 0.2 * w * 1.3 * l.tv) * dt; l.tw += l.tv * dt;
      }
    }
  }

  private frame(now: number): void {
    const sec = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0; this.last = now;
    for (let left = sec; left > 0; left -= 1 / 90) this.step(Math.min(left, 1 / 90));
    this.fade = Math.min(1, this.fade + sec / 0.7);
    this.draw();
  }

  private draw(): void {
    const gl = this.gl, c = this.canvas().nativeElement;
    if (!gl || !this.shown) return;
    const k = Math.min(devicePixelRatio || 1, 2), w = Math.round(sizeOf(c).w * k), h = Math.round(sizeOf(c).h * k);
    if (!w) return;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    gl.viewport(0, 0, w, h); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST);
    gl.uniform1f(this.u['fade'], this.fade * this.fade * (3 - 2 * this.fade));
    this.plants.forEach((p, i) => {
      const out: number[] = [], [fx, fy] = p.foot;
      // where the bowed stem carries a point, and how far it is turned there
      const up = (y: number) => Math.max(0, (fy - y) / p.tall), shift = (y: number) => p.bow * p.tall * Math.pow(up(y), 1.7), lean = (y: number) => p.bow * 1.7 * Math.pow(up(y), 0.7);
      const quad = (v: number[][], uv: number[][], light: number) => { for (const q of [0, 1, 2, 1, 3, 2]) out.push(v[q][0], v[q][1], uv[q][0], uv[q][1], light); };
      const [ax, ay, aw, ah, sx, sy, sw, sh] = p.stem;
      for (let q = 0; q < STRIPS; q++) {
        const a = q / STRIPS, b = (q + 1) / STRIPS, y0 = sy + sh * a, y1 = sy + sh * b, d0 = shift(y0), d1 = shift(y1);
        quad([[sx + d0, y0], [sx + sw + d0, y0], [sx + d1, y1], [sx + sw + d1, y1]], [[ax, ay + ah * a], [ax + aw, ay + ah * a], [ax, ay + ah * b], [ax + aw, ay + ah * b]], 1);
      }
      for (const l of p.leaves) {
        const [lx, ly, lw, lh, x, y, ww, hh, hx, hy, , dx, dy] = l.s, a = l.a + lean(hy), co = Math.cos(a), si = Math.sin(a), ox = hx + shift(hy), thin = Math.cos(Math.min(1, Math.abs(l.tw))) ;
        const at = (px: number, py: number) => {
          const u = px - hx, v = py - hy, along = u * dx + v * dy, across = (-u * dy + v * dx) * thin, qx = along * dx - across * dy, qy = along * dy + across * dx;
          return [ox + qx * co - qy * si, hy + qx * si + qy * co];
        };
        quad([at(x, y), at(x + ww, y), at(x, y + hh), at(x + ww, y + hh)], [[lx, ly], [lx + lw, ly], [lx, ly + lh], [lx + lw, ly + lh]], 1 + 0.35 * Math.max(-0.4, Math.min(0.4, l.tw)));
      }
      const tx = this.tex[i];
      gl.scissor(0, 0, i ? w : Math.round((POST - AREA[0]) / AREA[2] * w), h);
      gl.uniform2fv(this.u['size'], tx.size);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tx.was); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tx.is);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, out.length / 5);
    });
  }
}
