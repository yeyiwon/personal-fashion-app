"""Garment recognition and embedding candidates (STEP 05): MobileNetV2 (ImageNet, Apache-2.0) fp32 / int8
from github.com/onnx/models. On the cutout set (make_dataset.py, 42 photos) and the color set
(make_color_dataset.py, 53 photos), 21 garment types with known BELLO categories:
  - category: ImageNet top labels mapped to BELLO categories; low-confidence answers left for the person
  - embedding (pooled 1280-d): same garment across backgrounds (retrieval, duplicate AUC), and whether
    the same silhouette in a different color is mistaken for the same item (with and without a color gate)
The garment is cut out with the true mask and placed on white, as the app does after separation.
usage: python3 garment_models.py <models dir> <cutout cases> <color cases> <categories.json> <out.json>"""
import sys, json, time, glob, os, re
import numpy as np, onnx, onnxruntime as ort
from PIL import Image
mdir, cases, ccases, catfile, outfile = sys.argv[1:6]
cats = json.load(open(catfile)); labels = open(os.path.join(mdir, 'imagenet_classes.txt')).read().splitlines()
# ImageNet labels that name a garment, by BELLO category
MAP = [('원피스', r'\b(gown|abaya|kimono|sarong|overskirt)\b'), ('아우터', r'\b(trench coat|fur coat|suit|lab coat|poncho|cardigan|bulletproof vest)\b'),
       ('상의', r'\b(jersey|sweatshirt|cardigan|polo shirt|brassiere|vestment|cloak|pajama)\b'), ('하의', r'\b(jean|miniskirt|hoopskirt|swimming trunks|sarong)\b'),
       ('신발', r'\b(loafer|running shoe|sandal|clog|cowboy boot|Loafer|shoe)\b'), ('가방', r'\b(purse|mailbag|backpack|wallet|plastic bag|shopping basket)\b'),
       ('기타', r'\b(necklace|chain|bolo tie|stole|bow tie|sunglass|cowboy hat|sombrero|bonnet|buckle|bracelet|ring)\b')]
def category_of(label):
    for c, rx in MAP:
        if re.search(rx, label, re.I): return c
    return None
def with_pool(path):
    m = onnx.load(path)
    node = next(n for n in m.graph.node if n.op_type in ('GlobalAveragePool', 'ReduceMean', 'QLinearGlobalAveragePool'))
    pool = node.output[0]
    if node.op_type.startswith('QLinear'):  # int8 graph: dequantize the pooled tensor with its own scale and zero point
        m.graph.node.append(onnx.helper.make_node('DequantizeLinear', [pool, node.input[3], node.input[4]], ['pooled_float']))
        pool = 'pooled_float'
    m.graph.output.append(onnx.helper.make_tensor_value_info(pool, onnx.TensorProto.FLOAT, None))
    return m.SerializeToString(), pool
