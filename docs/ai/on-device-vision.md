# STEP 05 · On-device Vision & Inference Runtime

작성 2026-12-07 · 브랜치 `feature/on-device-vision-runtime` · 기준 `perf/on-device-vision`(0.955) + main(STEP 04)

## 1. 요약

| 영역 | 결과 | 상태 |
| --- | --- | --- |
| 배경 분리 | U2NETP(4.4MB, FP32, 320) 유지. 같은 42장·같은 방법으로 재측정 IoU **0.9549**(기준 0.955), 0.9 미만 4장 | 채택 유지 |
| 양자화 | FP16·INT8(3종)·256/384 입력 실험. 어느 것도 품질·모바일 속도를 동시에 개선하지 못함 | 전부 미채택 |
| 대표색·보조색 | 53장 색 정답 세트에서 대표색 계열 정확도 **66% → 94.3%**, 단색 옷 거짓 보조색 0/42, 프린트 포인트색 100% | 채택 |
| 색 이름 | 선명한 초록 → 버터 옐로, 일렉트릭 블루 → 라일락 오분류 재현 후 해결(참조색 78% → 100%) | 채택 |
| 의류 분류 | MobileNetV2(ImageNet) 66–74% → 자동 분류 부적합. 기존 실루엣 규칙 유지 | 미채택 |
| 임베딩 | MobileNetV2 풀링 임베딩은 같은 사진은 찾지만 색만 다른 같은 실루엣을 중복으로 봄 → 같은 상품 판별 모델로 확정하지 않음. FashionSigLIP은 **환경 제약으로 미검증**(HF 다운로드 차단, 부적합 판정 아님) | 후보 |
| 런타임 | 기기 감지·레지스트리·라우터(STEP 03과 공유)·스케줄러·캐시·폴백·프로파일러 | 구현·테스트 |
| Smart Capture | 촬영 → 분석 → 확인/수정 → 저장, 보조색 칩, 중복 후보, 실제 바이트 진행률, 실패 시 원본 보관 | 브라우저 검수 |
| 실기기 iPhone | **미검증** (CPU 감속 결과로 대신하지 않음) | 미검증 |

> 모든 정확도 수치(IoU 0.955, 색 94.3% 등)는 **합성 이미지 정답 세트** 기준이다. 실제 의류 사진 기준 정확도는 아직 측정하지 않았다.

## 2. 구조

```
Smart Capture (GarmentForm) ──separatePhoto(priority,key)──▶ photoTools
                                                   │
                         visionRouter.pick() ◀─────┤  inference/vision.ts
     apple-vision (네이티브 셸) · mac-local (localhost) · u2netp-wasm · u2netp-webgpu(비활성)
                                                   │
          subjectMask scheduler (main) ──▶ cutout-worker.js (ORT Web WASM, Cache API)
          · 대화형 > 백그라운드 · 같은 key는 오래된 요청 대체 · 워커 1개 동시 1건
                                                   │
          실패 코드(download/offline/integrity/memory/unsupported/crash/timeout)
          → reportMaskFailure → router.markFailed → 휴리스틱 + 사람 확인 필수
                                                   │
                       colorAnalysis.garmentPalette (OKLab k-means, 마스크 안 픽셀만)
                                                   │
          domain.Attributes.palette ──▶ outfitHarmony.paletteEcho / patternLoad · tasteModel
```

| 모듈 | 역할 |
| --- | --- |
| `inference/runtimeRouter.ts` | 공통 선택기. 동의 없는 외부 전송 금지, 유료(metered) 자동 선택 금지, `disabled` 사유, 가용성 캐시(성공 60초·실패 15초), `markFailed`. STEP 03 `ModelRouter`가 이것을 상속(중복 라우터 없음) |
| `inference/capabilities.ts` | Worker·WASM·SIMD·스레드·WebGPU 어댑터·OffscreenCanvas·코어·메모리·저장 공간·네트워크·iOS/Safari/홈 화면 앱. 판단은 하지 않고 보고만 |
| `inference/registry.ts` | 모델별 버전·파일·크기·sha256·측정된 백엔드·양자화·라이선스·채택 사유. 미채택 후보도 수치와 함께 남김 |
| `inference/vision.ts` | 배경 분리 런타임 프로필, `maskBackend`, `reportMaskFailure`, 개발자 콘솔 `?debug=vision` → `window.__belloVision` |
| `inference/profiler.ts` | 추론마다 §13 항목 기록(기기 안 localStorage 200건). 측정 불가 값은 `null`/"미측정"으로, 추정하지 않음 |
| `subjectMask.ts` | 메인 스레드 스케줄러(우선순위·취소·오래된 요청 무효화·동시 1건), 다운로드 진행 이벤트, 오류 코드 |
| `public/cutout-worker.js` | 모델·런타임 바이트를 Cache API에 버전 키로 저장, sha256 검사 후 손상 시 삭제·재다운로드, Content-Length가 있을 때만 진행률 송신, 단계별 시간 |

