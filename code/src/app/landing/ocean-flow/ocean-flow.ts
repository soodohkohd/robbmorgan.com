import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, signal, viewChild } from '@angular/core';
import { followScene, layerReady, mountLayer, unmountLayer } from '../scene-fade';

/** The layer's box in scene px (x0, y0, x1, y1) and the horizon row: must
 *  match BOX / HORIZON in artifacts/make-ocean-flow.py. */
const BOX = [1076, 244, 1670, 476] as const;
const HORIZON = 256;
const W = BOX[2] - BOX[0], H = BOX[3] - BOX[1];
const CQW = 100 / 1670;

/** Wall-clock origin of the flow, module scope: leaving the desk and coming
 *  back does not restart the water. */
const T0 = typeof performance !== 'undefined' ? performance.now() : 0;

const VERT = `
attribute vec2 p;
varying vec2 uv;
void main() { uv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5); gl_Position = vec4(p, 0.0, 1.0); }`;

/* The water DRIFTS: every pixel shows the photo's own water from a little
   upstream, and "upstream" slides steadily, so the real swells, ripples and
   glints travel right -> left toward the shore. A drift cannot go on forever
   (it would run out of picture), so two copies run half a cycle apart and
   cross-fade: each fades in at its upstream end, crosses the pixel, fades
   out downstream, while the other takes over (the looping technique photo
   cinemagraphs use for water). Three things keep it from reading as an
   effect:
   - PERSPECTIVE: the far water barely moves, the near water moves most
     (speed grows with distance below the horizon);
   - the drift runs the way waves really travel, ACROSS their crests
     toward the shore (down and to the left), and each copy only travels a
     fraction of the distance between two crests before it hands over
     (mostly LEFTWARD: Robb's rule is right to left, toward the shore)
     (short cycle): the two copies are never far enough apart to show as a
     double image. (Drifting ALONG the level swell lines was tried first:
     nothing doubled, but nothing visibly moved either.)
   - the cycle's phase varies smoothly from place to place (soft noise), so
     the hand-over never happens everywhere at once: no pulse. */
