/** Every hotspot is the OUTLINE OF ITS OBJECT (Robb, Dec 30 2026), never a box round it or a part of it. An outline is traced
 *  once, in % of the whole view ("x,y x,y ..."; a third number rounds that corner, as a radius in % of the view's width), and
 *  the button's box, what can be clicked and the line that is drawn all come from it. */
export interface Outline {
  /** left, top, width, height, in % of the view */
  box: readonly [number, number, number, number];
  /** the points in % of the box, for an SVG polygon with viewBox 0 0 100 100 */
  points: string;
  /** the same as a CSS clip-path */
  clip: string;
}

const ASPECT = 1670 / 941; // 1% across is this many times 1% down

export function outline(trace: string): Outline {
  const raw = trace.trim().split(/\s+/).map(p => p.split(',').map(Number));
  const pts: [number, number][] = [];
  raw.forEach(([x, y, r], i) => {
    if (!r) { pts.push([x, y]); return; }
    const toward = ([ax, ay]: number[]) => {
      const dx = ax - x, dy = (ay - y) / ASPECT, d = Math.hypot(dx, dy), k = Math.min(r, d / 2) / d;
      return [x + dx * k, y + dy * k * ASPECT];
    };
    const a = toward(raw[(i + raw.length - 1) % raw.length]), b = toward(raw[(i + 1) % raw.length]);
    for (let s = 0; s <= 6; s++) {
      const t = s / 6, u = 1 - t;
      pts.push([u * u * a[0] + 2 * u * t * x + t * t * b[0], u * u * a[1] + 2 * u * t * y + t * t * b[1]]);
    }
  });
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const left = Math.min(...xs), top = Math.min(...ys), width = Math.max(...xs) - left, height = Math.max(...ys) - top;
  const rel = pts.map(([x, y]) => [((x - left) / width * 100).toFixed(2), ((y - top) / height * 100).toFixed(2)]);
  return {
    box: [left, top, width, height],
    points: rel.map(p => p.join(',')).join(' '),
    clip: `polygon(${rel.map(p => `${p[0]}% ${p[1]}%`).join(', ')})`,
  };
}

/** A round thing: its middle and its radius across, in % of the view. */
export const circle = (x: number, y: number, r: number): string =>
  Array.from({ length: 32 }, (_, i) => i * Math.PI / 16)
    .map(a => `${(x + r * Math.cos(a)).toFixed(3)},${(y + r * Math.sin(a) * ASPECT).toFixed(3)}`).join(' ');