### 모델 캐시 수명주기

- **필요할 때만 로드**: 사진 분리를 처음 요청할 때 워커와 모델을 받는다. 앱 시작 시 내려받지 않는다.
- **버전·무결성**: 캐시 키에 모델 버전이 들어간다. 받은 바이트의 sha256이 레지스트리 값과 다르면 `integrity` 오류로 지우고 한 번 다시 받는다.
- **진행률**: 실제 바이트(`loaded/total`)를 알 때만 "분리 모델 받는 중 N%"를 표시한다. 모르면 숫자 없이 "배경 분리 중…".
- **취소**: 화면을 닫거나 다른 사진을 고르면 AbortSignal로 대기 중 요청을 버리고, 같은 key의 새 요청이 오래된 요청을 대체한다.
- **정리·오프라인**: 캐시는 브라우저가 지우거나 사용자가 사이트 데이터를 지우면 사라지고 다음 사용 때 다시 받는다. 오프라인이고 캐시도 없으면 `offline` 오류 → 휴리스틱 + 확인. 워커를 해제한 뒤 오프라인 재사용은 아직 실패한다(`offlineAfterRelease false`, 알려진 한계).

### 실패 대응 (§8)

| 상황 | 동작 | 확인 |
| --- | --- | --- |
| WebGPU 없음 | WebGPU 프로필은 실기기 측정 전이라 비활성. WASM SIMD → WASM | 기기 감지 |
| 연산자 미지원·세션 생성 실패 | `unsupported` → 해당 백엔드 15초 제외 → 휴리스틱 | worker check |
| 다운로드 실패·오프라인 | `download`/`offline` → 휴리스틱 + 확인 필수 | 브라우저(모델 요청 차단) |
| 메모리 부족 | `memory` → 백엔드 제외 | worker check |
| 시간 초과 | `timeout` 코드, 대기열 다음 요청 진행 | worker check |
| 워커 충돌 | `crash` → 워커 재생성 | worker check |
| 모델 손상 | sha256 불일치 → 삭제·재다운로드 | 코드 경로 |
| Mac 서버 꺼짐 | `mac-local` 가용성 실패 캐시 15초 → 다음 후보 | router check |
| 외부 전송 | 외부 프로필 없음. 추가하더라도 동의 없으면 선택 불가, 유료는 별도 승인 없으면 선택 불가 | router check |

휴리스틱만으로 분리하면 항상 "사람이나 주변 물체 없이 옷만 남았어요" 확인을 받아야 저장되고, 안내 문구가 모델을 쓸 수 없었다는 사실을 밝힌다. "원본만 보관하기"를 누르면 분리 결과에서 읽은 보조색을 지운다(잘못된 마스크의 색이 남지 않도록).

## 3. 기술 비교

| 기술 | BELLO 판단 | 근거 |
| --- | --- | --- |
| ONNX Runtime Web (WASM SIMD) | **채택**. 이미 0.955 결과가 이 위에서 나옴 | 공식 문서는 가벼운 모델·작은 바이너리라면 기본 WASM 실행 제공자를 계속 쓰라고 권함. 우리 모델은 4.4MB |
| ORT Web WebGPU | 구현 경로는 있으나 **비활성** | iPhone Safari에서 측정한 적 없음. 이 샌드박스 브라우저는 `navigator.gpu`는 있으나 어댑터 없음 |
| Transformers.js | 미채택 | ORT Web 위의 래퍼. 모델 허브(HF)에서 받는 구조인데 이 환경에서 HF 차단, 직접 ORT 대비 이득 없음 |
| WebGPU (Safari) | iOS 26부터 기본 제공. 실측 후 결정 | 아래 출처 |
| Web Workers · OffscreenCanvas | 채택(워커 추론). OffscreenCanvas 전처리는 감지만 | 메인 스레드 긴 프레임 측정: 분석 2.2초 동안 50ms 초과 2개 |
| Cache API / IndexedDB | 모델 = Cache API, 옷·팔레트 = IndexedDB | 기존 구조 유지 |
| Apple Vision (iOS 17+) | 네이티브 셸 후보 | `VNGenerateForegroundInstanceMaskRequest`. 웹에서는 못 씀, Capacitor PoC에서만 |
| Core ML | 네이티브 셸 단계에서 검토 | 웹 앱 범위 밖 |
| MediaPipe Image Segmenter | 미채택 | 제공 모델이 사람(셀피·머리카락)·일반 DeepLab용. 옷만 남기는 용도가 아님 |
| MLX | Mac 로컬 일괄 처리 후보(FashionSigLIP 등) | Apple silicon 전용, 휴대폰 실행 불가 |
| WebLLM | 해당 없음(언어 모델) | STEP 03 범위. 비전 런타임과 무관 |

