/* FALLING WATER, ALL OF IT IN ONE ORDER TO THE GRAPHICS CHIP. Rain is hundreds of soft streaks; drawn one by one on a 2D canvas they were up to 57,000 orders a second to
 * the browser, and a storm seen from the living room kept an iPad's processor busy with nothing else (Robb, Dec 31 2026). Here each is a thin quad: soft along its length
 * (nothing at its tail, full at seven tenths, nothing at its head), smooth across. Same look, one draw a frame. */
const VERT = `attribute vec4 p; attribute vec2 q; uniform vec2 s; varying vec4 v; void main() { v = vec4(p.zw, q); gl_Position = vec4(p.x / s.x * 2.0 - 1.0, 1.0 - p.y / s.y * 2.0, 0.0, 1.0); }`;
// v: across (px from the middle), along (0 tail .. 1 head), half the width (px), strength
const FRAG = `precision mediump float; varying vec4 v; uniform vec3 c; void main() { float a = v.w * clamp(v.z + 0.5 - abs(v.x), 0.0, 1.0) * min(v.y / 0.7, (1.0 - v.y) / 0.3); gl_FragColor = vec4(c * a, a); }`;
const N = 6;

export class Streaks {
  private readonly gl: WebGLRenderingContext | null;
  private data = new Float32Array(1024 * 6 * N);
  private n = 0;
  private size: WebGLUniformLocation | null = null;
  private tone: WebGLUniformLocation | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const gl = this.gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false }); if (!gl) return;
    const sh = (t: number, src: string) => { const s = gl.createShader(t)!; gl.shaderSource(s, src); gl.compileShader(s); return s; }, prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog); gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    for (const [name, k, at] of [['p', 4, 0], ['q', 2, 16]] as const) { const l = gl.getAttribLocation(prog, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, k, gl.FLOAT, false, N * 4, at); }
    this.size = gl.getUniformLocation(prog, 's'); this.tone = gl.getUniformLocation(prog, 'c');
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  /** One streak, canvas px: from its tail to its head, how wide, how strong. */
  add(x0: number, y0: number, x1: number, y1: number, width: number, a: number): void {
    if (this.n >= 1024) return;
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, half = width / 2, r = half + 1, nx = -dy / l * r, ny = dx / l * r, d = this.data;
    let i = this.n++ * 6 * N;
    const put = (x: number, y: number, u: number, v: number) => { d[i++] = x; d[i++] = y; d[i++] = u; d[i++] = v; d[i++] = half; d[i++] = a; };
    put(x0 + nx, y0 + ny, r, 0); put(x0 - nx, y0 - ny, -r, 0); put(x1 + nx, y1 + ny, r, 1);
    put(x1 + nx, y1 + ny, r, 1); put(x0 - nx, y0 - ny, -r, 0); put(x1 - nx, y1 - ny, -r, 1);
  }
  /** What has been added since the last time, in this colour (0..255), and nothing else. */
  draw(rgb: string): void {
    const gl = this.gl, c = this.canvas, n = this.n; this.n = 0; if (!gl) return;
    gl.viewport(0, 0, c.width, c.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); if (!n) return;
    const [r, g, b] = rgb.split(',').map(Number); gl.uniform3f(this.tone, r / 255, g / 255, b / 255); gl.uniform2f(this.size, c.width, c.height);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data.subarray(0, n * 6 * N)); gl.drawArrays(gl.TRIANGLES, 0, n * 6);
  }
  /** The browser allows a page only so many of these. */
  end(): void { this.gl?.getExtension('WEBGL_lose_context')?.loseContext(); }
}