const FRAG = `
precision highp float;
uniform sampler2D tex, mask, calm;
uniform float t;
uniform vec2 size;
uniform float horizon;
uniform vec3 foamColor;
uniform float foamTint;
uniform float warm;
uniform float storm;   // 0 calm .. 1 storm: bigger swells, more white water (Robb, Dec 21)
varying vec2 uv;
float hash(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 q) {
  vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  vec2 px = uv * size;
  vec4 m = texture2D(mask, uv);
  float d = clamp((px.y - horizon) / (size.y - horizon - 46.0), 0.0, 1.0);
  float speed = mix(SPEED_FAR, SPEED_NEAR, pow(d, 1.3));        // scene px / s
  vec2 dir = vec2(DIR_X, DIR_Y);
  float n = noise(px * vec2(0.010, 0.026)) + 0.5 * noise(px * vec2(0.023, 0.06) + 7.3);
  float p1 = fract(t / CYCLE + n), p2 = fract(p1 + 0.5);
  vec2 reach = dir * speed * CYCLE;
  vec3 c1 = texture2D(tex, (px - reach * (p1 - 0.5)) / size).rgb;
  vec3 c2 = texture2D(tex, (px - reach * (p2 - 0.5)) / size).rgb;
  vec3 c = mix(c1, c2, abs(2.0 * p1 - 1.0));
  // the same water with the photo's painted foam taken out (see below)
  vec3 q = mix(texture2D(calm, (px - reach * (p1 - 0.5)) / size).rgb, texture2D(calm, (px - reach * (p2 - 0.5)) / size).rgb, abs(2.0 * p1 - 1.0));

  // ---- swells running in to the shore ----
  // s: px from the water's edge. u stretches it so the far swells sit
  // closer together and travel slower (perspective). The fronts are bent
  // and broken along the shore by slow noise: never ruled lines.
  float s = m.g * SHORE_RANGE;
  float u = s + s * s / 260.0;
  float bend = 0.08 * noise(vec2(px.x * 0.006 + t * 0.01, 3.1)) + 0.03 * noise(vec2(px.x * 0.02, t * 0.03));   // (small: a bigger bend tilted stretches of a front against the photo's crests)
  // (a rough sea is NOT evenly spaced, straight fronts, Robb: in wind and storm the fronts wander, by up to ~0.4 of a
  //  wave either way, slowly, differently along the shore and with distance out, so some come in close behind one
  //  another and some far apart, and none is a ruled line)
  float wander = storm * (0.55 * noise(vec2(px.x * 0.0045 - t * 0.02, s * 0.011 + 5.0)) + 0.3 * noise(vec2(px.x * 0.013 + 9.0, s * 0.03 - t * 0.05)) - 0.42);
  float w = u / SWELL_GAP + t / SWELL_PERIOD + bend + wander;
  float k = floor(w), f = fract(w);                 // f = 0 at the front, growing seaward behind it
  // open water: each swell is a soft band of shade (its steep front) and
  // light (its back) sliding toward the beach
  float out_sea = smoothstep(26.0, 70.0, s) * smoothstep(0.0, 0.12, d);
  float swell = sin(6.2831853 * f);                 // zero where f wraps: the per-wave breakup below changes there
  // (broken up along their length: even bands across the whole bay read as stripes, worst on the bright morning water)
  // (in a rough sea the SHADED side of a swell is held back, most of all far out toward the horizon: on the pale storm
  //  water a long dark band came and went there. Robb's red circle. The lit side keeps its strength.)
  float shade = mix(1.0, mix(0.18, 0.5, smoothstep(0.1, 0.6, d)), storm);
  float sw2 = swell > 0.0 ? swell : swell * shade;
  c *= 1.0 + SWELL_LIGHT * (1.0 + 0.5 * storm) * sw2 * out_sea * smoothstep(0.2, 0.75, noise(vec2((px.x + t * PEEL) * 0.012 + k * 5.3, k * 2.1)) + 0.25);
  // the surf: nearing the beach the front steepens into a WHITE CREST that
  // breaks, leaving foam that spreads behind it and fades. Each wave has its
  // own strength and breaks in patches along its length.
  // (and no two waves alike: in a rough sea some are big and some hardly break at all)
  float strength = mix(0.55 + 0.45 * hash(vec2(k, 9.7)), 0.25 + 0.95 * hash(vec2(k, 9.7)), storm);
  // The photo's OWN foam lines are not frozen (Robb): each is at full
  // strength as a wave breaks over it, then dies away to blue water (the
  // foam-less copy), and builds again as the next wave comes in.
  float live = max(1.0 - smoothstep(0.06, 0.55, f), smoothstep(0.8, 1.0, f));
  live = mix(0.12, 1.0, live);                     // (no per-wave strength here: it changes where f wraps, and showed as a cut)
  c = mix(q, c, mix(1.0, live, smoothstep(FOAM_ZONE, FOAM_ZONE * 0.7, s)));
  float patchy = smoothstep(0.25, 0.7, noise(vec2((px.x + t * PEEL) * 0.022 + k * 13.1, k * 1.7)) + 0.35 * strength);
  // (in a storm the waves break much further out, and never quite stop being broken: the swells read as larger)
  float brk = BREAK_AT * (1.0 + 1.0 * storm);
  // (out at sea only SCATTERED whitecaps, short stretches of some crests: white along every crest from edge to edge
  //  was a set of even stripes across the bay)
  float caps = smoothstep(0.62, 0.86, noise(vec2((px.x + t * PEEL) * 0.016 + k * 7.9, k * 3.3 + t * 0.03)));
  float rise = max(smoothstep(brk, brk * 0.4, s), 0.42 * storm * out_sea * caps) * smoothstep(0.0, 1.5, s);            // how broken the wave is by here
  // WHITE WATER, not a drawn line: a soft band a few px deep right behind
  // the front, thinning out seaward, EATEN INTO by fine drifting noise so
  // its edges are ragged and it breaks up as it dissolves (a clean crest
  // line of even width read as a pencil stroke: rejected by eye)
  float tex = 0.65 * noise(px * vec2(0.07, 0.3) + vec2(t * PEEL * 0.07, k * 3.0)) + 0.35 * noise(px * vec2(0.2, 0.55) + vec2(t * PEEL * 0.2, k));
  // (soft on both sides: the photo is soft-focus, and anything crisper than
  // its own foam lines stands out as an overlay)
  // (storm: a deeper band of white behind each front; forced to zero before f wraps, see the note on cuts below)
  float body = smoothstep(0.0, 0.13, f) * exp(-pow(f / ((0.2 + 0.14 * rise) * (1.0 + 0.7 * storm)), 1.5)) * (1.0 - smoothstep(0.78, 0.97, f));
  float foam = smoothstep(0.12, 0.95, body * rise * strength * patchy * (1.9 + 1.3 * storm) * (0.45 + 0.9 * tex));
  // the wash: at the very edge the spent wave slides up, lingers and fades
  float wash = smoothstep(0.0, 1.5, s) * smoothstep(12.0, 2.0, s) * smoothstep(0.0, 0.1, f) * (1.0 - smoothstep(0.1, 0.85, f)) * strength * smoothstep(0.25, 0.7, tex + 0.25);
  // just ahead of a breaking crest the face is in shade
  // (a BUMP that is back to zero before f wraps: every term here must be
  // equal at f = 0 and f = 1, or the wrap shows as a hairline cut along
  // each wave front; this one and the wash both jumped)
  c *= 1.0 - 0.14 * rise * strength * patchy * smoothstep(0.78, 0.9, f) * (1.0 - smoothstep(0.9, 1.0, f));
  // the white water takes a hint of the light it lies in (the water's own
  // colour, lifted): plain foam looked pasted on the sunset sea
  vec3 fcol = mix(foamColor, min(c * 1.9 + 0.12, vec3(1.0)), foamTint);
  c = mix(c, fcol, clamp(max(foam, 0.7 * wash), 0.0, 1.0) * FOAM);
  // evening: the photo's own surf is nearly white too, in an orange world.
  // Whatever is pale and colourless near the shore is graded toward the
  // sunset (warm = 0 at the other times of day).
  float lo = min(c.r, min(c.g, c.b)), hi = max(c.r, max(c.g, c.b));
  // (all over the water, at 70% away from the shore: the pale lit sides of the swells and the far whitecaps read as
  //  lavender-white on the orange sea too, not only the surf. Robb, Dec 22: the waves must fit the evening's light.)
  float pale = smoothstep(0.5, 0.82, lo / max(hi, 0.001)) * smoothstep(0.3, 0.55, hi) * mix(0.7, 1.0, smoothstep(FOAM_ZONE + 30.0, FOAM_ZONE * 0.6, s));
  c = mix(c, c * vec3(1.0, 0.72, 0.44), pale * warm);
  float a = m.r;
  gl_FragColor = vec4(c * a, a);
}`;