### 양자화·해상도 실험 (42장 합성 세트, 정답 알파)

재현: `python3 scripts/vision-bench/quantize.py` → `candidates.py` (네이티브), `bench.ts`의 `window.bench.run`(ORT Web). 결과 `docs/qa/vision/quant/`.

| 변형 | 크기 | 평균 IoU | 0.9 미만 | 네이티브 CPU 중앙값 | ORT Web WASM |
| --- | --- | --- | --- | --- | --- |
| FP32 320 (채택) | 4.36MB | 0.953 | 4 | 460ms | 2022ms · 최대 527MB |
| FP16 | 2.26MB | 0.953 | 4 | 476ms | 2352ms · 579MB |
| INT8 동적 | 1.24MB | 0.21 | 42 | — | — |
| INT8 동적 채널별 | — | 0 | 42 | — | — |
| INT8 정적 QDQ(색 세트 보정) | 1.31MB | 0.868 | 16 | 228ms | 세션 생성 실패 |
| FP32 256 | 4.36MB | 0.944 | 6 | 284ms | — |
| FP32 384 | 4.36MB | 0.956 | 4 | 647ms | — |

INT4는 ORT Web WASM에서 합성곱 모델용 경로가 없어 실험하지 않았다(Transformers.js의 q4는 주로 트랜스포머 가중치용). 다운로드 크기는 런타임 WASM(10.5MB)이 지배하므로 모델을 절반으로 줄여도 총량은 약 15% 줄어드는 데 그친다.

## 4. 색 인식

`colorAnalysis.ts`: 마스크 알파 ≥ 224인 옷 픽셀만, 최대 12,000개 표본(24,000 대비 결과 동일·시간 약 1/3), OKLab k-means(K≤5, 명도 가중 0.35), 군집 안 55–90 백분위 밝기 픽셀로 대표값(그림자·하이라이트 배제), 같은 원단의 음영은 `sameFabric`으로 병합, 포인트색은 비율 ≥4%·채도 ≥0.05일 때만, 최대 4색.

| 측정 (53장) | 이전 | 현재 |
| --- | --- | --- |
| 대표색 계열 정확도 (정답 마스크/앱 마스크) | 66% / 68% | 94.3% / 94.3% |
| 대표색 ΔE2000 중앙값 | — | 2.2 / 2.3 |
| 조명별: 중립 / 따뜻한 / 차가운 | — | 100% / 88.9% / 94.1% |
| 보조색 재현율 | 없음 | 78% / 89% |
| 보조색 비율 오차 중앙값 | — | 0.9 / 2.1%p |
| 단색 옷 거짓 보조색 | 13/42 (병합 전) | 0/42 |

CIELAB(CIE76)·OKLab·OKLCH·K-means·CIEDE2000을 비교해 군집은 OKLab, 이름 붙이기는 CIEDE2000을 썼다. 견본 11개 추가(비비드 그린·에메랄드·포레스트 그린·코발트 블루·스카이 블루·틸·옐로·머스타드·퍼플·핫 핑크·테라코타). 약점: 따뜻한 조명 아래 흰색·아이보리 경계.

엔진 연결: `paletteEcho`(보조색이 다른 옷과 이어지면 +4, 선명한 색끼리 충돌하면 감점), `patternLoad`(무늬 옷이 겹치면 감점), `tasteModel`이 보조색도 색 특징으로 학습.

## 5. 의류 인식과 임베딩

- 지어내지 않는 원칙: 소재·브랜드·SKU·사이즈는 모델로 추정하지 않는다. 분류는 이름 → 실루엣 규칙 → (선택) 확인 순서이며 사용자가 항상 수정할 수 있다.
- MobileNetV2 분류: ImageNet 라벨이 의류를 답한 경우에도 66–74%. 자동 분류로 쓰기엔 낮다.
- 임베딩: 같은 사진 recall@1 1.0(시험이 너무 쉬움). 색만 다른 같은 실루엣 쌍 9/43(int8 4/43)이 중복 기준을 넘음 → **같은 상품 판정에는 색 게이트가 필수**. 현재 Smart Capture의 중복 후보는 임베딩이 아니라 기존 `analyzeShopping`(분류·색·속성 일치)으로 보여 주며, 문구는 "같은 옷이면 새로 등록하지 않아도 돼요"로 판단을 사용자에게 맡긴다.
- FashionSigLIP: 이 환경에서 다운로드가 막혀 **검증하지 못함(환경 제약)**. 크기상 휴대폰 웹 실행은 어렵고, Mac 로컬(MLX/ORT)에서 일괄 임베딩 후 결과만 쓰는 구성을 다운로드 가능한 환경에서 다시 검증한다.
- 같은 상품 판별: 단일 임베딩 모델로 확정하지 않는다. 색·패턴·형태·품번(OCR)·이미지 임베딩을 결합한 점수로 발전시킨다.

