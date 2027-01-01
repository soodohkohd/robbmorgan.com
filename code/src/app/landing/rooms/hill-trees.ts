import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, viewChild } from '@angular/core';
import { onTick, steady } from '../scene-clock';
import { blow } from './plants';
import { sizeOf } from '../view-size';

/* THE PALM AND THE BIG EUCALYPTUS outside the music room's window (Robb: "shouldn't the palm (left) and the tree (right) have
 * movement? normal and wind/storm?"). The room's picture has the hillside without them; they are drawn here, their own pixels of the
 * hour (artifacts/apartment/hill_trees.py), over the hills and the live clouds.
 *
 * They stand some hundred yards off: slow, small, never quick. The trunk bows from its foot and carries the crown. The palm's
 * fronds turn about the crown's middle, each on its own spring, blown over to the lee; the big tree's boughs, nine clumps of leaves,
 * each swing on their own. The wind is the balcony's (`blow`): the same gusts, from the left. Every point of the screen looks up ONE
 * point of the picture, from a field without a jump in it: no doubled leaves, no gap between two parts. */
/** Their places in the room picture's px (1536 x 1024), x y w h: the script has the same. The sheet holds one under the other, x 2. */
const PALM = [488, 200, 88, 172] as const, TREE = [898, 226, 152, 148] as const;
const AREA = [PALM[0], PALM[1], TREE[0] + TREE[2] - PALM[0], 176] as const, SHEET = [304, 640] as const;
/** The foot of each trunk, how tall; the palm's crown. */
const FOOT = [[528.4, 366, 132], [972, 362, 116]] as const, HUB = [529.5, 234] as const, FRONDS = 10;
const CLUMPS: readonly (readonly [number, number])[] = [[928, 270], [946, 254], [968, 248], [992, 252], [1012, 268], [1021, 290], [990, 284], [958, 284], [934, 296]];

const VERT = `attribute vec2 p; uniform vec4 area, box; varying vec2 at;
void main() { at = box.xy + p * box.zw; vec2 c = (at - area.xy) / area.zw; gl_Position = vec4(c.x * 2.0 - 1.0, 1.0 - c.y * 2.0, 0.0, 1.0); }`;
const FRAG = `precision highp float; varying vec2 at; uniform sampler2D a, b; uniform float fade, bow, palm; uniform vec3 foot; uniform vec2 hub, sheet; uniform vec4 box; uniform float off;
uniform float turn[${FRONDS}]; uniform vec4 clump[${CLUMPS.length}];
void main() {
  vec2 q = at; float u = clamp((foot.y - q.y) / foot.z, 0.0, 1.3); q.x -= bow * foot.z * pow(u, 1.8);
  if (palm > 0.5) {
    vec2 d = q - hub; float r = length(d), w = smoothstep(2.0, 9.0, r) * (1.0 - smoothstep(29.0, 34.0, r));
    float f = fract(atan(d.x, -d.y) / 6.2831853) * ${FRONDS}.0, k = 0.0;
    for (int i = 0; i < ${FRONDS}; i++) { float e = abs(f - float(i)); e = min(e, ${FRONDS}.0 - e); k += turn[i] * (e < 1.0 ? 0.5 + 0.5 * cos(3.14159265 * e) : 0.0); }
    k *= w; float c = cos(-k), s = sin(-k); q = hub + vec2(d.x * c - d.y * s, d.x * s + d.y * c);
  } else {
    vec2 m = vec2(0.0); float n = 0.02;
    for (int i = 0; i < ${CLUMPS.length}; i++) { vec2 d = q - clump[i].xy; float w = exp(-dot(d, d) / 300.0); m += clump[i].zw * w; n += w; }
    q -= m / n * smoothstep(0.26, 0.62, u);
  }
  vec2 v = (q - box.xy) / box.zw; if (v.x < 0.0 || v.y < 0.0 || v.x > 1.0 || v.y > 1.0) { gl_FragColor = vec4(0.0); return; }
  vec2 uv = vec2(v.x * box.z * 2.0, off + v.y * box.w * 2.0) / sheet; gl_FragColor = mix(texture2D(a, uv), texture2D(b, uv), fade);
}`;

