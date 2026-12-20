import { isDevMode, ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, signal, viewChild } from '@angular/core';

/** The layer's size in scene px (the top of the scene): = W, SKY_H in
 *  artifacts/make-sky-clouds.py. The cloud strip is three scenes long (stored 4096 px wide). */
const W = 1670, H = 200, STRIP = 3 * W;
const CQW = 100 / 1670;
/** How far the clouds have drifted (scene px) and when that was last
 *  advanced. Module scope: the sky keeps its place across page trips, and it
 *  starts with the painted clouds exactly where the picture has them. The
 *  drift is ADDED UP frame by frame, so a change of speed (wind picking up)
 *  never makes the clouds jump. */
let drift = 0, drift2 = 0, driftAt = 0;
/** The high clouds go a little faster than the stated speed, the far ones slower. */
const FAST = 1.3, SLOW = 0.62;
// dev only: ?clouds=<px> starts the sky that far along (to look at any moment of the drift)
if (isDevMode() && typeof location !== 'undefined') { drift = +(new URLSearchParams(location.search).get('clouds') ?? 0) || 0; drift2 = drift * SLOW / FAST; }

/** Times of day whose clouds are PAINTED BY THE SHADER over an empty sky
 *  (Robb, after every photo-derived version showed cuts or repeats: "empty
 *  sky; sparse, soft clouds moving from left to right"): the clouds' lit
 *  and shaded colours and how solid they get. */
const PROC: Record<string, { hi: [number, number, number]; lo: [number, number, number]; strength: number }> = {
  morning: { hi: [253, 250, 244], lo: [226, 232, 240], strength: 0.9 },
};

/** Extra light on clouds beside the setting sun (= GLOW in make-sky-clouds.py). */
const GLOW: Record<string, number> = { evening: 1.6 };

const VERT = `
attribute vec2 p;
varying vec2 uv;
void main() { uv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5); gl_Position = vec4(p, 0.0, 1.0); }`;
/* base(x) + detail(x - drift): the clear sky stays put (its glow toward the
   sun included) and only what the clouds add to it travels. */
const FRAG = `
precision highp float;
uniform sampler2D base, detail, mask;
uniform float shift, shift2, glow, proc, tsec, strength;
uniform vec3 cloudHi, cloudLo;
varying vec2 uv;
float hash(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 q) {
  vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 q) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 5; i++) { s += a * vnoise(q); q = q * 2.03 + vec2(17.1, 9.2); a *= 0.5; }
  return s;
}
// One deck of PAINTED-FROM-NOTHING clouds: soft, wide, flat, and sparse (a
// slow large-scale term opens long clear gaps between small groups). They
// are made here, not cut from the photo, so there is nothing to cut, fill
// or repeat: the sky never shows the same cloud twice. tm lets each cloud
// change shape very slowly as it goes.
float deck(vec2 px, float sh, vec2 scale, float seed, float tm, float lo, float top, float bottom) {
  vec2 q = vec2((px.x - sh) / scale.x, px.y / scale.y) + seed;
  float n = fbm(q + vec2(tm * 0.6, tm));
  float gate = vnoise(vec2((px.x - sh) / (scale.x * 3.6) + seed * 3.1, seed + tm * 0.2));
  n -= (1.0 - gate) * 0.25;
  float env = smoothstep(top - 26.0, top + 8.0, px.y) * (1.0 - smoothstep(bottom - 34.0, bottom, px.y));
  return smoothstep(lo, lo + 0.17, n) * env;
}
void main() {
  if (proc > 0.5) {
    vec2 px = uv * vec2(${W}.0, ${H}.0);
    vec3 sky = texture2D(base, uv).rgb;
    // the nearer, higher deck (larger, faster) and a far, lower one (smaller, slower)
    float a1 = deck(px, shift, vec2(230.0, 84.0), 3.7, tsec * 0.004, 0.47, 14.0, 122.0);
    float a2 = deck(px, shift2, vec2(150.0, 46.0), 41.3, tsec * 0.003, 0.49, 62.0, 150.0);
    // lit from above: where the cloud is thick it is bright; its thin lower edge takes a little of the sky's shade
    vec3 c1 = mix(cloudLo, cloudHi, smoothstep(0.1, 0.8, a1));
    vec3 c2 = mix(cloudLo, cloudHi, smoothstep(0.1, 0.8, a2));
    vec3 c = mix(sky, c2, a2 * strength * 0.8);      // the far deck is fainter (haze)
    c = mix(c, c1, a1 * strength);
    float a = texture2D(mask, uv).r;
    gl_FragColor = vec4(clamp(c, 0.0, 1.0) * a, a);
    return;
  }
  // two cloud layers in one texture (top half: the high, nearer clouds; bottom half: the far ones), each with its own drift
  float v = clamp(uv.y, 0.004, 0.996) * 0.5;
  vec3 d = texture2D(detail, vec2(fract((uv.x * ${W}.0 - shift) / ${STRIP}.0), v)).rgb
         + texture2D(detail, vec2(fract((uv.x * ${W}.0 - shift2) / ${STRIP}.0), v + 0.5)).rgb - 1.00392;
  // the sun's light on a cloud depends on where the cloud IS (see the script)
  float gx = smoothstep(1250.0 / ${W}.0, 1.0, uv.x);
  d *= 1.0 + glow * gx * clamp(dot(d, vec3(0.3, 0.59, 0.11)) / 0.051, 0.0, 1.0);
  vec3 c = texture2D(base, uv).rgb + d;
  float a = texture2D(mask, uv).r;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0) * a, a);
}`;

