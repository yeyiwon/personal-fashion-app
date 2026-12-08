# STEP 09 — Adaptive Performance & Runtime Engineering

브랜치 `feature/adaptive-performance` (STEP 08 `feature/tactile-haptics` 위). 운영 미반영.

## 0. 측정 환경과 한계

- 모든 수치는 **로컬 production 빌드(vite build + preview), headless Chrome, 390×844, 2코어 컨테이너**에서 측정했다. GPU 없음(소프트웨어 합성).
- 4x는 Chrome CPU 감속이다. **실제 iPhone 측정이 아니다.** iPhone Safari, 홈 화면 설치, Mac Safari, 운영 환경 실측, 배터리·발열, GPU 비용은 **미측정**.
- 하네스: `/home/claude/qa/base09.py`(시나리오), `ab09.py`(화면 전환 A/B), `aiui09.py`(AI+드래그), `load09.py`(로딩), `fail09.py`·`chunk09.py`(장애). 원자료 `docs/qa/spatial-product/step09-performance/*.json`.
- 반복 측정 사이 잡음은 50ms 초과 프레임 기준 ±2~4개 수준이다(같은 빌드 연속 실행 비교로 확인).

## 1. 기준선과 병목 (Phase A)

| 시나리오 | 1x 50ms 초과 | 4x 50ms 초과 | 4x p99 | 비고 |
|---|---|---|---|---|
| Dock 20회 전환 | 6 | 25 | 217ms | 가장 무거움 |
| 작업 공간 열기·3벌·코디 | 2 | 17 | 133ms | STEP 07 이후 남은 문제 |
| 채팅 열기·닫기 5회 | 0 | 11 | 100ms | |
| 캔버스 드래그 | 0 | 1 | 17ms | |
| 옷장 스크롤 | 0 | 0 | 17ms | 문제 없음 |
| AI 배경 제거 중 드래그 | **6 (최악 133ms)** | 31 | — | 메인 스레드 픽셀 처리 |

추적으로 확인한 원인:

1. **화면 전환**: 클릭 안의 `flushSync` 렌더(4x 전환당 약 140ms)와 스타일 재계산(약 95ms). 옷장은 매번 새로 마운트(전환당 약 200ms). 숨겨진 유지 화면(홈·기록)도 앱이 렌더될 때마다 함께 다시 렌더됐다. Studio context 값이 매 렌더 새 객체라 토스트 하나에도 전체 소비자가 다시 렌더됐다.
2. **배경 제거**: 모델은 이미 worker에서 돌지만, 그 앞뒤 픽셀 처리(refineMatte 2회, 팔레트, 경계 계산)가 메인 스레드에서 사진당 약 260ms를 85~190ms 덩어리로 차지했다.
3. **Composer**: 열고 닫을 때와 입력할 때마다 `height:auto → scrollHeight`로 전체 페이지 강제 레이아웃(dev 프로파일 4회에 약 200ms).

확인했지만 원인이 아닌 것: `:has()` 선택자, backdrop-filter 제거, 숨긴 화면의 `content-visibility:hidden` 실험(오히려 느려짐, 미채택), 라우트 순환 메모리(10회 순환 후 JS 힙 12MB 안팎, 증가 없음).

## 2. 변경