interface Spring { a: number; v: number }
const spring = (): Spring => ({ a: 0, v: 0 });
/** Pulled toward `to`, `hz` swings a second, `damp` 1 = no swinging back. */
function pull(s: Spring, to: number, hz: number, damp: number, dt: number): void { const w = 2 * Math.PI * hz; s.v += (w * w * (to - s.a) - 2 * damp * w * s.v) * dt; s.a += s.v * dt; }

@Component({
  selector: 'app-hill-trees',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `<canvas #c></canvas>`,
  styles: `
    :host { position: absolute; inset: 0; }
    canvas { position: absolute; left: ${AREA[0] / 15.36}%; top: ${AREA[1] / 10.24}%; width: ${AREA[2] / 15.36}%; height: ${AREA[3] / 10.24}%; }
  `,
})
export class HillTrees {
  readonly time = input.required<string>();
  readonly windy = input(false);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('c');
  private gl: WebGLRenderingContext | null = null;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private was?: WebGLTexture;
  private is?: WebGLTexture;
  private shown = '';
  private want = 0;
  private fade = 1;
  private wind = 0;
  private t = 40;
  private readonly bow = [spring(), spring()];
  private readonly fronds = Array.from({ length: FRONDS }, (_, i) => ({ s: spring(), seed: (i * 0.618 + 0.13) % 1 }));
  private readonly boughs = CLUMPS.map((c, i) => ({ x: spring(), y: spring(), at: c, seed: (i * 0.618 + 0.37) % 1 }));

