"""Color ground truth for BELLO's color analysis (STEP 05).
Real garment silhouettes and fold shading from public/media/stage, re-dyed with known fabric colors
(standard named colors, not BELLO's own swatches), including vivid green/blue, white/black, two-color
stripes, color blocks, checks and small prints. Composited on the vision-bench backgrounds with
shadows, light gradients and, for a third of the cases, a warm or cool white-balance cast.
Ground truth: the intrinsic fabric color(s) before lighting and their area ratios inside the garment.
Deterministic. Output: <out>/<id>.jpg, <id>.gt.png (alpha) and colors.json.
usage: python3 make_color_dataset.py <repo> <out>"""
import sys, json, glob, os, random
import numpy as np
from PIL import Image, ImageFilter
root, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True)
# Same backgrounds as the cutout benchmark: load only the definitions from make_dataset.py.
_src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'make_dataset.py')).read()
_defs = {'np': np, 'Image': Image, 'ImageFilter': ImageFilter, 'root': root, 'random': random, 'math': __import__('math')}
exec(_src[_src.index('W, H ='):_src.index('garments =')], _defs)
bg, W, H = _defs['bg'], _defs['W'], _defs['H']
rng = np.random.default_rng(11); random.seed(11)

# Reference colors with the color family a stylist would name them by. Hex values are common
# published values for these color names (CSS / fashion color references), not BELLO swatches.
SOLIDS = [
    ('kelly green', '#4cbb17', '그린'), ('emerald', '#009b77', '그린'), ('forest green', '#228b22', '그린'),
    ('bright green', '#00c040', '그린'), ('olive', '#6b6b2a', '그린'), ('sage', '#9caf88', '그린'), ('mint', '#98e0b8', '그린'),
    ('cobalt blue', '#0047ab', '블루'), ('royal blue', '#4169e1', '블루'), ('sky blue', '#87ceeb', '블루'),
    ('navy', '#1f2a44', '블루'), ('denim', '#4a6a8a', '블루'), ('electric blue', '#1e5cff', '블루'), ('teal', '#007c80', '블루'),
    ('red', '#c8102e', '레드'), ('burgundy', '#7a1f35', '레드'), ('hot pink', '#e0457b', '핑크'), ('blush', '#e8c3c8', '핑크'),
    ('orange', '#ff7a1a', '오렌지'), ('rust', '#b7410e', '오렌지'), ('mustard', '#d4a017', '옐로'), ('lemon', '#f4e04d', '옐로'),
    ('purple', '#6a2c91', '퍼플'), ('lilac', '#c8a2c8', '퍼플'),
    ('camel', '#c19a6b', '브라운'), ('chocolate', '#5a3825', '브라운'),
    ('beige', '#d9c7a7', '뉴트럴'), ('ivory', '#f3eddc', '뉴트럴'),
    ('white', '#f6f6f4', '무채색'), ('black', '#1b1b1d', '무채색'), ('charcoal', '#3e4044', '무채색'), ('mid grey', '#8a8b8e', '무채색'),
]
PAIRS = [  # (pattern, color A index, color B index)
    ('stripes', 'white', 'navy'), ('stripes', 'red', 'white'), ('stripes', 'kelly green', 'ivory'),
    ('block', 'cobalt blue', 'white'), ('block', 'black', 'camel'), ('block', 'emerald', 'navy'),
    ('check', 'red', 'black'), ('check', 'beige', 'chocolate'), ('print', 'black', 'lemon'), ('print', 'ivory', 'royal blue'),
]
byname = {n: (h, f) for n, h, f in SOLIDS}
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
gam = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - .055)
def rgb(h): return np.array([int(h[i:i+2], 16) for i in (1, 3, 5)], float) / 255

