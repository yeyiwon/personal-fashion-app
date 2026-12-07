"""Raw subject-mask quality of candidate models (rembg preprocessing). usage: candidates.py MODEL CASES_DIR MODELS_DIR"""
import json, sys, time, numpy as np, onnxruntime as ort
from PIL import Image
C = sys.argv[2] if len(sys.argv) > 2 else 'cases'; ids = [m['id'] for m in json.load(open(C + '/cases.json'))]
SPECS = {
  'u2netp': ('u2netp.onnx', 320, (.485, .456, .406), (.229, .224, .225), False),
  'u2netp@256': ('u2netp-dyn.onnx', 256, (.485, .456, .406), (.229, .224, .225), False),
  'u2netp@384': ('u2netp-dyn.onnx', 384, (.485, .456, .406), (.229, .224, .225), False),
  'u2netp-fp16': ('u2netp-fp16.onnx', 320, (.485, .456, .406), (.229, .224, .225), False),
  'u2netp-int8-dynamic': ('u2netp-int8-dynamic.onnx', 320, (.485, .456, .406), (.229, .224, .225), False),
  'u2netp-int8-dynamic-pc': ('u2netp-int8-dynamic-pc.onnx', 320, (.485, .456, .406), (.229, .224, .225), False),
  'u2netp-int8-static': ('u2netp-int8-static.onnx', 320, (.485, .456, .406), (.229, .224, .225), False),
  'silueta': ('silueta.onnx', 320, (.485, .456, .406), (.229, .224, .225), False),
  'isnet-general': ('isnet-general-use.onnx', 1024, (.5, .5, .5), (1, 1, 1), False),
  'isnet-int8': ('isnet-int8.onnx', 1024, (.5, .5, .5), (1, 1, 1), False),
  'birefnet-lite': ('BiRefNet-general-bb_swin_v1_tiny-epoch_232.onnx', 1024, (.485, .456, .406), (.229, .224, .225), True),
}
name = sys.argv[1]; f, size, mean, sd, sig = SPECS[name]
so = ort.SessionOptions(); so.intra_op_num_threads = 1; so.inter_op_num_threads = 1
t = time.time(); s = ort.InferenceSession((sys.argv[3] if len(sys.argv) > 3 else 'models') + '/' + f, so, providers=['CPUExecutionProvider']); load = time.time() - t
rows = []
for cid in ids:
    im = Image.open(f'{C}/{cid}.jpg').convert('RGB'); gt = np.array(Image.open(f'{C}/{cid}.gt.png')) > 127
    x = np.array(im.resize((size, size), Image.LANCZOS), np.float32); x /= max(x.max(), 1e-6)
    x = ((x - mean) / sd).transpose(2, 0, 1)[None].astype(np.float32)
    t = time.time(); out = s.run(None, {s.get_inputs()[0].name: x})[0][0, 0]; ms = (time.time() - t) * 1000
    if sig: out = 1 / (1 + np.exp(-out))
    out = (out - out.min()) / max(out.max() - out.min(), 1e-6)
    m = np.array(Image.fromarray((out * 255).astype(np.uint8)).resize(gt.shape[::-1], Image.BILINEAR)) > 127
    iou = (m & gt).sum() / max((m | gt).sum(), 1); rows.append(dict(id=cid, iou=round(float(iou), 4), ms=round(ms)))
    print(name, cid, rows[-1]['iou'], rows[-1]['ms'], flush=True)
ious = [r['iou'] for r in rows]
json.dump(dict(model=name, loadS=round(load, 1), meanIou=round(float(np.mean(ious)), 4), under90=sum(i < .9 for i in ious), worst=min(ious),
  medianMs=float(np.median([r['ms'] for r in rows])), rows=rows), open(f'cand-{name}.json', 'w'), indent=1)
print('DONE', name, np.mean(ious))