  constructor() {
    const gone = inject(DestroyRef);
    afterNextRender(() => {
      this.wind = this.windy() ? 1 : 0;
      this.setup();
      for (let i = 0; i < 480; i++) this.step(1 / 60);         // (already moving when one looks)
      void this.show(this.time());
      if (!this.gl || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      let last = 0;
      gone.onDestroy(onTick(now => {
        const sec = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
        for (let left = sec; left > 0; left -= 1 / 60) this.step(Math.min(left, 1 / 60));
        this.fade = Math.min(1, this.fade + sec / 0.7); this.draw();
      }, steady(60)));
    });
    effect(() => { const t = this.time(); if (this.want) void this.show(t); });
    gone.onDestroy(() => { this.gl?.getExtension('WEBGL_lose_context')?.loseContext(); this.gl = null; });
  }

  private setup(): void {
    const gl = this.canvas().nativeElement.getContext('webgl', { premultipliedAlpha: true, antialias: false }); if (!gl) return;
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(s)); return s; };
    const prog = gl.createProgram()!; gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['area', 'box', 'a', 'b', 'fade', 'bow', 'palm', 'foot', 'hub', 'sheet', 'off', 'turn', 'clump']) this.u[n] = gl.getUniformLocation(prog, n);
    gl.uniform4fv(this.u['area'], [...AREA]); gl.uniform2fv(this.u['hub'], [...HUB]); gl.uniform2fv(this.u['sheet'], [...SHEET]); gl.uniform1i(this.u['a'], 0); gl.uniform1i(this.u['b'], 1);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.gl = gl;
  }

  /** The trees in another hour's light, dissolved in over the ones that are up. */
  private async show(time: string): Promise<void> {
    const id = ++this.want; if (time === this.shown) return;
    const im = new Image(); im.src = `/rooms/hill-trees-${time}.webp`;
    try { await im.decode(); } catch { return; }
    if (id !== this.want) return;
    const gl = this.gl, first = !this.shown; this.shown = time;
    if (!gl) {                                                  // (no WebGL: they stand still)
      const c = this.canvas().nativeElement, g = c.getContext('2d'); if (!g) return; c.width = AREA[2] * 2; c.height = AREA[3] * 2;
      for (const [b, y] of [[PALM, 0], [TREE, PALM[3] * 2]] as const) g.drawImage(im, 0, y, b[2] * 2, b[3] * 2, (b[0] - AREA[0]) * 2, (b[1] - AREA[1]) * 2, b[2] * 2, b[3] * 2);
      return;
    }
    const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    if (this.was && this.was !== this.is) gl.deleteTexture(this.was);
    this.was = this.is ?? t; this.is = t; this.fade = first ? 1 : 0; this.draw();
  }

  private step(dt: number): void {
    this.t += dt * (1 + 0.25 * this.wind); this.wind += ((this.windy() ? 1 : 0) - this.wind) * (1 - Math.exp(-dt / 2.2));
    const t = this.t, v = this.wind, s = Math.sin, felt = (x: number, k = t) => { const f = blow(x, k, v); return f / (1 + 0.55 * f); };      // (a gale does not bend a tree twice as far as a wind)
    // the trunks: a slow bow to the right, and slowly back past upright
    pull(this.bow[0], 0.034 * felt(528) + 0.0035 * s(t * 0.9), 0.34, 0.24, dt);
    pull(this.bow[1], 0.021 * felt(972) + 0.0022 * s(t * 0.7 + 1), 0.27, 0.28, dt);
    this.fronds.forEach(({ s: q, seed }, i) => {
      // (frond i points i tenths round from straight up. The lowest carry the skirt round the trunk: they hang still)
      const a = i / FRONDS * 2 * Math.PI, hang = Math.pow(Math.max(0, -Math.cos(a)), 3), f = felt(528, t + seed * 0.7);
      const own = s(t * (1.1 + 0.9 * seed) + seed * 40) * 0.7 + s(t * (2.1 + 1.3 * seed) + seed * 23) * 0.3;
      pull(q, (1 - 0.9 * hang) * (0.36 * f * (0.45 + 0.55 * Math.cos(a)) * v + own * (0.075 + 0.17 * f * v)), 0.8 + 0.5 * seed, 0.3, dt);
    });
    for (const b of this.boughs) {
      const f = felt(b.at[0], t + b.seed * 0.8), k = b.seed, own = s(t * (0.8 + 0.7 * k) + k * 50) * 0.7 + s(t * (1.7 + 0.9 * k) + k * 31) * 0.3, up = s(t * (0.9 + 0.8 * k) + k * 77);
      pull(b.x, 2.1 * f + own * (0.75 + 1.25 * f * v), 0.42 + 0.3 * k, 0.26, dt);
      pull(b.y, up * (0.45 + 0.85 * f * v) + 0.5 * f * v, 0.5 + 0.3 * k, 0.3, dt);
    }
  }

  private draw(): void {
    const gl = this.gl, c = this.canvas().nativeElement; if (!gl || !this.is) return;
    const k = Math.min(devicePixelRatio || 1, 2), w = Math.round(sizeOf(c).w * k), h = Math.round(sizeOf(c).h * k); if (!w) return;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.was!); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.is);
    gl.uniform1f(this.u['fade'], this.fade * this.fade * (3 - 2 * this.fade));
    gl.uniform1fv(this.u['turn'], this.fronds.map(f => f.s.a)); gl.uniform4fv(this.u['clump'], this.boughs.flatMap(b => [b.at[0], b.at[1], b.x.a, b.y.a]));
    [PALM, TREE].forEach((b, i) => {
      gl.uniform4fv(this.u['box'], [...b]); gl.uniform3fv(this.u['foot'], [...FOOT[i]]); gl.uniform1f(this.u['bow'], this.bow[i].a); gl.uniform1f(this.u['palm'], i ? 0 : 1); gl.uniform1f(this.u['off'], i ? PALM[3] * 2 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });
  }
}
