// Model Registry (STEP 05). Every model BELLO can run, with version, files, integrity, size,
// backends that were measured to work, quantization, license and the decision behind it.
// Candidates that were evaluated and not adopted stay listed with the reason, so the next person
// does not re-run the same experiment blind. Numbers: docs/ai/on-device-vision.md.
export type Backend = 'wasm-simd' | 'wasm' | 'webgpu' | 'apple-vision' | 'mac-local' | 'external';
export type Task = 'subject-mask' | 'garment-category' | 'garment-embedding' | 'ocr';
export interface ModelFile { url: string; bytes: number; sha256: string }
export interface ModelEntry {
  id: string;
  task: Task;
  version: string;
  /** adopted: shipped and used; candidate: measured, waiting for a condition; rejected: measured, not used */
  status: 'adopted' | 'candidate' | 'rejected';
  files: ModelFile[];
  /** backends this model was measured to run correctly on */
  backends: Backend[];
  quantization: 'fp32' | 'fp16' | 'int8' | 'int4' | 'n/a';
  inputSize?: number;
  license: string;
  source: string;
  decision: string;
}

/** Runtime files shared by the ONNX models (onnxruntime-web 1.17.3, MIT). */
export const ORT_RUNTIME: ModelFile[] = [
  { url: '/matting/ort.wasm.min.js', bytes: 145070, sha256: 'pinned in scripts/prepare-matting.mjs' },
  { url: '/matting/ort-wasm-simd.wasm', bytes: 10551547, sha256: '6783fcd6647ce1b426a527c31412a9c40894552faa609e9c931b3239a3438071' },
  { url: '/matting/ort-wasm.wasm', bytes: 9726745, sha256: '969afd00c79afead28a90b6acd01bd64abe4b5ac8bc9650c3dee3aefc6e0cea6' },
];

