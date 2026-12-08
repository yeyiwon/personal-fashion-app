# BELLO 기술 지도 — 직접 만든 것과 가져온 것 (STEP 01~10 감사, 2026-12-08)

분류 기준(지시서): ① 외부 API ② 기존 라이브러리 ③ 사전 학습 모델 ④ 파인튜닝 ⑤ 자체 알고리즘 ⑥ 자체 모델 아키텍처 ⑦ 자체 모델 학습 ⑧ 독자 연구·실험.
"자체 알고리즘"은 우리가 설계하고 코드로 쓴 것. 표준 수식(CIELAB 변환 등)을 직접 구현한 것은 "자체 구현(표준 수식)"으로 따로 적는다. 외부 기술을 연결한 것은 자체 개발로 세지 않는다.

**요약: 운영 코드에 학습된 자체 모델은 0개다.** 추천·취향·색·배경 보정·레이아웃은 모두 사람이 설계한 규칙과 휴리스틱이다. 학습이 들어간 유일한 운영 요소는 외부 사전 학습 모델 U2NETP다. 첫 자체 학습 모델은 `research/ml01`(연구 단계, 운영 미반영)이다.

## 추천·개인화

| 기술 | 분류 | 근거 파일 | 메모 |
|---|---|---|---|
| 코디 추천: 슬롯 구성 + 빔 서치(폭 32) + 이유별 점수 | ⑤ 자체 알고리즘 | `lookEngine.ts` | 모든 점수에 이유 문자열. 학습 없음, 가중치는 손으로 정함 |
| 코디 조화: 색 쌍·팔레트 반향·스타일 충돌·채도 과부하·패턴 | ⑤ | `outfitHarmony.ts` | 규칙 기반 |
| 취향 모델: 행동 가중치 × 45일 반감기 × tanh | ⑤ 휴리스틱 | `tasteModel.ts` | 주석 그대로 "No model is trained" |
| 스타일 프로필·기억 | ⑤ | `styleProfile.ts`, `styleMemory.ts` | |
| 쇼핑 판단·실측 비교 | ⑤ | `shoppingIntelligence.ts`, `fitEvidence.ts` | |
| **쌍 비교 선호 학습 (NumPy MLP, 직접 역전파)** | ⑥⑦⑧ | `research/ml01-outfit-preference/` | 합성 사용자로만 검증. 운영 미반영 |
| **노출·반응 기록 + 특징 계약 f1 + Shadow 레지스트리 (ML 02)** | ⑤⑥ 자체 데이터 구조·알고리즘 | `learning/`, `docs/ai/learning-pipeline.md` | 운영 앱에 기록(기기 안만). 모델은 Shadow 점수만, 추천 순서 불변 |
| **베이즈 pairwise·편향·탐색·연속 학습 실험 (ML 02)** | ⑦⑧ | `research/ml02-learning-pipeline/` | 시뮬레이션 사용자로만 검증. 실제 기록 학습 전 |

## 대화·언어 모델

| 기술 | 분류 | 근거 | 메모 |
|---|---|---|---|
| Model Router(가용성 캐시·실패 제외·동의·유료 차단) | ⑤ 엔지니어링 | `inference/runtimeRouter.ts`, `agent/llm/router.ts` | |
| Tool Registry·검증·AI 실행 계약 | ⑤ | `agent/` | |
| 규칙 기반 대화 모드 | ⑤ | `agent/conversationAgent.ts` 등 | eval 54/54·50/50 (규칙 어댑터) |
| Apple Foundation Models | ① 외부(OS) API | `ios/App/App/BelloNativePlugin.swift` | 실기기 미검증 |
| Mac 로컬 LLM(Ollama·MLX·llama.cpp) | ③ 사전 학습 모델 | `agent/llm/runtimes.ts` | 연결 코드만, 품질 미검증 |

## 비전·이미지