def prep(img_path, gt_path):
    im = np.array(Image.open(img_path).convert('RGB'), np.float32); a = np.array(Image.open(gt_path), np.float32) / 255
    ys, xs = np.where(a > .5); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    comp = im * a[..., None] + 255 * (1 - a[..., None]); crop = comp[y0:y1, x0:x1]
    h, w = crop.shape[:2]; s = max(h, w); pad = np.full((s, s, 3), 255, np.float32); pad[(s - h) // 2:(s - h) // 2 + h, (s - w) // 2:(s - w) // 2 + w] = crop
    x = np.array(Image.fromarray(pad.astype(np.uint8)).resize((224, 224), Image.BILINEAR), np.float32) / 255
    return ((x - (.485, .456, .406)) / (.229, .224, .225)).transpose(2, 0, 1)[None].astype(np.float32)
items = []
for d in (cases, ccases):
    for f in sorted(glob.glob(os.path.join(d, '*.jpg'))):
        cid = os.path.basename(f)[:-4]; g = cid.split('-')[1]
        meta = json.load(open(os.path.join(d, 'colors.json'))) if d == ccases else None
        color = next((m['palette'][0]['name'] for m in meta if m['id'] == cid), None) if meta else None
        items.append(dict(id=cid, garment=g, category=cats[g]['category'], set='cutout' if d == cases else 'color', color=color, x=prep(f, f[:-4] + '.gt.png')))
report = {}
for variant in ('mobilenetv2-12.onnx', 'mobilenetv2-12-int8.onnx'):
    path = os.path.join(mdir, variant); data, pool = with_pool(path)
    so = ort.SessionOptions(); so.intra_op_num_threads = 1
    t = time.time(); s = ort.InferenceSession(data, so, providers=['CPUExecutionProvider']); load = time.time() - t
    times, preds, embs = [], [], []
    for it in items:
        t = time.time(); logits, emb = s.run(['output', pool], {s.get_inputs()[0].name: it['x']}); times.append((time.time() - t) * 1000)
        p = np.exp(logits[0] - logits[0].max()); p /= p.sum(); top = np.argsort(-p)[:10]
        score = {}
        for i in top:
            c = category_of(labels[i])
            if c: score[c] = score.get(c, 0) + float(p[i])
        best = max(score.items(), key=lambda kv: kv[1]) if score else (None, 0.0)
        preds.append(dict(id=it['id'], truth=it['category'], pred=best[0], conf=round(best[1], 3), top=[labels[i] for i in top[:3]]))
        e = emb.reshape(-1); embs.append(e / max(np.linalg.norm(e), 1e-6))
    E = np.stack(embs)
    def cat_stats(th):
        confident = [r for r in preds if r['pred'] and r['conf'] >= th]
        return dict(threshold=th, coverage=round(len(confident) / len(preds), 3), accuracyWhenAnswered=round(sum(r['pred'] == r['truth'] for r in confident) / max(len(confident), 1), 3),
                    wrongAnswered=sum(r['pred'] != r['truth'] for r in confident))
    # same garment across backgrounds (cutout set): retrieval and duplicate separation
    idx = [i for i, it in enumerate(items) if it['set'] == 'cutout']; S = E[idx] @ E[idx].T
    g = [items[i]['garment'] for i in idx]; r1 = 0; pos, neg = [], []
    for a in range(len(idx)):
        order = [b for b in np.argsort(-S[a]) if b != a]; r1 += g[order[0]] == g[a]
        for b in range(a + 1, len(idx)): (pos if g[a] == g[b] else neg).append(float(S[a, b]))
    auc = float(np.mean([[p > n for n in neg] for p in pos])) if pos else None
    th = min(pos) if pos else 1.0  # lowest threshold that keeps every true pair
    # same silhouette, different color (color set): looks alike, is not the same item
    cidx = [i for i, it in enumerate(items) if it['set'] == 'color' and it['color']]
    lookalike = [(a, b) for k, a in enumerate(cidx) for b in cidx[k + 1:] if items[a]['garment'] == items[b]['garment'] and items[a]['color'] != items[b]['color']]
    above = [float(E[a] @ E[b]) for a, b in lookalike]
    report[variant] = dict(bytes=os.path.getsize(path), loadS=round(load, 2), medianMs=round(float(np.median(times)), 1),
        category=[cat_stats(t) for t in (0.0, 0.25, 0.4, 0.6)], categoryMistakes=[r for r in preds if r['pred'] and r['pred'] != r['truth'] and r['conf'] >= 0.4][:12],
        retrieval=dict(queries=len(idx), recallAt1=round(r1 / len(idx), 3)),
        duplicates=dict(positives=len(pos), negatives=len(neg), auc=round(auc, 4) if auc is not None else None, thresholdKeepingAllTrue=round(th, 3),
                        falseAtThatThreshold=sum(n >= th for n in neg)),
        lookalikes=dict(pairs=len(lookalike), medianSimilarity=round(float(np.median(above)), 3) if above else None,
                        aboveDuplicateThreshold=sum(x >= th for x in above)))
    print(variant, json.dumps({k: v for k, v in report[variant].items() if k != 'categoryMistakes'}, ensure_ascii=False))
json.dump(report, open(outfile, 'w'), ensure_ascii=False, indent=1)