| 병목 | 변경 | 파일 |
|---|---|---|
| 숨긴 화면 재렌더 | `RouteLayer` memo: 숨긴 유지 화면은 다시 보일 때만 렌더. 숨긴 홈이 직접 코디 Composer를 portal로 그리는 경우만 `watch`로 따라감 | `main.tsx` |
| 옷장 재마운트 | 옷장 화면을 홈·기록처럼 유지 | `main.tsx` |
| 전역 재렌더 | Studio context 값 `useMemo`, 함수는 ref로 고정 | `studio.tsx` |
| AI 중 프레임 | 픽셀 단계를 module worker로 이동(같은 함수, worker 불가·충돌 시 같은 코드 인라인). worker 결과와 인라인 결과가 바이트 단위로 같음을 확인 | `inference/pixelJobs.ts`, `pixelWorker.ts`, `pixels.ts`, `photoTools.ts` |
| 배경 작업 vs 입력 | 배경 우선순위 비전 작업은 입력이 300ms 멈춘 뒤 시작(최대 3초 대기 후 강제 시작). 사용자가 요청한 작업은 바로 | `ui/interaction.ts`, `subjectMask.ts` |
| Composer 레이아웃 | 지원 브라우저는 CSS `field-sizing: content`, 나머지는 기존 측정(중복 측정 1회 제거) | `agent/Composer.tsx`, `ui/focused.css` |
| 첫 다운로드 | Atelier·Settings·Lookbook·Directory·Stage 분리 + 유휴 시 미리 받기. 받지 못하면 "다시 시도" 화면(작업 내용 유지) | `main.tsx` |
| 첫 화면 이미지 | 가방 컷아웃 PNG 2개 → 같은 PNG에서 만든 WebP(알파 동일, 색 차이 평균 1.5/255), 236KB → 52KB | `media.ts`, `public/media/stage/*-cut.webp` |
| 이전 STEP 08 | 화면 이동마다 늦게 울리던 햅틱 제거(STEP 08에서 처리) | — |

## 3. 전후 비교 (같은 하네스, production 빌드)

| 시나리오 | 지표 | 이전 | 이후 |
|---|---|---|---|
| Dock 20회 1x | 50ms 초과 / p95 / p99 | 6 / 33ms / 67ms | 1~4 / 17ms / 33~50ms |
| Dock 20회 4x | 50ms 초과 / p99 / 메인 스레드 | 25 / 217ms / 9.9s | 20~23 / 167~183ms / 8.1~9.4s |
| 화면 전환(4x, 클릭→다음 프레임 중앙값) | 홈 / 옷장 | 197 / 200ms | 176~200 / 106~157ms |
| 작업 공간 4x | 50ms 초과 / 최악 | 17 / 267ms | 9~11 / 150~167ms |
| 채팅 5회 4x | 50ms 초과 / 레이아웃 횟수 | 11 / 111 | 8~10 / 82~86 |
| 드래그 4x | 최악 | 100ms | 50ms |
| **AI 배경 제거 3장 중 드래그 1x** | 50ms 초과 / 최악 | **6 / 133ms** | **0 / 17ms** |
| AI 중 드래그 4x | 최악 | 633ms | 117ms |
| 10회 순환 후 | JS 힙 / DOM 노드 | 12.4MB / 1195 | 12.8MB / 848 |
| 첫 로딩 JS(gzip) | | 425KB | 405KB |
| Fast 3G 첫 Dock 표시 | | 3.5s | 3.5s (네트워크 지배, 변화 없음) |

시각 회귀: 8개 화면과 Composer 여러 줄 입력을 이전·이후 빌드로 캡처해 픽셀 비교, 차이 0%.

성능 목표 대비(1x 기준): Dock 50ms 초과 0.8%(목표 1% 미만 충족), p95 17ms(충족). 4x는 미달(Dock 4.4%). 남은 원인은 화면 전체 렌더와 4,200개 CSS 규칙의 스타일 재계산이다.

## 4. Adaptive Graphics Quality

- 단계: **정밀**(전부, Chromium의 SVG 굴절 포함) · **균형**(굴절 대신 Safari와 같은 CSS 확산 유리) · **효율**(떠 있는 유리 blur 축소·채도 강화 없음·Fresnel 링 없음·손가락 따라오는 빛 없음, 채움은 유지). 구성·색·재질 역할은 모든 단계에서 같다.
- 접근성(움직임 줄이기·투명도 줄이기·대비 높이기)은 기존 미디어 쿼리 CSS가 어느 단계 위에서든 적용.
- 자동: 기기 힌트로 시작(Save-Data·느린 디스플레이 → 효율, 2코어 이하·2GB 이하 → 균형). 터치·스크롤·키 입력 뒤 1.5초만 프레임을 본다(상시 rAF 없음). 34ms 넘는 프레임이 15%를 넘는 창이 **2번 연속**이면 한 단계 내림, 변경 후 20초 유지, 1분 동안 문제없으면 한 단계 올림(처음 단계 위로는 안 올림). 프레임 수가 너무 적은 창(탭 비활성 등)은 판정하지 않음.
- 사용자 선택: MY › 연결 서비스 및 권한 › 화면 효과(자동·정밀·균형·효율).
- `scripts/adaptive-quality-check.mjs`: 연속 2창, 쿨다운, 상한, 고정 선택 검증.
- **한계**: headless에는 GPU가 없어 단계 간 GPU 비용 차이를 측정하지 못했다(픽셀 비교도 동일). 실제 효과는 iPhone·Android에서 확인해야 한다.