/** Tunables (scene px, seconds). */
/* The crests in the picture are ~15-25 scene px apart along the drift, far
   and near alike (measured, make-ocean-flow.py's scenes), so the far water
   is not slowed all the way to nothing: SPEED x CYCLE (how far one copy
   travels) stays well under half a crest spacing everywhere. */
const FLOW = {
  SPEED_FAR: 1.5, SPEED_NEAR: 4.4, DIR_X: -0.94, DIR_Y: 0.34, CYCLE: 2.2,
  /* swells + surf (px along the shore distance, seconds) */
  SHORE_RANGE: 170, SWELL_GAP: 36, SWELL_PERIOD: 6.5, SWELL_LIGHT: 0.085, BREAK_AT: 52, FOAM: 0.9,
  /* Everything ALONG a wave travels RIGHT -> LEFT (px / s): where it is breaking, the ragged foam, the lit
     stretches of a swell. A straight front only shows its motion square to itself (here mostly toward the
     viewer), and with part of the foam texture sliding the other way the surf read as coming in left to
     right (Robb). The waves come in from the right and peel along the beach to the left. */
  PEEL: 14, FOAM_ZONE: 110,
};
/** White water, per time of day (the scene's own foam colour). */
/** How far the foam leans to the water's own colour, per time of day. */
const FOAM_TINT: Record<string, number> = { morning: 0.15, afternoon: 0.1, evening: 0.85, night: 0.3 };
/** Evening only: how far pale surf is graded toward the sunset. */
const WARM: Record<string, number> = { evening: 1 };
const FOAM_COLOR: Record<string, [number, number, number]> = {
  morning: [250, 247, 240], afternoon: [238, 242, 245], evening: [216, 146, 88], night: [58, 72, 100],
};