## 6. OCR

기존 `readLabel.ts` 유지: Mac에서는 Apple Vision(`/api/room-vision`)을 먼저, 그 외에는 자체 호스팅 Tesseract.js 6(eng+kor, LSTM, 약 8.5MB, Apache-2.0). 사용할 때만 동적 로드, 45초 제한, 취소 가능. 런타임 라우터·프로파일러 연결은 다음 단계.

## 7. 프로파일러 (§13)

기록 항목: job id, 작업, 모델·버전·바이트, 백엔드, 양자화, 캐시 여부, 로드·전처리·추론·후처리·총 시간, JS 힙(Chromium만), 긴 프레임 수·최악 프레임(Long Animation Frames/Long Tasks), 결과(ok/fallback/error/cancelled/superseded), 오류, 외부 호출 수(항상 0). 개발자만: `?debug=vision` 또는 `localStorage.bello.debug=vision` → `window.__belloVision.summary()`.

이 샌드박스 데스크톱 Chromium 실측(정상 경로, 콜드): 로드 2669ms, 추론 2118ms, 총 2230ms, 긴 프레임 2개, 힙 77MB. 캐시된 로드 1040ms.

## 8. AWS 계약 (리소스 생성 없음)

원격 추론을 붙이게 되면 지켜야 할 인터페이스만 정의한다. 생성한 리소스 없음.

- **요청**: `POST /inference/jobs` `{jobId(uuid), task, model, modelVersion, inputSha256, consentId}`. 이미지는 사전 서명 URL로만 올리고, `consentId` 없으면 서버가 거부.
- **응답**: `{jobId, status: queued|running|done|failed, result?, error?: {code, retryable, message}}`. 오류 코드는 기기와 같은 집합(download/offline/integrity/memory/unsupported/crash/timeout/consent).
- **모델 관리**: 모델 버전과 sha256을 레지스트리와 같은 형식으로 고정. 서버와 기기의 버전이 다르면 결과를 쓰지 않음.
- **지표**: 프로파일러와 같은 필드(job, model, backend, 단계별 ms, outcome)로 CloudWatch에 기록, 이미지·옷 이름은 기록하지 않음.
- **개인정보**: 원본 이미지는 처리 후 즉시 삭제(보존 0일), 결과만 반환. 외부 프로필은 `external:true`라 동의 없이는 라우터가 선택하지 않고, 유료면 `cost:'metered'`라 별도 승인 없이는 선택하지 않는다.

## 9. 라이선스

| 구성 요소 | 라이선스 |
| --- | --- |
| U2NETP 가중치 (U-2-Net, rembg 배포본) | Apache-2.0 |
| onnxruntime-web 1.17.3 | MIT |
| tesseract.js 6 · 언어 데이터 | Apache-2.0 |
| MobileNetV2 (onnx/models, 미출시) | Apache-2.0 |
| Marqo-FashionSigLIP (미사용) | Apache-2.0 |

## 10. 미검증

- **실제 iPhone Safari**: 속도·메모리·열·WebGPU. 데스크톱 Chromium과 CPU 감속은 대체가 아니다.
- **실제 옷 사진**: 정답 세트는 앱 컷아웃을 배경 8종에 합성한 것. 실내 조명·사람이 입은 사진은 별도 수집 필요.
- **따뜻한 조명** 색 정확도 88.9%.
- 워커 해제 후 오프라인 재사용.
- 임베딩 중복 판정(실사진 쌍 필요).

## 출처

- [ONNX Runtime · Using the WebGPU Execution Provider](https://onnxruntime.ai/docs/tutorials/web/ep-webgpu.html)
- [web.dev · WebGPU is now supported in major browsers](https://web.dev/blog/webgpu-supported-major-browsers)
- [Transformers.js · dtypes](https://huggingface.co/docs/transformers.js/guides/dtypes)
- [MediaPipe Image Segmenter](https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter)
- [Apple · VNGenerateForegroundInstanceMaskRequest](https://developer.apple.com/documentation/vision/vngenerateforegroundinstancemaskrequest)
- [WebLLM](https://github.com/mlc-ai/web-llm)
