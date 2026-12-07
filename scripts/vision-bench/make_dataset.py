"""Composite BELLO's real garment cutouts onto photo-like backgrounds with exact ground-truth alpha.
Deterministic. Output: <out>/<id>.jpg (input photo) and <id>.gt.png (true alpha)."""
import sys, json, glob, random, math, os
import numpy as np
from PIL import Image, ImageFilter
root = sys.argv[1]; out = sys.argv[2]; os.makedirs(out, exist_ok=True)
W, H = 1200, 1600
rng = np.random.default_rng(7); random.seed(7)
def noise(scale, octaves=4, seed=0):
    g = np.random.default_rng(seed); acc = np.zeros((H, W))
    for o in range(octaves):
        s = max(2, int(scale / 2**o)); small = g.random((H // s + 2, W // s + 2))
        acc += np.array(Image.fromarray((small*255).astype(np.uint8)).resize((W + 2*s, H + 2*s), Image.BICUBIC))[s:s+H, s:s+W] / 255 / 2**o
    return acc / sum(1/2**o for o in range(octaves))
def bg(kind, seed):
    y, x = np.mgrid[0:H, 0:W] / max(W, H)
    if kind == 'studio':
        v = 238 - 30*((x-.45)**2 + (y-.4)**2); img = np.stack([v, v-2, v-6], -1)
    elif kind == 'wood':
        plank = (np.floor(x*W/190) % 3); grain = np.sin(y*H/9 + 6*noise(60, 3, seed)) * 8
        base = np.array([150, 104, 66]) + plank[..., None]*np.array([12, 8, 5])
        img = base + (grain + 25*(noise(120, 4, seed+1)-.5))[..., None]
        img[(np.abs((x*W) % 190) < 3)] *= .55
    elif kind == 'bedding':
        w = 20*np.sin(x*14 + 3*noise(300, 2, seed)*6) * np.sin(y*9 + 2*noise(260, 2, seed+2)*6)
        v = 222 + w + 6*(noise(8, 2, seed+3)-.5); img = np.stack([v, v, v+4], -1)
    elif kind == 'carpet':
        v = 120 + 70*(noise(3, 2, seed)-.5) + 25*(noise(90, 3, seed+1)-.5); img = np.stack([v, v-3, v-8], -1)
    elif kind == 'rug':
        stripes = (np.floor(x*W/70 + np.floor(y*H/70)) % 2)
        img = np.where(stripes[..., None] > 0, [196, 170, 132], [92, 72, 58]).astype(float) + 20*(noise(4, 2, seed)-.5)[..., None]
    elif kind == 'sofa':
        v = 48 + 18*(noise(5, 2, seed)-.5) + 20*(noise(200, 3, seed+1)-.5); img = np.stack([v, v+2, v+6], -1)
    elif kind == 'concrete':
        v = 150 + 50*(noise(40, 5, seed)-.5); img = np.stack([v, v, v-4], -1)
    elif kind == 'room':
        r = Image.open(f'{root}/public/media/editorial/room.webp').convert('RGB')
        r = r.resize((W, int(r.height*W/r.width)) if r.width/r.height < W/H else (int(r.width*H/r.height), H), Image.BICUBIC)
        r = r.crop((0, 0, W, H)).filter(ImageFilter.GaussianBlur(1.5)); img = np.array(r, float)
    light = 1 + .18*(x - .5) - .12*(y - .5)
    return np.clip(img * light[..., None], 0, 255)
garments = [f for f in sorted(glob.glob(f'{root}/public/media/stage/*.webp'))]
kinds = ['studio', 'wood', 'bedding', 'carpet', 'rug', 'sofa', 'concrete', 'room']
cases = []
light = {'shirt', 'merino', 'tank', 'skirt', 'pleats', 'dress'}; dark = {'trucker', 'jeans', 'bomber', 'blazer', 'trouser', 'loafer'}
for i, f in enumerate(garments):
    name = os.path.basename(f)[:-5]
    picks = [kinds[i % 8], kinds[(i*3 + 5) % 8]]
    if name in light: picks[1] = 'bedding'      # hard: white on white
    if name in dark: picks[1] = 'sofa'          # hard: dark on dark
    for k in dict.fromkeys(picks):
        cases.append((name, f, k))
meta = []
for n, (name, f, kind) in enumerate(cases):
    seed = n * 13 + 1
    g = Image.open(f).convert('RGBA'); s = random.uniform(.5, .78) * min(W / g.width, H / g.height)
    g = g.resize((max(1, int(g.width*s)), max(1, int(g.height*s))), Image.LANCZOS)
    if random.random() < .5: g = g.rotate(random.uniform(-9, 9), resample=Image.BICUBIC, expand=True)
    ox = random.randint(int(W*.06), max(int(W*.06), W - g.width - int(W*.06))); oy = random.randint(int(H*.05), max(int(H*.05), H - g.height - int(H*.05)))
    base = bg(kind, seed)
    alpha = np.zeros((H, W)); a = np.array(g)[..., 3] / 255
    ys, xs = slice(oy, oy + g.height), slice(ox, ox + g.width); alpha[ys, xs] = a[:H-oy, :W-ox]
    sh = np.array(Image.fromarray((alpha*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(22))) / 255
    sh = np.roll(np.roll(sh, 18, 0), 12, 1); base = base * (1 - .38*sh[..., None])
    fg = np.zeros((H, W, 3)); fg[ys, xs] = np.array(g)[..., :3][:H-oy, :W-ox]
    comp = fg*alpha[..., None] + base*(1-alpha[..., None])
    comp = comp + rng.normal(0, 3.2, comp.shape)
    im = Image.fromarray(np.clip(comp, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.6))
    cid = f'{n:02d}-{name}-{kind}'
    im.save(f'{out}/{cid}.jpg', quality=85); Image.fromarray((alpha*255).astype(np.uint8)).save(f'{out}/{cid}.gt.png')
    meta.append(dict(id=cid, garment=name, background=kind))
json.dump(meta, open(f'{out}/cases.json', 'w'), ensure_ascii=False, indent=0)
print(len(meta), 'cases', {k: sum(m['background'] == k for m in meta) for k in kinds})
