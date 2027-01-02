#!/usr/bin/env node
/* THE DESK'S PALMS, CUT ONCE (landing/palms.ts says why): every branch and trunk piece as its own small picture, one sheet per time of day.
 *   node artifacts/make-palm-atlas.cjs      -> code/public/palms/<time>.webp, code/src/app/landing/palm-atlas.data.ts
 * The browser cuts them, with the masks the page itself used to lay over them live: the branch's wedge, the fronds, the crown's outline (DEFS), the trunk's own bark
 * (ocean/front.png; the uncut pictures are in artifacts/working/). Drawn at SCALE x scene px, cropped to what is there (the same crop at all four times: they dissolve into one another), packed by make-palm-atlas.py. */
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), CODE = ROOT + '/code', PUB = CODE + '/public', WORK = __dirname + '/working', OUT = __dirname + '/apartment/renders/palm-pieces', SCALE = 2, TIMES = ['morning', 'afternoon', 'evening', 'night'];
const { chromium } = require(CODE + '/node_modules/playwright'), esbuild = require(CODE + '/node_modules/esbuild');
const DEFS = `<svg width="0" height="0" style="position:absolute"><defs>
        <filter id="palm1-feather" primitiveUnits="objectBoundingBox"
                x="-25%" y="-25%" width="150%" height="150%">
          <feGaussianBlur stdDeviation="0.018 0.018" />
        </filter>
        <filter id="palm2-feather" primitiveUnits="objectBoundingBox"
                x="-25%" y="-25%" width="150%" height="150%">
          <feGaussianBlur stdDeviation="0.020 0.018" />
        </filter>
        <filter id="palm3a-feather" primitiveUnits="objectBoundingBox"
                x="-35%" y="-25%" width="170%" height="150%">
          <feGaussianBlur stdDeviation="0.042 0.021" />
        </filter>
        <filter id="palm3b-feather" primitiveUnits="objectBoundingBox"
                x="-45%" y="-25%" width="190%" height="150%">
          <feGaussianBlur stdDeviation="0.042 0.024" />
        </filter>

        <!-- The crowns stop a few px ABOVE the foot of their box, so the feather
             is complete there: cut off by the box, the skirt ended in a flat
             shelf beside the trunk whenever the crown leaned. (The plate script
             keeps the old, lower outline: it still erases down to the foot.) -->
        <mask id="palm1-mask" maskContentUnits="objectBoundingBox">
          <polygon filter="url(#palm1-feather)" fill="#fff"
            points="0.23,0 0.79,0.006 0.93,0.101 0.97,0.223 1,0.413 0.98,0.542 0.95,0.642 0.9,0.777 0.77,0.888 0.65,0.93 0.53,0.962 0.43,0.958 0.34,0.92 0.325,0.82 0.325,0.665 0.21,0.635 0.09,0.625 0,0.60 0.02,0.425 0.09,0.179" />
        </mask>
        <mask id="palm2-mask" maskContentUnits="objectBoundingBox">
          <polygon filter="url(#palm2-feather)" fill="#fff"
            points="0.522,0 0.722,0.044 0.867,0.122 0.967,0.254 1,0.414 0.978,0.525 0.933,0.624 0.867,0.768 0.744,0.873 0.622,0.94 0.522,0.964 0.389,0.955 0.278,0.91 0.156,0.845 0.056,0.713 0.022,0.552 0,0.414 0.067,0.254 0.244,0.061" />
        </mask>
        <!-- 3a / 3b: the edge that lies UNDER the window post runs well past the
             box, so the feather never thins it there (it showed as a pale line
             beside the post when the crown swung away from it) -->
        <mask id="palm3a-mask" maskContentUnits="objectBoundingBox">
          <polygon filter="url(#palm3a-feather)" fill="#fff"
            points="1.3,0 1.3,0.962 0.53,0.925 0.299,0.851 0.138,0.721 0.023,0.578 0.184,0.396 0.0,0.351 0.254,0.286 0.208,0.182 0.484,0.11 0.484,0.11 0.783,0" />
        </mask>
        <mask id="palm3b-mask" maskContentUnits="objectBoundingBox">
          <polygon filter="url(#palm3b-feather)" fill="#fff"
            points="-0.4,-0.3 1.4,-0.3 1.4,1.3 -0.4,1.3" />
        </mask>
</defs></svg>`;
(async () => {
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  esbuild.buildSync({ entryPoints: [CODE + '/src/app/landing/palms.ts'], bundle: true, platform: 'node', format: 'cjs', outfile: OUT + '/palms.cjs', external: ['@angular/core'], logLevel: 'error' });
  const { PALM_CROWNS, PALM_BRANCHES, PALM_TRUNKS, TRUNKS_BUILT } = require(OUT + '/palms.cjs'), px = v => v.toFixed(3) + 'px', cq = s => s.replace(/(-?[\d.]+)cqw/g, (_, v) => px(v * 16.7));
  const one = (name, i, box, html) => ({ name: `${name}.${i}`, box, html });
  const pieces = t => {
    const out = [];
    const crown = (name, key, wedge, inner, outer) => PALM_BRANCHES[key].forEach((b, i) => { const [x, y, w, h] = PALM_CROWNS[key].box; out.push(one(name, i, [x, y, w, h],
      `<div style="position:absolute;left:${px(x)};top:${px(y)};width:${px(w)};height:${px(h)};${outer}"><i style="position:absolute;inset:0;background-repeat:no-repeat;${inner(b[wedge], x, y)}"></i></div>`)); });
    const m = (list, o = '') => `-webkit-mask:${list};mask:${list};${o}`, own = (u, x, y) => `url(${u}) ${px(-x)} ${px(-y)} / 1670px auto no-repeat`, whole = g => `${g} 0 0 / 100% 100% no-repeat`, both = '-webkit-mask-composite:source-in;mask-composite:intersect;';
    const full = u => `background-image:url(${u});background-size:100% 100%;`;
    for (const k of ['1', '2']) crown('cover-' + k, k, 'soft', (g, x, y) => `background:${own(`/palm-crowns-${t}.webp`, x, y)};` + m(whole(g)), m(`url(#palm${k}-mask)`));
    crown('base-3a', '3a', 'clip', g => full(`/palm3a-${t}.webp`) + m(whole(g)), m('url(#palm3a-mask)'));
    crown('cover-3a', '3a', 'soft', (g, x, y) => full(`/palm3a-${t}.webp`) + m(`${own(`/sky-plane/fronds-${t}.png`, x, y)}, ${whole(g)}`, both), m('url(#palm3a-mask)'));
    for (const [n, w] of [['base-3b', 'clip'], ['cover-3b', 'soft']]) crown(n, '3b', w, g => full(`/palm3b-${t}.webp`) + m(`${whole(g)}, ${whole('linear-gradient(to right, transparent, #000 14%)')}`, both), m('url(#palm3b-mask)'));
    const poly = { 4: '56.5% 0.0%, 82.6% 7.6%, 100.0% 31.6%, 100.0% 57.0%, 95.7% 81.0%, 73.9% 100.0%, 54.3% 98.7%, 34.8% 96.2%, 10.9% 81.0%, 0.0% 53.2%, 4.3% 24.1%, 28.3% 1.3%', 5: '50.0% 0.0%, 80.0% 9.8%, 96.7% 31.1%, 100.0% 63.9%, 80.0% 78.7%, 56.7% 100.0%, 26.7% 98.4%, 3.3% 80.3%, 0.0% 54.1%, 6.7% 16.4%' };
    for (const k of ['4', '5']) { const [x, y] = PALM_CROWNS[k].box; crown('base-' + k, k, 'clip', g => `background:${own(`/desk-palms-${t}.webp`, x, y)};` + m(whole(g)), m(own('/ocean/front.png', x, y)) + `clip-path:polygon(${poly[k]});`); }
    let n = 0; for (const p of Object.keys(PALM_TRUNKS)) for (const s of TRUNKS_BUILT[p].segs) {
      const [x, y, w, h] = s.box.map(v => parseFloat(v) * 16.7), bg = cq(s.bg);
      for (const [name, clip] of [['trunks', s.clip], ['sil-trunks', s.silClip]]) out.push(one(name, n, [x, y, w, h], `<i style="position:absolute;left:${px(x)};top:${px(y)};width:${px(w)};height:${px(h)};background:url(/desk-palms-${t}.webp) ${bg} / 1670px auto no-repeat;${m(`url(/ocean/front.png) ${bg} / 1670px auto no-repeat`)}clip-path:${clip}"></i>`));
      n++;
    }
    return out;
  };
  const b = await chromium.launch(), type = { '.webp': 'image/webp', '.png': 'image/png' }, where = [];
  await Promise.all(TIMES.map(async t => {
    const p = await b.newPage({ viewport: { width: 1670, height: 500 }, deviceScaleFactor: SCALE });
    await p.route('**/*', r => { const u = new URL(r.request().url()).pathname; return u === '/' ? r.fulfill({ contentType: 'text/html', body: `<!doctype html><body style="margin:0;background:transparent">${DEFS}<div id="a"></div>` }) : r.fulfill({ contentType: type[path.extname(u)], body: fs.readFileSync(fs.existsSync(WORK + u) ? WORK + u : PUB + u) }); });
    await p.goto('http://palms.local/');
    for (const { name, box: [x, y, w, h], html } of pieces(t)) {
      // (one px clear all round: what is cut off here would be a straight edge when it turns)
      const x0 = Math.max(0, Math.floor(x) - 1), y0 = Math.max(0, Math.floor(y) - 1), clip = { x: x0, y: y0, width: Math.ceil(x + w) + 1 - x0, height: Math.ceil(y + h) + 1 - y0 };
      await p.evaluate(async h => { const a = document.getElementById('a'); a.innerHTML = h; const urls = [...h.matchAll(/url\((\/[^)]+)\)/g)].map(m => m[1]); await Promise.all([...new Set(urls)].map(u => { const i = new Image(); i.src = u; return i.decode(); })); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }, html);
      await p.screenshot({ path: `${OUT}/${name}.${t}.png`, clip, omitBackground: true }); if (t === 'morning') where.push([name, clip.x, clip.y]);
    }
  }));
  await b.close(); fs.writeFileSync(OUT + '/where.json', JSON.stringify(where));
  execFileSync('/usr/bin/python3', [__dirname + '/make-palm-atlas.py', OUT, String(SCALE)], { stdio: 'inherit' });
})();