export const MODELS: ModelEntry[] = [
  {
    id: 'u2netp', task: 'subject-mask', version: 'rembg-v0.0.0', status: 'adopted',
    files: [{ url: '/matting/u2netp.onnx', bytes: 4574861, sha256: '309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8' }],
    backends: ['wasm-simd', 'wasm'], quantization: 'fp32', inputSize: 320, license: 'Apache-2.0 (U-2-Net)', source: 'github.com/danielgatis/rembg releases',
    decision: '42장 합성 세트 평균 IoU 0.955(모델 우선 + 휴리스틱 교차 확인). 4.4MB로 모바일 웹에 맞는 유일한 후보.',
  },
  { id: 'isnet-general', task: 'subject-mask', version: 'rembg-v0.0.0', status: 'rejected', files: [], backends: ['wasm'], quantization: 'fp32', inputSize: 1024,
    license: 'Apache-2.0', source: 'rembg releases', decision: 'IoU 0.987로 가장 좋지만 179MB·6배 느림. int8(46MB)은 0.952로 이득이 사라짐.' },
  { id: 'birefnet-lite', task: 'subject-mask', version: 'rembg', status: 'rejected', files: [], backends: [], quantization: 'fp32', inputSize: 1024,
    license: 'MIT', source: 'rembg releases', decision: '224MB, 이 환경과 ORT Web 보고 모두 메모리 부족.' },
  { id: 'silueta', task: 'subject-mask', version: 'rembg', status: 'rejected', files: [], backends: ['wasm'], quantization: 'fp32', inputSize: 320,
    license: 'Apache-2.0', source: 'rembg releases', decision: '43MB, IoU 0.937(U2NETP보다 낮음), 3.5배 느림.' },
  { id: 'apple-vision-foreground', task: 'subject-mask', version: 'iOS 17+', status: 'candidate', files: [], backends: ['apple-vision'], quantization: 'n/a',
    license: 'Apple SDK', source: 'poc/native-capacitor', decision: '네이티브 셸에서만 가능. 실기기 측정 전.' },
  // Quantization and input-size variants of the adopted model (scripts/vision-bench/quantize.py, docs/qa/vision/quant/).
  { id: 'u2netp-fp16', task: 'subject-mask', version: 'rembg-v0.0.0+fp16', status: 'rejected', files: [], backends: ['wasm'], quantization: 'fp16', inputSize: 320,
    license: 'Apache-2.0 (U-2-Net)', source: 'quantize.py', decision: '2.26MB, IoU 0.953(동일). ORT Web WASM에서 중앙값 2352ms(FP32 2022ms), 최대 메모리 579MB(527MB)로 오히려 느리고 무거움. 런타임 10.5MB가 다운로드를 지배해 용량 이득도 작음.' },
  { id: 'u2netp-int8-dynamic', task: 'subject-mask', version: 'rembg-v0.0.0+int8dyn', status: 'rejected', files: [], backends: [], quantization: 'int8', inputSize: 320,
    license: 'Apache-2.0 (U-2-Net)', source: 'quantize.py', decision: '1.24MB지만 IoU 0.21(채널별 0) — 마스크가 무너짐.' },
  { id: 'u2netp-int8-static', task: 'subject-mask', version: 'rembg-v0.0.0+int8qdq', status: 'rejected', files: [], backends: [], quantization: 'int8', inputSize: 320,
    license: 'Apache-2.0 (U-2-Net)', source: 'quantize.py (색 세트로 보정)', decision: '1.31MB, 네이티브 CPU 228ms지만 IoU 0.868(0.9 미만 16장). ORT Web 1.17.3 WASM에서는 세션 생성 실패.' },
  { id: 'u2netp-256', task: 'subject-mask', version: 'rembg-v0.0.0@256', status: 'rejected', files: [], backends: [], quantization: 'fp32', inputSize: 256,
    license: 'Apache-2.0 (U-2-Net)', source: 'candidates.py', decision: 'IoU 0.944(0.9 미만 6장), 284ms. 속도 이득보다 품질 손실이 큼. 저사양 기기 전용 후보로만 남김.' },
  { id: 'u2netp-384', task: 'subject-mask', version: 'rembg-v0.0.0@384', status: 'rejected', files: [], backends: [], quantization: 'fp32', inputSize: 384,
    license: 'Apache-2.0 (U-2-Net)', source: 'candidates.py', decision: 'IoU 0.956(+0.001), 647ms(1.4배). 차이가 측정 오차 수준.' },
  { id: 'mobilenetv2-imagenet', task: 'garment-category', version: 'onnx/models mobilenetv2-12', status: 'rejected', files: [], backends: ['wasm'], quantization: 'fp32',
    license: 'Apache-2.0', source: 'github.com/onnx/models', decision: 'ImageNet 라벨로 의류 분류를 답한 경우 정확도 66–74% — 자동 분류로 쓰기엔 부족. 기존 실루엣 규칙 유지.' },
  { id: 'mobilenetv2-embedding', task: 'garment-embedding', version: 'onnx/models mobilenetv2-12 (pool)', status: 'candidate', files: [], backends: ['wasm'], quantization: 'int8',
    license: 'Apache-2.0', source: 'github.com/onnx/models', decision: 'fp32 14MB / int8 3.6MB. 같은 사진 recall@1 1.0이지만 시험이 쉬움. 실루엣이 같고 색만 다른 쌍 9/43(int8 4/43)이 중복 기준을 넘어 색 게이트 필수. 실사진 쌍 확보 전까지 출시 안 함.' },
  { id: 'tesseract-eng-kor', task: 'ocr', version: 'tesseract.js 6 · LSTM eng+kor', status: 'adopted',
    files: [{ url: '/ocr/core.wasm.js', bytes: 3954181, sha256: 'npm lock' }, { url: '/ocr/eng.traineddata.gz', bytes: 2952873, sha256: 'npm lock' }, { url: '/ocr/kor.traineddata.gz', bytes: 1572336, sha256: 'npm lock' }],
    backends: ['wasm'], quantization: 'n/a', license: 'Apache-2.0', source: 'readLabel.ts (자체 호스팅, 구매 내역·라벨 읽기)',
    decision: '기존 구현 유지. Mac에서는 Apple Vision(/api/room-vision)을 먼저 쓰고, 그 외에는 기기 안 Tesseract. 사용할 때만 동적 로드, 45초 제한, 취소 가능. 런타임 라우터와 프로파일러 연결은 다음 단계.' },
  { id: 'fashion-siglip', task: 'garment-embedding', version: 'Marqo-FashionSigLIP', status: 'rejected', files: [], backends: [], quantization: 'fp32',
    license: 'Apache-2.0', source: 'Hugging Face (이 환경에서 차단)', decision: '환경 제약으로 미검증(Hugging Face 다운로드 차단) — 부적합 판정 아님. 크기상 모바일 웹 실행은 어렵고 Mac 로컬 일괄 처리 후보로 재검증.' },
];

export const modelById = (id: string) => MODELS.find(m => m.id === id);
export const adopted = (task: Task) => MODELS.filter(m => m.task === task && m.status === 'adopted');
export const totalBytes = (m: ModelEntry, runtime: ModelFile[] = ORT_RUNTIME) => m.files.reduce((n, f) => n + f.bytes, 0) + (m.backends.some(b => b.startsWith('wasm')) ? runtime[0]!.bytes + runtime[1]!.bytes : 0);