garments = sorted(glob.glob(f'{root}/public/media/stage/*.webp'))
kinds = ['studio', 'wood', 'bedding', 'carpet', 'rug', 'sofa', 'concrete', 'room']
cases, meta = [], []
for i, f in enumerate(garments):  # every garment gets two solids, half also a pattern
    cases.append((f, 'solid', SOLIDS[(i * 5) % len(SOLIDS)][0], None))
    cases.append((f, 'solid', SOLIDS[(i * 5 + 17) % len(SOLIDS)][0], None))
    if i % 2 == 0: p = PAIRS[(i // 2) % len(PAIRS)]; cases.append((f, p[0], p[1], p[2]))
for n, (f, pattern, a, b) in enumerate(cases):
    name = os.path.basename(f)[:-5]; seed = 900 + n * 7
    g = Image.open(f).convert('RGBA'); s = random.uniform(.5, .76) * min(W / g.width, H / g.height)
    g = g.resize((max(1, int(g.width * s)), max(1, int(g.height * s))), Image.LANCZOS)
    arr = np.array(g, float) / 255; alpha_g = arr[..., 3]
    # Fold shading from the original garment's luminance, normalized around its median.
    L = (.2126 * lin(arr[..., 0]) + .7152 * lin(arr[..., 1]) + .0722 * lin(arr[..., 2]))
    med = np.median(L[alpha_g > .5]) if (alpha_g > .5).any() else .5
    shade = np.clip(L / max(med, 1e-3), .55, 1.25) ** .8
    hh, ww = alpha_g.shape; yy, xx = np.mgrid[0:hh, 0:ww]
    if pattern == 'solid': region = np.zeros((hh, ww), bool)
    elif pattern == 'stripes': region = ((yy // max(6, hh // 22)) % 2) == 1
    elif pattern == 'block': region = yy > hh * .52
    elif pattern == 'check': region = (((yy // max(8, hh // 14)) + (xx // max(8, ww // 10))) % 2) == 1
    else: region = rng.random((hh // 9 + 1, ww // 9 + 1))[yy // 9, xx // 9] < .1  # small print, ~10%
    ca, cb = lin(rgb(byname[a][0])), lin(rgb(byname[b][0])) if b else None
    fabric = np.where(region[..., None], cb if b is not None else ca, ca) * shade[..., None]
    inside = alpha_g > .5
    ratio_b = float(region[inside].mean()) if b else 0.0
    # place on a background
    base = bg(kinds[(n * 3 + i) % 8] if False else kinds[n % 8], seed) / 255
    base = lin(base)
    alpha = np.zeros((H, W)); fg = np.zeros((H, W, 3))
    ox = random.randint(int(W * .06), max(int(W * .06), W - ww - int(W * .06))); oy = random.randint(int(H * .05), max(int(H * .05), H - hh - int(H * .05)))
    alpha[oy:oy + hh, ox:ox + ww] = alpha_g[:H - oy, :W - ox]; fg[oy:oy + hh, ox:ox + ww] = fabric[:H - oy, :W - ox]
    sh = np.array(Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(22))) / 255
    base = base * (1 - .35 * np.roll(np.roll(sh, 18, 0), 12, 1))[..., None]
    comp = fg * alpha[..., None] + base * (1 - alpha[..., None])
    y, x = np.mgrid[0:H, 0:W] / max(W, H)
    comp = comp * (1 + .16 * (x - .5) - .12 * (y - .5))[..., None]
    cast = ['none', 'warm', 'cool'][n % 3]
    if cast == 'warm': comp = comp * np.array([1.08, 1.0, .84])
    if cast == 'cool': comp = comp * np.array([.9, .98, 1.1])
    img = np.clip(gam(np.clip(comp, 0, 1)) * 255 + rng.normal(0, 3, comp.shape), 0, 255).astype(np.uint8)
    cid = f'{n:02d}-{name}-{pattern}-{a.replace(" ", "_")}' + (f'-{b.replace(" ", "_")}' if b else '')
    Image.fromarray(img).filter(ImageFilter.GaussianBlur(.5)).save(f'{out}/{cid}.jpg', quality=86)
    Image.fromarray((alpha * 255).astype(np.uint8)).save(f'{out}/{cid}.gt.png')
    palette = [dict(name=a, hex=byname[a][0], family=byname[a][1], ratio=round(1 - ratio_b, 3))]
    if b: palette.append(dict(name=b, hex=byname[b][0], family=byname[b][1], ratio=round(ratio_b, 3)))
    palette.sort(key=lambda p: -p['ratio'])
    meta.append(dict(id=cid, garment=name, pattern=pattern, cast=cast, background=kinds[n % 8], palette=palette))
json.dump(meta, open(f'{out}/colors.json', 'w'), ensure_ascii=False, indent=0)
json.dump([dict(id=m['id']) for m in meta], open(f'{out}/cases.json', 'w'))
print(len(meta), 'cases', {p: sum(m['pattern'] == p for m in meta) for p in ['solid', 'stripes', 'block', 'check', 'print']},
      'casts', {c: sum(m['cast'] == c for m in meta) for c in ['none', 'warm', 'cool']})
