"""Reproducible quantization of U2NETP (STEP 05). Produces fp16, int8 dynamic and int8 static (QDQ)
variants from the pinned fp32 model, then scores each with candidates.py's preprocessing on a cases folder.
Calibration for static int8 uses the color dataset (make_color_dataset.py), never the scored cases.
usage: python3 quantize.py <public/matting dir> <calibration cases dir> <out dir>"""
import sys, os, glob, json, hashlib
import numpy as np, onnx
from PIL import Image
from onnxruntime.quantization import quantize_dynamic, quantize_static, QuantType, QuantFormat, CalibrationDataReader
from onnxruntime.quantization.shape_inference import quant_pre_process
from onnxconverter_common import float16
src_dir, calib_dir, out = sys.argv[1], sys.argv[2], sys.argv[3]; os.makedirs(out, exist_ok=True)
fp32 = os.path.join(src_dir, 'u2netp.onnx')
assert hashlib.sha256(open(fp32, 'rb').read()).hexdigest() == '309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8', 'unexpected base model'
# Per-channel QDQ needs opset 13; the published model is opset 11.
from onnx import version_converter
op13 = os.path.join(out, 'u2netp-op13.onnx'); onnx.save(version_converter.convert_version(onnx.load(fp32), 13), op13)
pre = os.path.join(out, 'u2netp-pre.onnx'); quant_pre_process(op13, pre)
# fp16 weights and activations, fp32 inputs/outputs so callers do not change
onnx.save(float16.convert_float_to_float16(onnx.load(fp32), keep_io_types=True), os.path.join(out, 'u2netp-fp16.onnx'))
# int8 dynamic: weights int8, activations quantized at run time
quantize_dynamic(pre, os.path.join(out, 'u2netp-int8-dynamic.onnx'), weight_type=QuantType.QUInt8, op_types_to_quantize=['Conv'])
quantize_dynamic(pre, os.path.join(out, 'u2netp-int8-dynamic-pc.onnx'), weight_type=QuantType.QInt8, per_channel=True, op_types_to_quantize=['Conv'])
# int8 static QDQ with calibration on photos the benchmark never scores
class Reader(CalibrationDataReader):
    def __init__(self, files, name):
        self.it = iter(files); self.name = name
    def get_next(self):
        f = next(self.it, None)
        if f is None: return None
        x = np.array(Image.open(f).convert('RGB').resize((320, 320), Image.LANCZOS), np.float32); x /= max(x.max(), 1e-6)
        x = ((x - (.485, .456, .406)) / (.229, .224, .225)).transpose(2, 0, 1)[None].astype(np.float32)
        return {self.name: x}
name = onnx.load(fp32).graph.input[0].name
calib = sorted(glob.glob(os.path.join(calib_dir, '*.jpg')))[:32]
quantize_static(pre, os.path.join(out, 'u2netp-int8-static.onnx'), Reader(calib, name), quant_format=QuantFormat.QDQ,
                activation_type=QuantType.QUInt8, weight_type=QuantType.QInt8, per_channel=True)
info = {}
for f in sorted(glob.glob(os.path.join(out, 'u2netp-*.onnx'))):
    if f.endswith(('-pre.onnx', '-op13.onnx')): continue
    b = open(f, 'rb').read(); info[os.path.basename(f)] = dict(bytes=len(b), sha256=hashlib.sha256(b).hexdigest())
b = open(fp32, 'rb').read(); info['u2netp.onnx'] = dict(bytes=len(b), sha256=hashlib.sha256(b).hexdigest())
json.dump(info, open(os.path.join(out, 'variants.json'), 'w'), indent=1); print(json.dumps(info, indent=1))