/**
 * The open ocean in the middle and right windows, flowing right -> left
 * toward the shore (Robb: it MUST look natural). A small WebGL layer over
 * the water only: assets and outline from artifacts/make-ocean-flow.py
 * (`ocean/water-<time>.webp` = the scene's water with trunks / post / land
 * painted out, `ocean/mask-<time>.png` = where it shows). Mounted above the
 * palm clean plate and UNDER the trunks, palms, post patch, dove and
 * weather, so everything in front of the sea stays in front.
 *
 * Nothing moves but the photo's own pixels: no drawn waves, no shimmer
 * filter. Off under reduced motion, without WebGL (the still scene shows),
 * and while the tab is hidden.
 */
/** How stormy the sea is right now, 0..1 (module scope: it keeps its state across page trips). */
let stormNow = 0;

@Component({
  selector: 'app-ocean-flow',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #cv aria-hidden="true"></canvas><canvas #old class="old" aria-hidden="true"></canvas><canvas #gap class="old gap" aria-hidden="true"></canvas>`,
  host: { '[class.on]': 'ready() && !hidden() && !waiting()' },
  styles: `
    :host {
      position: absolute;
      left: ${BOX[0] * CQW}cqw;
      top: ${BOX[1] * CQW}cqw;
      width: ${W * CQW}cqw;
      height: ${H * CQW}cqw;
      pointer-events: none;
      opacity: 0;
      /* (fades OUT with the scene when the new time's water is not in hand: the old water must never sit, in the old
         colours and the old mask, on the new scene. Robb saw the night water's outline on the day scene.) */
      transition: opacity 700ms ease;
    }
    /* fades in once its water is loaded; gone at once for a scene swap */
    :host(.on) { opacity: 1; transition: opacity 350ms ease; }
    canvas { display: block; width: 100%; height: 100%; }
    /* the last frame of the OLD time's water, faded out over the new, moving water: the ocean never stops for a swap */
    .old { position: absolute; inset: 0; opacity: 0; }
    /* (soft-edged: the cut-out's own outline is stepped, and sharp it showed as a block while it came in) */
    .gap { filter: blur(0.55cqw); }
    @media (prefers-reduced-motion: reduce) { :host { display: none; } }
  `,
})
export class OceanFlow {
  readonly time = input.required<string>();
  /** The time of day that is coming next (Landing names it before it changes the scene): got ready out of sight. */
  readonly next = input('');
  /** True while the scene is cross-fading to another time of day. */
  readonly hidden = input(false);
  /** How rough the sea is, 0..1 (storm 1, a windy day 0.55): bigger swells, breaking further out, more white water. */
  readonly storm = input(0);
  readonly ready = signal(false);
  readonly waiting = signal(false);