/**
 * The painted clouds, drifting left -> right, with more following them in
 * (Robb). Morning, mid-day and evening; assets from
 * artifacts/make-sky-clouds.py. A WebGL layer over the sky only (open glass
 * above the skyline), mounted right after the palm clean plate: the palms,
 * frames, monitor, planes, birds and weather are all above it. While it is
 * on, the tall crowns are drawn by their fronds-only covers alone
 * (styles.scss "sky clouds"): the base crown layers carry patches of the
 * still sky. Off under reduced motion or without WebGL.
 */
@Component({
  selector: 'app-sky-clouds',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #cv aria-hidden="true"></canvas>`,
  host: { '[class.on]': 'ready() && !hidden()' },
  styles: `
    :host { position: absolute; left: 0; top: 0; width: 100%; height: ${H * CQW}cqw; pointer-events: none; opacity: 0; }
    :host(.on) { opacity: 1; transition: opacity 350ms ease; }
    canvas { display: block; width: 100%; height: 100%; }
    @media (prefers-reduced-motion: reduce) { :host { display: none; } }
  `,
})
export class SkyClouds {
  readonly time = input.required<string>();
  readonly hidden = input(false);
  /** Drift in scene px / s: very slow on a clear or rainy day, quicker in wind (landing.ts). */
  readonly speed = input(2.2);
  readonly ready = signal(false);
  private readonly cv = viewChild.required<ElementRef<HTMLCanvasElement>>('cv');
  private gl: WebGLRenderingContext | null = null;
  private uShift: WebGLUniformLocation | null = null;
  private uShift2: WebGLUniformLocation | null = null;
  private prog: WebGLProgram | null = null;
  private uGlow: WebGLUniformLocation | null = null;
  private tex: WebGLTexture[] = [];
  private raf = 0;
  private load = 0;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches || !this.setup()) return;
      const ro = new ResizeObserver(() => this.resize());
      ro.observe(this.cv().nativeElement);
      const vis = () => (document.hidden ? this.stop() : this.start());
      document.addEventListener('visibilitychange', vis);
      destroyRef.onDestroy(() => { ro.disconnect(); document.removeEventListener('visibilitychange', vis); this.stop(); });
      this.fetch(this.time());
    });
    effect(() => { const t = this.time(); if (this.gl) this.fetch(t); });
  }

  private setup(): boolean {
    const gl = this.cv().nativeElement.getContext('webgl', { premultipliedAlpha: true, antialias: false });
    if (!gl) return false;
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    this.prog = prog;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    ['base', 'detail', 'mask'].forEach((n, i) => {
      gl.uniform1i(gl.getUniformLocation(prog, n), i);
      const t = gl.createTexture()!;
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      this.tex.push(t);
    });
    this.uShift = gl.getUniformLocation(prog, 'shift');
    this.uShift2 = gl.getUniformLocation(prog, 'shift2');
    this.uGlow = gl.getUniformLocation(prog, 'glow');
    this.gl = gl;
    this.resize();
    return true;
  }

  private fetch(time: string): void {
    const id = ++this.load;
    this.ready.set(false);
    const img = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
    Promise.all([img(`/sky/base-${time}.png`), img(`/sky/detail-${time}.webp`), img(`/sky/mask-${time}.png`)]).then(imgs => {
      const gl = this.gl;
      if (!gl || id !== this.load) return;
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
      imgs.forEach((im, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.tex[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); });
      gl.uniform1f(this.uGlow, GLOW[time] ?? 0);
      const pc = PROC[time], u = (n: string) => gl.getUniformLocation(this.prog!, n);
      gl.uniform1f(u('proc'), pc ? 1 : 0);
      if (pc) { gl.uniform3f(u('cloudHi'), pc.hi[0] / 255, pc.hi[1] / 255, pc.hi[2] / 255); gl.uniform3f(u('cloudLo'), pc.lo[0] / 255, pc.lo[1] / 255, pc.lo[2] / 255); gl.uniform1f(u('strength'), pc.strength); }
      this.draw();
      this.ready.set(true);
      this.start();
    }, () => { /* no assets: the still sky shows */ });
  }

  private resize(): void {
    const c = this.cv().nativeElement, gl = this.gl;
    if (!gl) return;
    const k = Math.min(devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(c.clientWidth * k)), h = Math.max(1, Math.round(c.clientHeight * k));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; gl.viewport(0, 0, w, h); this.draw(); }
  }

  private draw(): void {
    const gl = this.gl;
    if (!gl) return;
    const now = performance.now();
    // (a gap of more than 2 s, a hidden tab or a trip to another page, is not caught up at once)
    if (driftAt) {
      const dt = Math.min(2, (now - driftAt) / 1000) * this.speed();
      drift += dt * FAST; drift2 += dt * SLOW;                  // (never wrapped: the shader takes fract() for the textured sky, and the painted one must not jump)
    }
    driftAt = now;
    gl.uniform1f(gl.getUniformLocation(this.prog!, 'tsec'), now / 1000);
    gl.uniform1f(this.uShift, drift);
    gl.uniform1f(this.uShift2, drift2);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private start(): void {
    if (this.raf || !this.ready() || document.hidden) return;
    // clouds move a fraction of a pixel per frame: ~15 fps is plenty
    let last = 0;
    const tick = (now: number) => { if (now - last > 66) { last = now; this.draw(); } this.raf = requestAnimationFrame(tick); };
    this.raf = requestAnimationFrame(tick);
  }

  private stop(): void { cancelAnimationFrame(this.raf); this.raf = 0; }
}