| 기술 | 분류 | 근거 | 메모 |
|---|---|---|---|
| 배경 분리 모델 U2NETP | ③ 사전 학습 (MIT) | `inference/registry.ts` | 파인튜닝 없음 |
| ONNX Runtime Web | ② 라이브러리 | `public/matting/ort*` | |
| 배경 휴리스틱 매트(테두리 배경 추정·경계 정리·가방 손잡이 구멍) | ⑤ 자체 알고리즘 | `alphaMatte.ts` | 모델이 없을 때 폴백, 모델 결과 정제 |
| 대표색·보조색: OKLab k-means++(명도 압축, 밝은 픽셀 대표값) | ⑤ (k-means는 표준) | `colorAnalysis.ts` | 합성 세트 94.3%, 따뜻한 조명 88.9% |
| CIELAB·OKLab 변환, 색역 경계 채도 축소 | 자체 구현(표준 수식) | `colorScience.ts`, `paletteHarmony.ts` | |
| 픽셀 작업 worker 분리, 중복 실행 방지, 런타임 스케줄러 | ⑤ 엔지니어링 | `inference/pixels.ts`, `photoTools.ts`, `subjectMask.ts` | |
| OCR Tesseract.js | ② + ③ | `readLabel.ts` | |
| Apple Vision(전경 마스크·OCR) | ① 외부(OS) API | `BelloNativePlugin.swift` | 실기기 미검증 |
| MobileNetV2·FashionSigLIP | ③ 후보 | `docs/ai/on-device-vision.md` | 미채택·미검증 |

## 그래픽·재질

| 기술 | 분류 | 근거 | 메모 |
|---|---|---|---|
| **GLSL 유리 셰이더**: 둥근 사각형 SDF, smooth-min 병합(metaball), 굴절 `refract`, Fresnel, 분산, 두께 | ⑤ 자체 셰이더 | `spaceLiquid.ts`, `spaceGlass.ts` | WebGL은 실행 기반 |
| CPU 폴백 래스터 | ⑤ | `glassRaster.ts` | |
| SVG 변위 굴절 필터 조합 | ② 브라우저 기능 + ⑤ 설계 | `glassSurfaces.ts` | Chromium 전용 |
| Optical Material(Clear·Opal·Ink·Lens 역할, Fresnel 링, 터치 광원) | ⑤ CSS 설계 | `ui/opticalMaterial.css`, `ui/livingOptics.ts` | |
| 적응형 품질 단계(히스테리시스) | ⑤ | `ui/adaptiveQuality.ts` | |
| SwiftUI Liquid Glass 컨트롤 | ① 외부(OS) | `GlassToolbar.swift` | 실기기 미검증 |

## 모션·상호작용

| 기술 | 분류 | 근거 | 메모 |
|---|---|---|---|
| 스프링·전환 | ② Motion 라이브러리 + 매개변수만 자체 | `ui/livingMaterial.ts` | 적분기는 라이브러리 내부 |
| 모핑 선택 렌즈(늘어남·압축 펄스) | ⑤ (스프링은 라이브러리) | `ui/MorphingSegmentedControl.tsx` | |
| 의미 기반 햅틱 어댑터(백엔드 선택·접기) | ⑤ | `ui/haptics.ts` | 실제 진동 미검증 |
| 캔버스 드래그·중앙 스냅 | ⑤ | `OutfitCanvas.tsx` | |

## 레이아웃

| 기술 | 분류 | 근거 | 메모 |
|---|---|---|---|
| 의류 무대 배치(실루엣 기반) | ⑤ | `outfitLayout.ts`, `thumbnailGeometry.ts` | |
| 작업 공간 구성 규칙(piece·pair·look) | ⑤ 규칙 | `ui/workspaceLayout.ts` | 일반 해법기 아님 |

## 플랫폼

React·Vite·Headless UI·Capacitor·Vercel·Open-Meteo는 ② 라이브러리·① API. 자체 기술로 세지 않는다.

## 이 지도가 말하는 것

1. 자체 기술의 중심은 **설명 가능한 규칙 시스템**(추천·조화·취향·색)과 **그래픽 셰이더**다. 이미 직접 만든 것이 적지 않다.
2. **학습이 없다.** 모든 가중치가 손으로 정한 상수다(예: 날씨 +18, 계절 불일치 −30, 저장 0.6). 데이터로 검증된 적이 없다.
3. 학습을 시작하려면 모델보다 먼저 **데이터 구조**가 부족하다. 무엇을 보여줬는지(노출)를 저장하지 않아 "고른 것 vs 안 고른 것"을 복원할 수 없다. → **ML 02에서 해결**: 노출·반응 기록이 기기 안에 쌓인다(2026-12-08). 남은 것은 실제 기록의 양이다.
