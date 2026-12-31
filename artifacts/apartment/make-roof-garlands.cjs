// The garlands on the outside of the balcony's roof (Robb, Dec 31 2026: moved out of the office): the July 4th bunting and
// Thanksgiving's autumn leaves, as lit pictures for rooms/roof-garland.ts, one sheet per light. Hung against the sky: backlit.
//   node artifacts/apartment/make-roof-garlands.cjs      -> code/public/rooms/roof-bunting-<light>.webp, roof-leaves-<light>.webp
// Bunting sheet: 7 swags in cells of CW x CH, then the rosette (a cell R x R under the first). Leaves: 6 in front, 6 in shade behind.
const path = require('path'), fs = require('fs'), { execFileSync } = require('child_process');
const root = path.resolve(__dirname, '../..'), pub = root + '/code/public', { chromium } = require(root + '/code/node_modules/playwright');
const N = 7, SPAN = 1095 / N, DEPTH = 56, PAD = 6, CW = 170, CH = 80, R = 32, LEAF = 52, K = 2;   // (px of the living-w picture; drawn K times as large)
const CLOTH = {
  morning: 'brightness(.82) contrast(.88) saturate(.8)', afternoon: 'brightness(.8) contrast(.9) saturate(.86) sepia(.1)',
  evening: 'sepia(.8) saturate(2.1) hue-rotate(-24deg) brightness(.7) contrast(.95)', night: 'brightness(.46) saturate(1.05) sepia(.2) contrast(.95)',
  'dull-afternoon': 'brightness(.7) contrast(.86) saturate(.68)', 'dull-evening': 'sepia(.55) saturate(1.3) hue-rotate(-16deg) brightness(.52) contrast(.92)',
};
const LEAVES = {
  morning: 'saturate(1.05) brightness(.98)', afternoon: 'saturate(1.15) brightness(1)', evening: 'sepia(.35) saturate(1.7) hue-rotate(-12deg) brightness(.86)',
  night: 'sepia(.35) saturate(1.3) hue-rotate(-12deg) brightness(.38)', 'dull-afternoon': 'saturate(.62) brightness(.78)', 'dull-evening': 'sepia(.35) saturate(1.2) hue-rotate(-12deg) brightness(.55)',
};
const f = v => v.toFixed(2);
const curve = (x0, base, sag, back) => Array.from({ length: 29 }, (_, i) => { const u = back ? 1 - i / 28 : i / 28; return f(x0 + SPAN * u) + ',' + f(PAD + base + sag * Math.sin(Math.PI * u)); }).join(' L');
const band = (x0, a, b) => `M${curve(x0, ...a)} L${curve(x0, ...b, true)} Z`;
function swag(s) {
  const x0 = s * CW + (CW - SPAN) / 2, c0 = [0, 3], c1 = [5, DEPTH * .36], c2 = [9, DEPTH * .66], c3 = [13, DEPTH - 13 + 6];
  const all = band(x0, c0, c3); let folds = '', sheen = '', stars = '';
  for (let i = 1; i < 11; i++) {
    const u = (i + (Math.sin(i * 7.3 + s * 3.1) * .22)) / 11, xb = x0 + SPAN * u, yb = PAD + c3[0] + c3[1] * Math.sin(Math.PI * u), xg = u < .5 ? x0 + 3 : x0 + SPAN - 3, xm = xg + (xb - xg) * .25;
    const d = `<path d="M${f(xm)},${PAD + 3} Q${f((xm + xb) / 2)},${f(PAD + 6 + (yb - PAD) * .4)} ${f(xb)},${f(yb)}"/>`; i % 2 ? folds += d : sheen += d;
  }
  for (let k = 1; k < 9; k++) { const u = k / 9; stars += `<circle cx="${f(x0 + SPAN * u)}" cy="${f(PAD + 3 + c1[1] * .55 * Math.sin(Math.PI * u))}" r="1.35"/>`; }
  return `<clipPath id="k${s}"><path d="${all}"/></clipPath><g filter="url(#cloth)"><path fill="#1d3b8a" d="${band(x0, c0, c1)}"/><path fill="#ece8df" d="${band(x0, c1, c2)}"/><path fill="#b3202c" d="${band(x0, c2, c3)}"/>
  <g fill="#f3efe6" opacity=".9">${stars}</g><g clip-path="url(#k${s})"><g filter="url(#fold)" fill="none" stroke-linecap="round"><g stroke="#000" stroke-opacity=".34" stroke-width="5">${folds}</g><g stroke="#fff" stroke-opacity=".16" stroke-width="4">${sheen}</g></g></g><path d="${all}" fill="url(#shade)"/></g>`;
}
const rosette = () => { let p = ''; for (let i = 0; i < 20; i++) { const a = i / 20 * 6.2832, b = (i + 1) / 20 * 6.2832, q = (t, r) => f(r * Math.cos(t)) + ',' + f(r * Math.sin(t)); p += `<path d="M${q(a, 3)} L${q(a, 11)} L${q(b, 11)} L${q(b, 3)} Z" fill="${i % 2 ? '#000' : '#fff'}" fill-opacity="${i % 2 ? .28 : .1}"/>`; }
  return `<g transform="translate(${R / 2} ${CH + R / 2})" filter="url(#cloth)"><circle r="11" fill="#a81d28"/><circle r="7.4" fill="#e8e3d8"/><circle r="4" fill="#1d3b8a"/>${p}<circle r="11" fill="none" stroke="#000" stroke-opacity=".3"/></g>`; };
