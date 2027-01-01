import { Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, signal, viewChild } from '@angular/core';
import { sizeOf } from '../view-size';

/* THE GLOBE in the bedroom spins (Robb): drag or swipe across it and it goes with the hand; let go and it runs on and slowly coasts to a stop; a
 * click gives it a push. Only the MAP turns: the light on the ball, its shade, the brass and the wooden ring in front stay where they are. The picture's own
 * ball is taken apart into those by artifacts/apartment/make-globe.py; here one small WebGL canvas puts them together again, at BOX of the picture.
 * How it stands is module scope: it is found as it was left, and while nobody looks it runs on by the clock. */
const BOX = [896, 572, 236, 244] as const, BALL = [1014, 694.5, 109.2, 113.6] as const;      // px of the 1536 x 1024 picture: as in make-globe.py
const TILT = 9, ROLL = 2;                                                                    // deg: as the picture sees it, a little from above
const PUSH = 2.6, MOST = 9, EASE = 2.6, REST = 0.05;                                         // rad/s: a click's push, the fastest; s: how long it coasts; rad/s each second: the bearing
let lon = 65 * Math.PI / 180, speed = 0, seen = 0;                                           // what faces the viewer (it starts as in the picture: the Indian Ocean)
/** It is turning, or held. */
export const spinning = signal(false);
/** Runs on for s seconds. */
function run(s: number): void {
  const dir = Math.sign(speed); let v = Math.abs(speed), left = s;
  while (left > 0 && v > 0) { const d = Math.min(left, 1 / 120); lon -= dir * v * d; v = Math.max(0, v * Math.exp(-d / EASE) - REST * d); left -= d; if (left > 60) { v = 0; } }
  speed = dir * v; lon = ((lon + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
}
const V = `attribute vec2 p;varying vec2 q;void main(){q=p*.5+.5;gl_Position=vec4(p,0.,1.);}`;
const F = `precision highp float;varying vec2 q;uniform sampler2D map,was,now,front;uniform float lon,blur,mix_;uniform vec2 px;
const float PI=3.14159265;
void main(){
  vec2 t=vec2(q.x,1.-q.y);float a=texture2D(front,t).a;if(a<.004)discard;
  vec2 c=vec2(${BOX[0]}.+t.x*${BOX[2]}.,${BOX[1]}.+t.y*${BOX[3]}.);vec2 u=vec2((c.x-${BALL[0].toFixed(1)})/${BALL[2]},(${BALL[1]}-c.y)/${BALL[3]});
  float r=radians(${ROLL}.),k=radians(${TILT}.);u=vec2(u.x*cos(r)-u.y*sin(r),u.y*cos(r)+u.x*sin(r));
  float d=dot(u,u);if(d>.9985)u*=sqrt(.9985/d);float z=sqrt(1.-dot(u,u));float y=u.y*cos(k)+z*sin(k),w=z*cos(k)-u.y*sin(k);
  float lat=asin(clamp(y,-1.,1.)),l=atan(u.x,w)+lon;
  // how much of the map falls on one pixel: toward the edge more and more of it, or it would sparkle as it turns
  float fine=log2(max(1.,px.x/PI/z*.62));
  vec3 m=vec3(0.);for(int i=0;i<7;i++){float s=l+blur*(float(i)-3.)/7.;m+=texture2D(map,vec2(s/(2.*PI)+.5,.5-lat/PI),max(0.,fine-1.)-1.).rgb;}
  vec3 light=mix(texture2D(was,t).rgb,texture2D(now,t).rgb,mix_);
  gl_FragColor=vec4(light*m/7.*a,a);
}`;

@Component({
  selector: 'app-globe',
  template: `<canvas #c aria-hidden="true"></canvas>`,
  styles: `
    :host { position: absolute; left: -0.15%; top: -9.122%; width: 100.3%; height: 118.245%; pointer-events: none; transition: filter 1.2s ease; }
    canvas { position: absolute; left: ${BOX[0] / 15.36}%; top: ${BOX[1] / 10.24}%; width: ${BOX[2] / 15.36}%; height: ${BOX[3] / 10.24}%; }
  `,
})
export class Globe {
  /** The light the room stands in (rooms.ts `light`). */
  readonly light = input.required<string>();
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('c');
  private gl: WebGLRenderingContext | null = null;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private tex: WebGLTexture[] = [];
  private raf = 0; private last = 0; private gone = false; private held = false; private swapAt = 0; private lit = '';
  private readonly pics = new Map<string, Promise<HTMLImageElement>>();

  constructor() {
    afterNextRender(() => { if (seen && speed) run(Math.min(60, (performance.now() - seen) / 1000)); void this.start(); });
    effect(() => { const l = this.light(); if (this.gl) void this.relight(l); });
    const size = new ResizeObserver(() => this.draw());
    afterNextRender(() => size.observe(this.canvas().nativeElement));
    inject(DestroyRef).onDestroy(() => { this.gone = true; cancelAnimationFrame(this.raf); size.disconnect(); seen = performance.now(); spinning.set(false); this.gl?.getExtension('WEBGL_lose_context')?.loseContext(); });
  }

  /** A hand on the ball (the hotspot's own pointer events). A tap that hardly moves is a push. */
  grab(e: PointerEvent): void {
    if (!e.isPrimary || e.button > 0 || !this.gl) return;
    const el = e.currentTarget as HTMLElement, r = this.canvas().nativeElement.clientWidth * BALL[2] / BOX[2]; let x = e.clientX, far = 0; const track: { t: number; x: number }[] = [{ t: e.timeStamp, x }];
    e.stopPropagation();                                          // (a swipe across it turns the globe, not the head)
    const was = speed; el.setPointerCapture(e.pointerId); this.held = true; speed = 0; spinning.set(true);
    const move = (m: PointerEvent) => { if (m.pointerId !== e.pointerId) return; const d = m.clientX - x; x = m.clientX; far = Math.max(far, Math.abs(x - e.clientX)); if (far > 3) { lon -= d / r; track.push({ t: m.timeStamp, x }); this.wake(); } };
    const up = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return;
      ['pointermove', 'pointerup', 'pointercancel'].forEach((n, i) => el.removeEventListener(n, (i ? up : move) as EventListener)); this.held = false;
      if (far <= 3) { if (m.type === 'pointerup') this.push(e.clientX, was); else spinning.set(false); return; }
      const from = track.find(p => m.timeStamp - p.t < 90) ?? track[track.length - 1], dt = (m.timeStamp - from.t) / 1000;
      speed = dt > 0.012 ? Math.max(-MOST, Math.min(MOST, (x - from.x) / r / dt)) : 0; if (matchMedia('(prefers-reduced-motion: reduce)').matches) speed = 0;
      this.wake();
    };
    el.addEventListener('pointermove', move as EventListener); el.addEventListener('pointerup', up as EventListener); el.addEventListener('pointercancel', up as EventListener);
  }
  /** A push: on its left side to the left, on its right side to the right (from the keyboard: eastward, as the earth turns). One that turns already goes on, faster. */
  push(at?: number, was = speed): void {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { lon -= 0.5; this.draw(); spinning.set(false); return; }
    const b = this.canvas().nativeElement.getBoundingClientRect(), way = Math.abs(was) > 0.3 ? Math.sign(was) : at === undefined || at > b.left + b.width / 2 ? 1 : -1;
    speed = Math.max(-MOST, Math.min(MOST, (Math.abs(was) > 0.3 ? was : 0) + way * PUSH)); this.wake();
  }

  private load(src: string): Promise<HTMLImageElement> { let p = this.pics.get(src); if (!p) { const i = new Image(); i.src = src; p = i.decode().then(() => i); this.pics.set(src, p); } return p; }
  private put(n: number, img: HTMLImageElement, tile = false): void {
    const gl = this.gl!; gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, this.tex[n] ??= gl.createTexture()!); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, tile ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (tile) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const x = gl.getExtension('EXT_texture_filter_anisotropic'); if (x) gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
    else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  }
  private async start(): Promise<void> {
    const l = this.light(), [map, light, front] = await Promise.all(['globe-map', `globe-${l}`].map(n => this.load(`/rooms/${n}.webp`)).concat(this.load('/rooms/globe-front.png'))).catch(() => []);
    const gl = this.gone || !front ? null : this.canvas().nativeElement.getContext('webgl', { premultipliedAlpha: true, alpha: true, preserveDrawingBuffer: true }); if (!gl) return;      // (without it: the picture's own globe, still)
    const sh = (t: number, s: string) => { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); return o; }, p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, V)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, F)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn('globe', gl.getProgramInfoLog(p)); return; }
    gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const a = gl.getAttribLocation(p, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['map', 'was', 'now', 'front', 'lon', 'blur', 'mix_', 'px']) this.u[n] = gl.getUniformLocation(p, n);
    this.gl = gl; this.lit = l; this.put(0, map, true); this.put(1, light); this.put(2, light); this.put(3, front); ['map', 'was', 'now', 'front'].forEach((n, i) => gl.uniform1i(this.u[n], i));
    this.draw(); if (speed) this.wake(); if (this.light() !== l) void this.relight(this.light());
  }
  /** Another hour: its light dissolves in with the room's picture (700 ms). */
  private async relight(l: string): Promise<void> {
    if (l === this.lit) return; const [a, b] = await Promise.all([this.load(`/rooms/globe-${this.lit}.webp`), this.load(`/rooms/globe-${l}.webp`)]).catch(() => []); if (this.gone || !b || this.light() !== l) return;
    this.lit = l; this.put(1, a); this.put(2, b); this.swapAt = performance.now(); this.wake();
  }
  private wake(): void { if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(t => this.tick(t)); } }
  private tick(now: number): void {
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000)); this.last = now; if (!this.held) run(dt);
    this.draw(dt); const fading = this.swapAt > 0 && now - this.swapAt < 720; if (!fading) this.swapAt = 0;
    if (this.gone) return; this.raf = speed || fading ? requestAnimationFrame(t => this.tick(t)) : 0; if (!this.raf && !this.held) spinning.set(false);
  }
  private draw(dt = 0): void {
    const gl = this.gl; if (!gl || this.gone) return; const c = this.canvas().nativeElement, k = Math.min(devicePixelRatio || 1, 2), w = Math.round(sizeOf(c).w * k), h = Math.round(sizeOf(c).h * k); if (!w) return;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; gl.viewport(0, 0, w, h); }
    const m = this.swapAt ? Math.min(1, (performance.now() - this.swapAt) / 700) : 1;
    gl.uniform1f(this.u['lon'], lon); gl.uniform1f(this.u['blur'], this.held ? 0 : speed * dt * 0.6); gl.uniform1f(this.u['mix_'], m * m * (3 - 2 * m)); gl.uniform2f(this.u['px'], 2048 / (w * BALL[2] / BOX[2] * 2), 0);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
