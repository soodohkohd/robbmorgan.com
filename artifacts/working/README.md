# Working

Pictures the scripts in `artifacts/` read and write on the way to what is served; the page itself never loads them.

- `palm-crowns-*`, `palm3a-*`, `palm3b-*`, `sky-plane/fronds-*`, `ocean/front.png`: what make-palm-atlas.cjs cuts the palms' sheets (`code/public/palms/`) from
- `sky/mask-*`: the sky masks; make-sky-cuts.py turns them into `code/public/sky/cut-*`
- `sky/cloud-*`: all the cloud pictures. The page uses only `cloud-w`, `-we` and `-wy` 8, 9 and 10 (copies in `code/public/sky/`)