  private readonly cv = viewChild.required<ElementRef<HTMLCanvasElement>>('cv');
  private readonly old = viewChild.required<ElementRef<HTMLCanvasElement>>('old');
  private readonly gap = viewChild.required<ElementRef<HTMLCanvasElement>>('gap');
  private gl: WebGLRenderingContext | null = null;
  private uT: WebGLUniformLocation | null = null;
  private uFoam: WebGLUniformLocation | null = null;
  private uTint: WebGLUniformLocation | null = null;
  private uWarm: WebGLUniformLocation | null = null;
  private texWater: WebGLTexture | null = null;
  private texMask: WebGLTexture | null = null;
  private texCalm: WebGLTexture | null = null;
  private raf = 0;
  private load = 0;
  private unmask = 0;
  private unfollow?: () => void;
  private uStorm: WebGLUniformLocation | null = null;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches || !this.setup()) return;
      const ro = new ResizeObserver(() => this.resize());
      ro.observe(this.cv().nativeElement);
      const vis = () => (document.hidden ? this.stop() : this.start());
      document.addEventListener('visibilitychange', vis);
      destroyRef.onDestroy(() => { ro.disconnect(); document.removeEventListener('visibilitychange', vis); this.stop(); unmountLayer('ocean'); });
      mountLayer('ocean');
      this.fetch(this.time());
    });
    // a new time of day: new water. Until it has loaded the layer is hidden
    // (yesterday's water over today's sky would show as a patch).
    effect(() => { const t = this.time(); if (this.gl) this.fetch(t); });
    effect(() => { const t = this.next(); if (t && this.gl) this.prepare(t); });
  }

  private setup(): boolean {
    const gl = this.cv().nativeElement.getContext('webgl', { premultipliedAlpha: true, antialias: false });
    if (!gl) return false;
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const frag = Object.entries(FLOW).reduce((s, [k, v]) => s.replace(new RegExp('\\b' + k + '\\b', 'g'), v.toFixed(3)), FRAG);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, frag));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(gl.getUniformLocation(prog, 'size'), W, H);
    gl.uniform1f(gl.getUniformLocation(prog, 'horizon'), HORIZON - BOX[1]);
    gl.uniform1i(gl.getUniformLocation(prog, 'tex'), 0);
    gl.uniform1i(gl.getUniformLocation(prog, 'mask'), 1);
    gl.uniform1i(gl.getUniformLocation(prog, 'calm'), 2);
    this.uStorm = gl.getUniformLocation(prog, 'storm');
    this.uT = gl.getUniformLocation(prog, 't');
    this.uFoam = gl.getUniformLocation(prog, 'foamColor');
    this.uTint = gl.getUniformLocation(prog, 'foamTint');
    this.uWarm = gl.getUniformLocation(prog, 'warm');
    this.texWater = this.texture(gl);
    this.texMask = this.texture(gl);
    this.texCalm = this.texture(gl);
    this.gl = gl;
    this.resize();
    return true;
  }

  private texture(gl: WebGLRenderingContext): WebGLTexture {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }

  /** The pictures of a time of day, loaded and decoded: all the layer needs to show it. */
  private load3(time: string): Promise<[HTMLImageElement, HTMLImageElement, HTMLImageElement]> {
    const img = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => { (i.decode ? i.decode() : Promise.resolve()).then(() => ok(i), () => ok(i)); }; i.onerror = no; i.src = src; });
    return Promise.all([img(`/ocean/water-${time}.webp`), img(`/ocean/mask-${time}.png`), img(`/ocean/calm-${time}.webp`)]);
  }
  private held: { time: string; pics: [HTMLImageElement, HTMLImageElement, HTMLImageElement] } | null = null;
  /** The time of day that is COMING: its water is got ready out of sight, and Landing is told (scene-fade.ts). */
  private prepare(time: string): void {
    if (this.held?.time === time) { layerReady('ocean', time); return; }
    void this.load3(time).then(pics => { this.held = { time, pics }; layerReady('ocean', time); }, () => layerReady('ocean', time));
  }

  private fetch(time: string): void {
    const id = ++this.load, had = this.ready();
    // (got ready beforehand: the swap happens NOW, in the same frame as the scene image's)
    if (this.held?.time === time) { this.apply(time, ...this.held.pics); return; }
    let here = false;
    // (1.5 s, not 60 ms: one slow frame sent the water off on its own fade and popped it back, a block on the sea. Robb's video.)
    if (had) setTimeout(() => { if (!here && id === this.load) this.waiting.set(true); }, 1500);
    void this.load3(time).then(([water, mask, calm]) => {
      if (!this.gl || id !== this.load) return;                // a later pick won
      here = true;
      this.held = { time, pics: [water, mask, calm] };
      this.apply(time, water, mask, calm);
    }, () => { /* no water: the still scene shows */ });
  }

  /** Show `time`'s water, cross-fading from what is up. */
  private apply(time: string, water: HTMLImageElement, mask: HTMLImageElement, calm: HTMLImageElement): void {
    const gl = this.gl;
    if (!gl) return;
    {
      const cv = this.cv().nativeElement, o = this.old().nativeElement, gap = this.gap().nativeElement;
      const swap = this.ready() && !this.waiting();
      if (swap) {
        // the old time's water as it is this instant, copied to the overlay and faded out over ~700 ms (the scene's own crossfade)
        this.draw();
        o.width = cv.width; o.height = cv.height; o.getContext('2d')?.drawImage(cv, 0, 0);
      }
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.texWater);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, water);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.texCalm);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, calm);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.texMask);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, mask);
      const fc = FOAM_COLOR[time] ?? FOAM_COLOR['afternoon'];
      gl.uniform3f(this.uFoam, fc[0] / 255, fc[1] / 255, fc[2] / 255);
      gl.uniform1f(this.uTint, FOAM_TINT[time] ?? 0.1);
      gl.uniform1f(this.uWarm, WARM[time] ?? 0);
      this.draw();
      if (swap) {
        // THE TWO TIMES' WATER DO NOT COVER THE SAME AREA: at night the moon's path on the sea is left out of the water
        // (it has its own glitter). Where only ONE of the two has water, a plain cross-fade is out of step with the
        // scene's own: leaving night, the day water stood in that cut-out at once, at full strength (a pale block:
        // Robb's red box); entering night, the old water lingered in it. So, for the length of the fade:
        //  - the fading OLD frame is masked by the NEW frame's alpha, and the live NEW water by the OLD frame's alpha:
        //    both show only where both have water; in the cut-out the scene's own crossfade shows;
        //  - and where the new water is NEW ground (leaving night), it comes in only AFTER the fade (see below).
        const st = (el: HTMLElement) => el.style as CSSStyleDeclaration & { webkitMaskImage: string; webkitMaskSize: string };
        const mask = (el: HTMLElement, m: string) => { const t = st(el); t.maskImage = m; t.webkitMaskImage = m; t.maskSize = '100% 100%'; t.webkitMaskSize = '100% 100%'; };
        try {
          gap.width = cv.width; gap.height = cv.height;
          const gg = gap.getContext('2d')!; gg.globalCompositeOperation = 'source-over'; gg.drawImage(cv, 0, 0);
          mask(o, `url(${gap.toDataURL()})`); mask(cv, `url(${o.toDataURL()})`);
          gg.globalCompositeOperation = 'destination-out'; gg.drawImage(o, 0, 0);       // the new water, only where the old had none
          gap.style.transition = 'none'; gap.style.opacity = '0';
        } catch { mask(o, ''); mask(cv, ''); }
        // (the old water goes exactly as the old scene picture goes, frame by frame: scene-fade.ts followScene)
        this.unfollow?.();
        clearTimeout(this.unmask);
        this.unfollow = followScene(o, time, () => {
        // SEAMLESS before fast (Robb): during the fade the cut-out shows nothing but the scene's own crossfade, exactly in
        // step with the water round it (bringing the new water in there faster showed as a patch). Only when the fade
        // is over does the new water ease in over that area, 450 ms, over a picture it all but matches; then the live
        // water takes over from the still copy.
          gap.style.transition = 'opacity 450ms ease'; gap.style.opacity = '1';
          this.unmask = window.setTimeout(() => { mask(cv, ''); gap.style.transition = 'none'; gap.style.opacity = '0'; }, 480);
        });
      }
      this.ready.set(true);
      this.waiting.set(false);
      this.start();
    }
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
    gl.uniform1f(this.uT, (performance.now() - T0) / 1000);
    // (eased in and out over a few seconds, so the sea builds and settles with the weather)
    stormNow += (this.storm() - stormNow) * 0.02;
    gl.uniform1f(this.uStorm, stormNow);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private start(): void {
    if (this.raf || !this.ready() || document.hidden) return;
    const tick = () => { this.draw(); this.raf = requestAnimationFrame(tick); };
    this.raf = requestAnimationFrame(tick);
  }

  private stop(): void { cancelAnimationFrame(this.raf); this.raf = 0; }
}