## 5. AI 런타임

- STEP 05 결정 유지: U2NETP FP32 WASM-SIMD. FP16·INT8 재실험 안 함. 이번 측정에서 모델 추론 1.5~1.7s(1x, 캐시됨), 4x에서 1.5~2.0s(worker는 CPU 감속 영향이 작음).
- **WebGPU**: 이 환경에는 실제 GPU 어댑터가 없어 비교 불가. **미검증** 유지(STEP 10 실기기).
- **FashionSigLIP**: 다운로드 차단 환경 그대로. **미검증**.
- 중복 실행 방지(STEP 06 `separatePhotoOnce`), 키 기반 대체(같은 key 요청은 이전 것을 취소), 취소, 무결성 검사, 실패 시 라우터 제외는 기존 구조 유지.
- 픽셀 worker: 첫 사용 시 생성, 30초 유휴 후 종료. 입력은 복사(충돌 시 인라인 재실행 가능), 출력은 transfer.

## 6. 장애·복구

| 상황 | 결과 |
|---|---|
| 모델 파일을 받을 수 없음 | 배경 추정 결과로 저장, `needsReview`로 사용자 확인 요청(오류 없음) |
| 픽셀 worker 로드 실패 | 같은 코드 인라인 실행, 결과 정상(`inline 2, failures 1`) |
| 로드 후 오프라인 | 옷장·기록·홈 이동, 옷 7벌 그대로 |
| 분리된 화면 다운로드 실패 | "화면을 불러오지 못했어요" + 다시 시도 → 연결 후 정상 표시 |
| 라우트 10회 순환 | 메모리 증가 없음 |

미실행: 연속 의류 등록 20회(실제 사진 필요), 10분 연속 사용, Mac 로컬 모델 종료(Mac 필요), 저장소 부족(기존 오류 메시지 경로만 확인), 앱 백그라운드 복귀(품질 감시는 `document.hidden`이면 판정 안 함).

## 7. Performance Observatory

`?debug=perf` 또는 `localStorage bello.debug=perf`일 때만 로드되는 패널(일반 번들에 포함 안 됨). 환경, 품질 단계와 변경 이유, 최근 프레임 p50/p95/p99·50ms 초과, long task(미지원 브라우저는 표시), JS 힙(Safari는 미측정 표시), 비전 실행·대기·미룸·픽셀 worker, 런타임 가용성, LLM 마지막 호출(첫 글자·전체 시간), AI 상태, 햅틱 백엔드(실제 진동 아님 명시), 외부 호출 호스트, 확인된 비용. 사진·대화·신체·옷 이름은 표시하지 않는다.

## 8. 미해결

- 4x CPU에서 Dock 전환 50ms 초과 4.4%: 남은 비용은 전체 화면 렌더와 스타일 재계산. 다음 후보는 화면별 CSS 분리(규칙 수 축소)와 전환을 `startTransition`으로 옮기는 것(현재 `flushSync`는 공유 요소 전환에 필요해 보류).
- 첫 로딩 JS 405KB(gzip): react-dom 174KB·Headless UI 117KB(최소화 전 기준)가 크다. Headless UI를 쓰는 3개 컴포넌트 교체는 디자인 영향이 있어 보류.
- iPhone·Safari·운영 환경·배터리·발열·GPU: 미측정.
- 직접 코디의 `canvas-context` 패널 표시 문제(STEP 07부터, 별도).
