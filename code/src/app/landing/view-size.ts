/* HOW LARGE AN ELEMENT IS, without asking the page. Reading `clientWidth` makes the browser bring the whole page's styles and layout up to date there and then; asked by several
 * layers in every frame, it was half of what the rooms cost Safari (Robb's iPad, Dec 31 2026). Here it is read once, and after that the browser says when it changes.
 * NEVER read clientWidth, offsetWidth or getBoundingClientRect in something that runs every frame: use this. */
export interface Size { w: number; h: number; }
const known = new WeakMap<Element, Size>();
let watch: ResizeObserver | undefined;
export function sizeOf(el: Element): Size {
  let s = known.get(el);
  if (!s) {
    known.set(el, s = { w: el.clientWidth, h: el.clientHeight });
    if (typeof ResizeObserver !== 'undefined') (watch ??= new ResizeObserver(list => { for (const e of list) { const k = known.get(e.target); if (k) { k.w = Math.round(e.contentRect.width); k.h = Math.round(e.contentRect.height); } } })).observe(el);
  } else if (!s.w) { s.w = el.clientWidth; s.h = el.clientHeight; }       // (it was not laid out yet)
  return s;
}