const defs = `<defs><linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".22"/><stop offset=".3" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient>
<filter id="fold" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="1.6"/></filter>
<filter id="cloth" x="-4%" y="-20%" width="108%" height="150%"><feTurbulence type="fractalNoise" baseFrequency=".06" numOctaves="2" seed="4" result="w"/><feDisplacementMap in="SourceGraphic" in2="w" scale="2.6" xChannelSelector="R" yChannelSelector="G" result="d"/>
<feTurbulence type="fractalNoise" baseFrequency=".9 .35" seed="9" result="v"/><feColorMatrix in="v" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -.6 .42" result="a"/><feComposite in="a" in2="d" operator="in" result="i"/><feBlend in="d" in2="i" mode="multiply" result="o"/><feGaussianBlur in="o" stdDeviation=".45"/></filter></defs>`;
const uri = n => 'data:image/webp;base64,' + fs.readFileSync(`${root}/artifacts/thanksgiving/leaves/${n}.webp`).toString('base64');
(async () => {
  const b = await chromium.launch(), tmp = fs.mkdtempSync(require('os').tmpdir() + '/garland-');
  const shot = async (name, w, h, svg, filter) => {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: K });
    await p.setContent(`<style>body{margin:0}svg{display:block;filter:${filter}}</style><svg width="${w}" height="${h}">${defs}${svg}</svg>`); await p.waitForTimeout(200);
    await p.screenshot({ path: `${tmp}/${name}.png`, omitBackground: true }); await p.close();
    execFileSync('/usr/bin/python3', ['-c', 'import sys;from PIL import Image;Image.open(sys.argv[1]).save(sys.argv[2],"webp",quality=88,method=6)', `${tmp}/${name}.png`, `${pub}/rooms/${name}.webp`]);
  };
  const names = ['maple-gold', 'maple-red', 'maple-brown', 'oak-red', 'oak-orange', 'oak-brown'];
  const leaves = names.map((n, i) => { const u = uri(n); return `<image href="${u}" x="${i * LEAF}" width="${LEAF}" height="${LEAF}"/><image href="${u}" x="${i * LEAF}" y="${LEAF}" width="${LEAF}" height="${LEAF}" style="filter:brightness(.66) saturate(.9)"/>`; }).join('');
  const swags = Array.from({ length: N }, (_, s) => swag(s)).join('') + rosette();
  await Promise.all(Object.keys(CLOTH).flatMap(t => [shot('roof-bunting-' + t, CW * N, CH + R, swags, CLOTH[t]), shot('roof-leaves-' + t, LEAF * 6, LEAF * 2, leaves, LEAVES[t])]));
  await b.close(); fs.rmSync(tmp, { recursive: true });
})();
