# BELLO · 인수인계 기록

새 세션은 이 파일부터 읽는다. 작업이 끝날 때마다 **현재 상태** 표를 갱신하고 **작업 기록** 맨 위에 항목을 추가한다.

## 현재 상태 · 2026-12-24

| 항목 | 값 |
| --- | --- |
| 로컬 기능 | 옷장 사진으로 개별 해제 및 전체 해제, 캘린더 선택일 표시, 여행 의류 도구 분리, 의류별 카드, 여행 하루 한 코디와 날씨 지표, 기록 카드 드래그, 여행 일자별 카드와 선택형 준비물, 홈 정적 플랫레이 및 선택 편집 바, 자동 연속 촬영(노출 변동 보정), 유사 컷 억제, 여러 벌 찾기(실사진 검증 대기), 착용 가능 상태 반영, 오늘의 코디 비교(상의·하의·원피스 다양성 우선), 개인화 추천과 초기화, 구매 전 대체 코디 비교, 촬영 중 보유 옷 비교, 밝기·각도 보정과 부분 겹침 분리, 등록 자동 분류, 사진 기반 형태·패턴 제안, 기간별 옷 검색, 검색 후 짝 추천과 연속 교체, 선택 조합 홈 적용, 대화로 오늘 착용 기록, 상황별 착용감 반영, 30일 옷장 활용도 분석, 구매 전 대체 가능 조합 집계, 추천 제외 사유 확인, 백업 착용 기록 연결 복구 · docs/BELLO-ROADMAP.md |
| 저장소 | [yeyiwon/personal-fashion-app](https://github.com/yeyiwon/personal-fashion-app) (public) |
| 운영 | [personal-fashion-app.vercel.app](https://personal-fashion-app.vercel.app) · Vercel 프로젝트 `personal-fashion-app` (team `yeyiwons-projects`) · Vercel Authentication 켜짐(all) |
| 운영 배포 | **v1.0.0** `dpl_7cp3TduzExGaUQwRSwhFTpPtTrJr` → `main` `c5427fd`, 태그 `v1.0.0` (2026-12-24) |
| 롤백 지점 | `dpl_2aA53Low7D6QsKsZK9YLQqcp6NLe` → `f3beb3d`, 태그 `rollback/pre-v1.0.0`. `main`에 다시 push하면 즉시 롤백이 안 된다(`docs/release/v1.0.md`) |
| 개발 상태 | v1.0.0 배포로 개발 종료(사용자 결정). 포트폴리오 작업은 별도 프로젝트에서 한다. `codex/bello-scan`과 `polish/release-readiness`는 v1.0.0에 포함됐다 |
| main | `feature/on-device-vision-runtime`와 같음 (… → STEP 04 → STEP 05) |
| 운영 미반영 브랜치 | `poc/native-capacitor` `5d20747`(네이티브 PoC). STEP 05 Preview 브랜치 `feature/on-device-vision-runtime`은 iPhone 검증용으로 유지 |
| 미커밋 | `docs/qa/spatial-product/step06/destination.jpg`(사용자 결정 전까지 그대로), `ios/`(네이티브 PoC 빌드 산출물, 커밋하지 않음) |

## 미해결과 미검증

- **미검증**: 실제 iPhone Safari·실기기(실제 LLM은 Mac 로컬에서만 확인, `docs/qa/phase2-verification.md`), 개인 옷장 실데이터.
- **학습 효과**: 취향 학습·개인화 추천 품질은 시뮬레이션으로만 확인. 사용 데이터(수락·교체·저장·착장, `taste.events`, `bello.ai.usage`)가 쌓이면 실제 수락률·수정 횟수·만족도로 검증하고 가중치를 보정한다.
- **성능 (STEP 09로 이관)**: 작업 공간을 열 때 긴 프레임. 6배 CPU 제한에서 50ms 초과 프레임 7~10개(작업 공간 열기+AI 추천+스크롤, 약 300프레임). STEP 04 이전 커밋과 같은 수준이라 기존 문제다. STEP 09에서 shared-element FLIP·코디 계산 분리(Worker)·레이어 수를 집중 최적화한다. 심각한 저하가 보이면 즉시 수정한다.
- **STEP 05 결정 (2026-12-07 사용자 승인)**: U2NETP FP32 320 유지, FP16·INT8 미채택(벤치마크 근거).
  - FashionSigLIP: **환경 제약으로 미검증**(이 작업 환경에서 Hugging Face 다운로드 차단). 기술적 부적합 판정이 아니다. 다운로드 가능한 환경(Mac 로컬)에서 다시 검증한다.
  - MobileNetV2: 같은 상품 판별 모델로 확정하지 않음. 앞으로 색·패턴·형태·품번·이미지 임베딩을 결합하는 방식으로 발전.
  - WebGPU: **미검증**. STEP 09에서 실제 기기 WASM 대비 성능 비교(사용자 Mac에는 어댑터 있음).
  - 정확도 구분: IoU 0.955, 색 94.3%는 **합성 이미지 정답 세트** 결과다. 실제 의류 사진 기준 정확도는 아직 없다.
  - 알려진 문제: 따뜻한 조명 색 오분류(88.9%, 흰색·아이보리 경계), 분석 중 106ms 긴 프레임 1개(사용자 Mac Preview), 모바일 메모리(데스크톱 최대 527MB 측정, iPhone 미측정 — Safari 메모리 한도 초과 가능성 확인 필요).
  - 보존: Runtime·Model Registry·캐시·무결성 검사·폴백·프로파일러, AWS 연동 규격(`docs/ai/on-device-vision.md` §8). 유료 AWS 리소스 없음.
  - **iPhone 실기기 검증 항목 (완료 아님)**: 촬영·등록, 배경 제거, 대표색·보조색, 저장, 재실행(캐시 재사용). Preview 브랜치 `feature/on-device-vision-runtime`을 유지한다(공유 링크는 만료되면 Vercel MCP로 다시 발급).
- **STEP 05 미검증**: 실제 iPhone Safari(속도·메모리·열·WebGPU), 실제 옷 사진(정답 세트는 합성), 따뜻한 조명 색 정확도 88.9%, 워커 해제 후 오프라인 재사용, 임베딩 중복 판정. 상세 `docs/ai/on-device-vision.md` §10.
- `destination.jpg`의 처리 방향(커밋 또는 `git restore`)을 사용자가 결정해야 한다.
- Vercel 프로젝트 설정 Node 26.x, `package.json` engines 22.x. 현재 빌드는 정상이며 변경하지 않았다.

## 다음 작업

0. **STEP 08 실기기**: `poc/native-capacitor`에 `@capacitor/haptics` 설치·Xcode 빌드 후 진동 확인(사용자 Mac 필요).
1. **STEP 06 Optical Precision & Living Material** (진행 중, `feature/optical-material`, Preview 검수 대기). 기록 `docs/product/optical-material.md`.
1-1. STEP 05 iPhone 실기기 검증(완료 아님): 촬영·등록, 배경 제거, 대표색·보조색, 저장, 재실행.
2. 실사용 데이터로 취향 학습 가중치 보정과 개인화 품질 검증. ML 02로 노출·반응 기록이 기기 안에 쌓인다(`feature/learning-pipeline`). 40세션 이후 `research/ml02-learning-pipeline/experiment.py --real`.
3. Mac에서 실제 LLM eval(STEP 03 명령), 외부 모델 사용 여부 결정.
4. STEP 09 후속: 4x Dock 전환(스타일 재계산·전체 렌더), 첫 로딩 JS 405KB, 실기기 품질 단계 효과 확인.
5. 비전 후속: 실사진 정답 세트, WebGPU 실기기 측정, Mac 로컬 FashionSigLIP 일괄 임베딩, OCR을 런타임 라우터·프로파일러에 연결.

## 작업 기록

### 2026-12-24 · v1.0.0 운영 배포 (개발 종료)
- 목적: 확정한 출시 후보를 사용자 승인으로 기존 운영 주소에 배포.
- 변경 파일: `package.json`·`package-lock.json`(버전 1.0.0), `docs/release/v1.0.md`. 앱 코드는 `17d8a80`과 같다.
- 배포 전: lint(경고만), typecheck, `npm test`, `build:alpha`, Chrome 흐름 8개 통과. `main`은 fast-forward 한 번.
- 배포 후(운영 주소, 빈 시험 프로필): 주소 → 배포 ID → 커밋 일치, 화면 9개를 샘플·개인 모드로 열어 오류와 가로 넘침 없음, 흐름 8개 통과(촬영, 등록, 수정, 삭제, 백업·복원, 답변, 오프라인), 상품 조회 정상, `/api/llm/models`는 `available:false`(외부 AI 꺼짐).
- 백업: 코드는 태그 두 개로 보존. 사용자의 옷장 사진과 기록은 각 기기 브라우저에만 있어 배포가 건드리지 않으며, 내보내기는 사용자만 할 수 있다(실행 여부 미확인).
- **미검증**: 실제 iPhone 전 항목(`docs/release/iphone-checklist.md` 31개), 실제 옷장 데이터.
- 알려진 한계: 영수증 등록 화면이 앱에서 열리지 않음, 저장 순간 긴 프레임, 개발 도구 `tar` 경고.
- 현재 커밋: 운영 `c5427fd`. 이 기록은 작업 브랜치에만 있다. 다음 작업: 없음. 실기기에서 치명적 결함이 나오면 수정 또는 롤백.

### 2026-12-24 · 최종 엔지니어링 감사 (`polish/release-readiness`, 실기기 검수 대기)
- 목적: 새 기능 없이 코드 정리, 보안·안정성 감사, 회귀 시험으로 v1.0 출시 후보를 확정. 수치·조건·남은 후보는 `docs/qa/launch-verification.md` 7절.
- 변경 파일: 삭제 24개와 CSS 36개 정리, `personalBackup.ts`, `agent/wardrobeUsage.ts`, `closet.css`, `outfitLayout.ts`(`readPhoto`), `thumbnailGeometry.ts`, `LookThumbnail.tsx`, `OutfitCanvas.tsx`, `SpaceHome.tsx`, `living/Canvas.tsx`, `living/Weighted.tsx`, `agent/contextChat.css`, `ui/wardrobeSpace.css`, `service-check.mjs`, `scripts/webkit-flow/`.
- 구현: Safari 엔진에서 갤러리 옷 사진이 사라지고 저장한 코디가 잘리던 결함(운영에도 있음), 깨진 백업이 화면을 비우던 결함, 자주 입은 옷 질문, 가로 화면 겹침, 색 이름 넘침 수정. 화면에서 `<img>`를 캔버스로 읽을 때는 `readPhoto`를 쓴다(Safari는 `load` 뒤에도 사진이 비어 있을 수 있다).
- 테스트 결과: lint(경고만), typecheck, `npm test`, `build:alpha`, `test:flow` 8개, `test:webkit` 22단계 통과.
- 미해결: 실제 iPhone 전부 미검증, 저장 순간 긴 프레임, 영수증 등록 화면이 앱에서 열리지 않음(운영도 같음), 개발 도구 `tar` 경고. `htmlparser2` 12 갱신은 `17d8a80`에서 완료(`docs/qa/launch-verification.md` §7). 외부 AI를 켜려면 인증과 공용 한도가 먼저다. `npm test`는 `docs/ai/eval-product-links.json`과 `research/ml02-learning-pipeline/fixtures/session_fixture.json`을 다시 쓰므로 커밋 전에 되돌린다.
- 현재 커밋: 이 항목을 담은 커밋. 다음 작업: 실기기 검수 → AI 실행 구조 결정 → 승인 뒤 `docs/release/v1.0.md`로 운영 배포.

### 2026-12-24 · v1.0 출시 후보 (`polish/release-readiness`, 실기기 검수 대기)
- 목적: 기능 추가 없이 마지막 결함 수정, 코디에 쓰인 옷 삭제, AI 실행 구조 비교, 실기기 검수표, 백업·롤백 준비.
- 변경 파일: `productEvidence.ts`(`placements`, `archived`), `storage.ts`(`removeGarments`), `availability.ts`, `useRecordedGarments.ts`, `Closet.tsx`, `GarmentDetail.tsx`, `GarmentForm.tsx`, `LookDiary.tsx`, `TripWorkspace.tsx`, `agent/ShoppingReview.tsx`, `ui/choices.tsx`, `main.tsx`, `agent/contextChat.css`, `inference/pixels.ts`, `ui/focused.css`, `ui/registration.css`, `scripts/wardrobe-data-check.mjs`.
- 구현: 기록에 쓰인 옷은 옷장에서만 빠지고 기록에는 남음, 다시 넣기, 모의 키보드에서 가려지던 입력칸 3곳, 배경 분리가 끝없이 기다리던 경우, 가로 화면 겹침, 버튼·스위치 모양, 옷장 코디 창의 저장 버튼 윗부분 4px 잘림(`ui/wardrobeWorkspace.css`).
- 테스트 결과: lint(경고만), typecheck, `npm test`, `build:alpha`, `wardrobe-data-check`, 화면 시험 320·390·1280px, 운영 버전으로 되돌리기 시험 통과. 조건은 `docs/qa/launch-verification.md` 6절.
- 미해결: 실제 iPhone 전부 미검증(`docs/release/iphone-checklist.md`), 저장 순간 긴 프레임, 성능 재측정, 외부 AI 품질. 대화에서 지난 착용을 물으면 뺀 옷 이름은 나오지 않는다(달력에는 보인다). Hobby 플랜은 바로 직전 배포로만 되돌릴 수 있다.
- 현재 커밋: 이 항목을 담은 커밋.
- 다음 작업: 사용자 실기기 검수 → AI 실행 구조 결정(`docs/ai/provider-comparison.md`) → 승인 뒤 `docs/release/v1.0.md` 절차로 운영 배포.

### 2026-12-24 · 출시 준비 (`polish/release-readiness`, Preview 검수 대기)
- 목적: iPhone에서도 실제 AI를 쓸 수 있는 구조, 분리 정확도, 삭제·교체·중복·백업 정합성, 전 화면 마무리. 수치와 조건은 `docs/qa/launch-verification.md`.
- AI: 서버 경유 답변(`server/llmProxy.js`, `api/llm/`), 동의 스위치(`agent/FlowLinks.tsx`), 홈 대화 연결(`agent/AgentBrief.tsx`, `agent/useModelRouter.ts`). `LLM_MODEL`이 없어 Preview에서는 아직 꺼져 있다. 적게 입은 옷 질문은 착용 기록으로 답한다(`agent/llm/tools.ts`, `adapters.ts`).
- 데이터: 여러 벌 삭제(`Closet.tsx`, `storage.ts`), 중복 사진 즉시 안내(`GarmentForm.tsx`), 사진 교체 시 색·이름 갱신, 사진을 한 장씩 읽고 쓰는 백업(`backup.ts`, `personalBackup.ts`).
- 분리: 일부만 남은 결과를 확인 대상으로 표시, 조각 제거, "다르게 분리하기"(`inference/pixelJobs.ts`, `photoTools.ts`).
- 디자인: 여행 날짜 칸·편집 버튼, 기록·설정 제목 기준선, 본문 줄바꿈(`ui/travel.css`, `ui/archive.css`, `ui/identity.css`, `ui/reactive.css`, `settings.css`, `style.css`).
- 테스트: lint, typecheck, `npm test`, build:alpha, `scripts/wardrobe-data-check.mjs`, Chrome 화면 시험, 이 Mac의 WebKit.
- 미해결: 서버 AI 활성화(사용자 결정), 운영에 켜기 전 인증·공용 한도, 같은 색 천 위의 옷, 실제 iPhone 전 항목 미검증.
- 현재 커밋: 이 항목이 포함된 커밋. 다음 작업: AI Gateway 결정, iPhone 확인, 운영 반영 여부 결정.

### 2026-12-23 · 완성도 2단계 (`polish/release-readiness`, Preview 검수 대기)
- 목적: 디자인 정밀도, 의도별 생성형 UI, 의류 인식 검증, 모션 재평가. 수치와 측정 조건은 모두 `docs/qa/phase2-verification.md`.
- AI: 설치된 로컬 모델만 선택(`agent/llm/adapters.ts`, `runtimes.ts`), 규칙 답과 AI 답 표시 구분, 규칙이 답할 수 있으면 먼저 답한다(`agent/ContextChat.tsx`).
- 생성형 UI: `agent/InsightBlocks.tsx`(코디 교체, 배색 대 실제 옷, 착용 달력, 옷장 연결 지도), `agent/BlockView.tsx`(날짜별 여행과 준비물), `agent/wardrobeLinks.ts`.
- 인식: `inference/sceneLight.ts`(색 추정), 뒤집은 사진으로 두 번째 판정(`photoTools.ts`), 신발 한 켤레 묶기와 배경 주름 제거(`inference/regions.ts`, `scanRegions.ts`).
- 디자인: 화면 좌우 기준선을 `--shell-gutter` 하나로 통일, 홈 로고 위치, 등록 시트, 44px 버튼, 데스크톱 하단 띠.
- 모션: 분리 동작 560ms, 되돌리기 연속성(`ui/PhotoLift.tsx`).
- 테스트: lint, typecheck, `npm test`(새 `scripts/insight-check.mjs` 포함), build:alpha, Chrome 전체 흐름, WebKit 화면 8개와 등록·저장.
- 미해결: 무늬 배경의 여러 벌 분리(장면 정확도 32/60), 같은 색 천 위의 옷, 처음 보는 문장 이해(규칙 16/32, 모델 결합 22/32), 개인정보 보호 브라우징 저장 불가.
- 현재 커밋: 이 항목이 포함된 커밋. 다음 작업: 실제 iPhone 확인, 운영 반영 여부 결정.

### 2026-12-23 · UI·모션·생성형 UI (`polish/release-readiness`, Preview 검수 대기)
- 사용자 요청: "ui 최고 성능으로 제너레이트 ui 모션 등등 적용해서 가장 예쁘게". 기존 브랜드와 모션 토큰 안에서 핵심 순간에 적용했다. 새 라이브러리·유료 서비스 없음.
- 등록(`ui/PhotoLift.tsx`): 분리된 옷이 사진 속 실제 위치(`photoTools`의 `frame`)에서 시작해 배경이 물러난 뒤 제자리로 떠오른다. "원본과 비교"는 같은 길을 되돌아간다. 추천 칩이 앞으로 이동하고, 읽은 색이 이름 옆에 놓인다. 저장하면 옷이 내 옷 탭으로 날아간다(`fly` 재사용).
- 촬영(`Capture.tsx`, `closet.css`): 셔터 순간 표시, 찍은 사진이 필름에 내려앉음.
- 생성형 UI(`agent/contextChat.css`): 대화 답변 블록이 조립되듯 나타난다(옷이 하나씩 모임, 후보·상품·여행 날짜는 차례로, 배색은 위에서 채워지고 착용 막대가 자람). 새 답변에 한 번만 재생. 답변 카드는 불투명하게 바꿔 뒤의 옷 사진이 비치지 않는다.
- 정리: 등록과 의류 상세의 하단 버튼 영역에 보이던 사각형 배경 제거, 상세 보조 버튼 3개를 한 줄로.
- 테스트: 320·390·844×390·1280 가로 넘침 없음, `prefers-reduced-motion`에서 이동 없음. CPU 4배 제한에서 옷 떠오르기 p95 16.8ms, 저장 비행 최대 33ms, 50ms 초과 0. 첫 로딩 수치는 이전과 같은 수준(전송량 +23KB). lint 오류 0·typecheck·npm test·build:alpha 통과. 모두 Mac headless Chrome 결과다.
- 미해결: 실기기 프레임·Safari 렌더링 미검증. 배색·착용 기록·여행 블록의 모션은 규칙만 넣었고 화면으로는 코디와 저장 코디 블록을 확인했다.
- 다음 작업: iPhone에서 움직임 속도 확인 후 조절.

### 2026-12-23 · 출시 준비: 카메라와 사진 등록 (`polish/release-readiness`, Preview 검수 대기)
- 목적: 전체 감사 후 매일 쓰는 데 가장 크게 막히는 카메라·등록 흐름부터 수정.
- 변경 파일: `Capture.tsx`, `scanMeter.ts`, `closet.css`, `RegistrationSheet.tsx`, `GarmentForm.tsx`, `ui/registration.css`, `ui/choices.tsx`, `ui/flatHome.css`, `domain.ts`(`categoryLabel`)와 분류를 표시하는 화면들.
- 구현: 보이는 영역만 저장, 가로 배치, 끊김·거부 복구, 전후면 전환, 다시 찍기, 바로 등록 화면, 종류 한 번 선택, 저장 불가 이유, 자동 이름, 가로 홈 옷 크기.
- 테스트: lint 오류 0, typecheck, `npm test`, build:alpha 통과. 수치와 전후 화면은 [docs/qa/release-readiness](qa/release-readiness/README.md).
- 종류 추천(사용자 승인): CC0 사진(`alexeygrigorev/clothing-dataset-small`)으로 학습한 작은 분류기 `inference/kindModel.ts`·`kindModel.json`(32KB). 시험용 372장 중 78%에 추천, 그중 95.5%에 정답 포함. 추천 칩만 앞에 놓고 선택은 사용자가 한다. 사진은 저장소에 없다. 재현 `scripts/extract-kind-features.mjs` → `scripts/train-kind-model.py`.
- 미해결: 실기기 전부 미검증. 가방은 학습 사진이 없어 추천하지 않는다. 아우터·원피스·액세서리는 시험 사진이 적다. 로딩 속도는 그대로다.
- 다음 작업: Preview에서 iPhone 확인 후 운영 반영 여부 결정.

### 2026-12-17 · 스타일링 화면 후속: 하단 탭 숨김, 조절 아이콘, 집기 (`codex/bello-scan`, Preview 검수 대기)
- 사용자 요청: 직접 코디에서 하단 탭(내옷·bello·캘린더)이 거슬림 · 옷 바꾸기/아래로 내리기를 아이콘 액션으로 · 옷이 비뚤게 집힘(직접 코디·옷장).
- 하단 탭: `direct`·`edit-look`에서 숨김(`main.tsx`). 나가기는 상단 뒤로. 비운 높이는 캔버스가 차지(`ui/garmentTools.css`, 최대 700px). 옷장 작업 공간 안 코디 편집은 그대로.
- 조절: 글자 버튼(작게·크게·회전·맨 앞으로) → 아이콘+짧은 라벨 5개(작게·크게·회전·앞으로·뒤로). "뒤로"는 새 동작: 고른 옷을 맨 아래 층으로, 나머지는 한 층씩 위로(음수 층 없음). 조절 중에는 실제 층 순서를 보여 줌(선택 들어 올림 해제).
- 집기: 캔버스 옷에 `touch-action:none`·롱프레스 콜아웃 차단(iOS에서 끄는 중 페이지가 스크롤되며 드래그가 끊기고 옷이 비껴 따라가던 가능성), 끄는 옷은 맨 위 층, 들어 올림을 수직으로만(그림자 좌우 치우침 제거, 1.07→1.04).
- 재현: headless Chrome 마우스·터치(CDP) 드래그 모두 회전 0°로 기울어짐은 재현 못 함. 옷장 → 함께 코디 전환도 기울지 않음. **실기기 확인 필요(미검증)**.
- 검증: 390·320 가로 넘침 없음, 조절 바 넘침 없음, 앞으로/뒤로 층 값 확인, 옷장 작업 공간 회귀, lint 오류 0·typecheck·build:alpha·npm test 통과.

### 2026-12-17 · 스타일링 대표 화면 (직접 코디 `#/direct`, `codex/bello-scan`, Preview 검수 대기)
- 목적: UI/UX 디자인 시스템 명세의 1차 범위. 공통 토큰·모션을 정리하고 스타일링 화면 하나만 실제로 다듬는다. 다른 화면 확장은 사용자 승인 후.
- 검토에서 찾은 문제: ① 옷을 고르면 나머지가 `opacity .7`로 물러나 겹친 옷이 비쳐 보임(청바지 위에 가방 반쪽이 어둡게, 셔츠 소매 너머로 재킷) ② 저장이 아이콘 하나뿐이라 주 동작이 보이지 않고 저장됐는지 알 수 없음 ③ 도구 바의 옷 이름이 "워시드 데님 트..."로 잘림 ④ 교체 후보를 넘기거나 교체를 확정하면 옷이 순간 바뀌어 무엇이 바뀌었는지 놓침(Change blindness) ⑤ 고른 옷이 다른 옷 뒤에 있으면 가려진 채 선택됨(옷장 작업 공간의 코디 편집에서 니트 뒤 셔츠).
- 토큰: `ui/brand.css`에 `--motion-exit`·`--motion-settle`·`--motion-stagger`·`--recede` 추가. `ui/motionTokens.ts`가 JS 쪽 단일 출처(SPRINGS 재노출, DURATION·EASE_IN 추가, CSS 값과 같은 수).
- 구현 (`OutfitCanvas.tsx`, `ui/garmentTools.css`, `ui/stylingDock.css`):
  - 물러남은 투명도 대신 채도·대비만 낮춤(`--recede`). 겹친 사진이 비치지 않는다.
  - 도구가 열린 동안 고른 옷이 맨 위로 올라옴(바가 닫히면 원래 층으로, 지속 변경은 기존 "맨 앞으로").
  - 저장: 검은 primary 알약 버튼 "저장" → 저장 중 원으로 닫힘(기존 Morph) → 캔버스가 저장본과 같으면 "✓ 저장됨"(Pearl). 다시 편집하면 "저장"으로 돌아옴. 고정 폭 78px라 헤더가 움직이지 않음.
  - 도구 바: 이름 두 줄까지, 도구 칸 46px(터치 44px 이상), 라벨 11px. 바 높이를 안내 줄과 같은 52px로 고정(이전 1px 흔들림 제거). 도구가 30ms 간격으로 차례로 나타남.
  - 새로 들어온 옷(교체 확정·추가)과 교체 후보만 페이드·스케일로 들어오고, 그대로인 옷은 움직이지 않음. 첫 화면은 애니메이션 없음. 감속 모드에서는 모두 정지.
- 적용 안 함: Fling·Card stack·Squash(이 화면에 해당 조작 없음), 배경·장식 모션, 새 기능.
- 검증 (컨테이너 headless Chrome, 빌드본, 샘플 옷장): 320·390·데스크톱 1280에서 가로 넘침 없음, 바 높이 52=52, 비선택 옷 opacity 1, 저장 → 저장됨 → 편집 후 저장 복귀, 빠른 연속 탭(옷 6회·저장 2회) 오류 없음, 교체 후보 전환 10% 속도 프레임 확인, 옷장 작업 공간 안 코디 편집 회귀 확인. lint 오류 0·typecheck·build:alpha·npm test 통과(calendar-state-check는 임시 폴더 정리 경합으로 한 번 실패, 재실행 통과).
- 미해결: 샘플 옷장에서 "다른 코디"는 바꿀 보유 옷이 없어 변화 없음(기존 동작) — 실제 옷장에서 순차 등장 미확인. 교체 확정 직후 캔버스가 0.45초 동안 원래 높이로 커지며 도구 줄이 함께 내려옴(기존 전환). 여행 화면의 50% 물러남도 같은 비침 문제가 있을 수 있음(이번 범위 밖). 320px에서 긴 옷 이름은 두 줄에서 잘림. 실기기·Safari 미검증.

### 2026-12-17 · 모션 레퍼런스 적용 (`codex/bello-scan`, Preview 검수 대기)
- 참고: 사용자가 보낸 모바일 모션 용어 레퍼런스(Morph, Rolling numbers, Staggering, Origin awareness, Lift and blur, Fling, Squash and stretch 등).
- Morph: 공통 `Button`에 `busy`를 넘기는 primary 버튼은 그 자리에서 원으로 닫히며 스피너가 됨(clip-path만 바뀌어 레이아웃 고정). 여행·코디 저장 아이콘은 스피너 → 체크.
- Origin awareness + Staggering: `DropdownMenu`가 누른 ⋯ 버튼 위치에서 커지며 열리고, 항목이 30ms 간격으로 차례로 나타남(ui/choices.tsx `originFrom`, ui/system.css).
- Fling: 바텀시트·채팅 닫기 기준을 `ui/motionTokens.ts` 하나로(64px 또는 0.65px/ms 플릭).
- Rolling numbers: 옷장 작업 공간 벌 수, 저장 코디 개수, 여행 준비물 챙김 수.
- Lift and blur: 여행 코디에서 고른 옷은 4px 떠오르고 나머지는 50%로 물러남. Squash: 고정 핀이 한 번 눌렸다 자리 잡음.
- 캘린더 월 이동: 이동한 방향에서 새 달이 밀려 들어옴(같은 달 날짜 선택은 움직이지 않음).
- 적용 안 함: 카드 스택(이미 끝 저항 있음), Change blindness·Shared element(기존 유지), Squash의 버튼 전체 적용(12-08 모션 절제 방침).
- 검증: 컨테이너 headless Chrome에서 빌드본을 320·390·430으로 렌더링, 애니메이션 10% 속도 캡처로 모프·메뉴·캘린더 전환 프레임 확인. lint(오류 0, 경고 16)·typecheck·build:alpha·관련 테스트 통과. 실기기·Safari 미검증.

### 2026-12-15 · 품질 검토 3건 수정 + 채팅 점·페이지 도트·당겨서 새로고침 → 운영 배포 (`codex/bello-scan`)
- 커밋: 032f11c(e96ecfa 이후 로컬 작업 일괄), 9fed64a(3건 수정), c810dbe·이번 커밋(추가 3건).
- 3건: 여행 고정 핀 배지(LookThumbnail `pinned`, 여행만 전달), 기록 날짜 헤더 `min-height:44px`(20px 점프 제거), 여행 의류 최소 44×44 터치 영역.
- 추가: 채팅 대기 중 세 점(ui/TypingDots.tsx, reduced-motion 정지), 저장 코디 페이지 도트(9개 이하, 초과 시 숫자 유지), 홈·옷장·기록 탭 맨 위에서 당겨서 새로고침(ui/PullToRefresh.tsx, 터치 전용, 시트·채팅·작업 공간·가로 드래그 영역 제외, touchcancel은 새로고침 안 함).
- calendar-state-check를 선택일 채움(렌즈 없음) 기준으로 갱신.
- 검증: 깨끗한 설치(Linux)에서 lint(경고 16, 오류 0)·typecheck·build:alpha·npm test 전 항목 통과(infra-check는 python-hcl2 없어 생략). Vercel Preview 실제 렌더링으로 날짜 헤더 고정, 핀 배지 유지, 의류 터치 충돌 없음, 페이지 도트·드래그 연동, 당겨서 새로고침(카드 위 무시, 짧게 당기면 복귀), 채팅 세 점 표시 확인(375·390 에뮬레이션).
- 미검증: iPhone Safari·실기기 터치, 320·430·데스크톱 전체 회귀, 옷장 작업 공간 개선과 모션 통일(이번 범위에서 미착수).
- 로컬 주의: 작업 폴더 `node_modules/react-icons/pi/index.d.ts` 누락으로 로컬 typecheck가 실패함 → `npm ci`로 복구.
- 운영 롤백 지점: `dpl_5Q9bdrmwasGQGLxxyAsqkLESYapQ`(54554a6).

### 2026-12-15 · 선택 상태 정리 (e96ecfa 기반 로컬)
- Calendar, LookDiary, recordStack에서 선택일만 채우고 오늘은 윤곽으로 구분. 날짜 변경 시 같은 여행 사진 DOM 유지.
- TripWorkspace, travel.css에서 의류 도구를 코디 아래로 이동. WardrobeWorkspace와 해당 CSS에서 중복 × 제거, 개별 사진 및 전체 해제 분리.
- Chrome 샘플 검증. 날짜 반복 선택 320/390/900, 여행 선택일 유지, 여행 편집 320/480, 옷장 390에서 5벌→4벌→전체 해제. 실기기와 Safari는 후속 검증 필요. 운영 배포 없음.


### 2026-12-15 · 옷장과 기록 화면 (e96ecfa 기반 로컬)
- LivingWardrobe 분류 안 개별 카드, LookDiary 여행 일정과 코디 병렬 표시, ContextChat 입력과 패널 전환 조정. TripWorkspace는 날짜별 day 슬롯으로 통합, journeys의 준비물 계산은 화면에서 day만 요청. 기존 밤 기록은 보존.
- Chrome 샘플에서 상의 진입, 캘린더 대화 열고 닫기, 날짜 변경, 320px 준비물 확인. 여행 예보는 테스트 데이터. build:alpha, lint(경고 16개), travel-records-check 통과. 실제 휴대폰과 실시간 예보 미검증.

### 2026-12-15 · 기록 화면과 하단 탭 (e96ecfa 기반 로컬)
- ui/appSurface.css에서 옷장과 기록 스크롤 영역을 탭 위로 분리. ContextChat에서 가로세로 비율이 달라지는 공유 모션 제거. TripWorkspace 여행 준비물은 날짜별 코디 편집 메뉴로 이동. RecordStack 드래그 임계값과 카드 깊이를 조정하고 가로 휠 지원.
- Chrome 샘플에서 390px 좌우 50px 드래그, 가로 휠, 상세 열기, 캘린더 대화 닫기와 320px 여행 준비물 열기 확인. build:alpha, lint 통과. 실기기 터치 및 트랙패드 관성 추가 검증 필요.

### 2026-12-15 · 홈 플랫레이 (e96ecfa 기반 로컬)
- SpaceHome, spaceEngine, ui/flatLay.ts, ui/flatHome.css에서 등록 사진 비율을 유지하고 정지 위치를 고정. AgentBrief와 OutfitTools에서 입력을 보존하며 선택 편집 바로 전환. HomeWeather의 지역 설정에서 상세 날씨 확인 가능.
- Chrome 샘플 320/390/1280에서 선택 전후 옷과 하단 위치 동일. 고정·해제·교체·코디 제거·AI 입력 진입, Enter/Escape 및 초안 유지 확인. flat-lay-check 12건, build:alpha와 lint(경고 16) 통과. 개인화 재검사 16건 통과(추천 14.3ms).
- 실제 폰의 터치와 사용자 사진 배치는 추가 검증 필요. 사진 접기 변환 및 배포 제외.

### 2026-12-15 · 로컬 백업 안정성 (e96ecfa 기반 로컬)
- storage.ts와 backup.ts에서 중복 사진 병합 시 착용 기록에도 ID 매핑 적용. personalBackup.ts에서 기록 구조 검사 및 기기 기록 우선 병합, Settings.tsx에서 부분 복원 안내.
- backup-check.mjs 새 Chrome 프로필에서 기존 연결 오류 재현 후 복원·저장 실패 재시도·재내보내기 통과. build:alpha 및 lint(경고 16) 통과. personal-intelligence-check의 백업 병합 통과, 고부하 환경 추천 성능 298.3ms 및 208.9ms로 80ms 기준 실패. 두 저장소 간 원자적 복원, 실기기, 클라우드는 미검증. 다음 후보는 성능 점검. 배포 없음.

### 2026-12-15 · 오늘의 코디 다양성 검증 (e96ecfa 기반 로컬)
- dailyLooks.ts 대안 순서 및 원피스 외 조합 보완, SpaceHome.tsx 선택 키를 의류 조합으로 변경. scripts/daily-quality-check.mjs 32조건 96개 중 기본 의류 반복 23→0. 상세 기준은 BELLO-ROADMAP.md 참고.
- daily-looks, comfort, wardrobe-usage 검사와 lint(경고 16), build:alpha 통과. Chrome 390×844 샘플 데이트 조건 두 번째 코디 선택과 새로고침 유지 확인. 실제 만족도, 실기기 미검증. 다음 후보는 저장·복구 검사. 운영 배포 없음.

### 2026-12-15 · 연속 촬영 검증 (e96ecfa 기반 로컬)
- scanMeter.ts에서 화면 전체 밝기 변화량을 빼고 색·윤곽 잔차로 중복을 검사한다. 낮은 대비라도 경계가 충분하면 통과시킨다.
- scripts/scan-meter-check.mjs, scan-batch-check.mjs와 scan-capsule.rgba.gz, multi-scan-check.mjs, scan-match-check.mjs, build:alpha, lint(경고 16) 통과. 합성 누락 5→0, 중복 14→0. Chrome 가상 카메라 2장 검토 진입. 직접 WebP 해독 실패와 네트워크 오류, 측정 조건은 BELLO-ROADMAP.md 참고. 실기기 등록과 실제 추천 수락률 미검증. 배포 없음.

### 2026-12-15 · 20단계 추천 제외 사유 확인 (e96ecfa 기반 로컬)
- lookEngine.ts의 추천 후보 필터와 분류별 정렬을 공유해 agent/wardrobeUsage.ts에서 현재 조건을 설명한다. shoppingIntelligence.ts의 예상 활용도 표시 회귀도 복구했다.
- scripts/wardrobe-usage-check.mjs, build:alpha(타입 포함), lint(경고 16), 격리 복사본 npm test 통과. python-hcl2 부재로 infra-check 생략. Chrome 샘플 390×844 세탁 중 표시와 1280×844 복수 후보 응답, 선택 유지 확인.
- 과거 추천 추적 및 실기기 검증은 미완료. 추가 기능보다 실기기 10벌 등록과 실제 착용 전환 검증을 우선 제안한다. 배포 없음.

### 2026-12-15 · 19단계 구매 전 대체 가능 조합 확인 (e96ecfa 기반 로컬)
- shoppingIntelligence.ts와 agent/ShoppingReview.tsx에서 후보만 바꿀 수 있는 조합 수와 대체품 착용일을 안내한다. 단순 용도 중복과 부분 대체만으로 구매 불필요 판정을 내리지 않는다.
- scripts/shopping-intelligence-check.mjs, wardrobe-usage-check.mjs, lint, typecheck, Vite 메모리 빌드 통과. Chrome 샘플 390×844와 1280×900에서 가로 넘침 없이 3개 조합과 두 번째 선택을 확인했다. 디스크 부족으로 전체 테스트 및 배포 빌드는 미검증. 사진 비교는 테스트 입력으로 확인했고 실제 촬영은 미검증. 다음 후보는 추천 제외 사유 안내.

### 2026-12-15 · 18단계 활용도와 덜 입은 옷 추천 (e96ecfa 기반 로컬)
- dailyLooks.ts의 30일 착용일 집계를 agent/wardrobeUsage.ts와 공유한다. AgentBrief.tsx에서 홈 적용, ContextChat.tsx에서 제안만 한다.
- scripts/wardrobe-usage-check.mjs, daily-looks-check.mjs, comfort-check.mjs, wardrobe-search-check.mjs, wear-today-check.mjs, lint, build:alpha(타입 포함), 격리 npm test 통과. python-hcl2 미설치로 infra-check 제외.
- Chrome 샘플 390×844에서 2/21개 10%와 스커트 포함 다섯 품목 홈 반영 확인. 실제 기기 및 대규모 옷장 성능은 미검증. 다음 후보는 추천 제외 사유 안내.

### 2026-12-15 · 17단계 착용감 반영 (e96ecfa 기반 로컬)
- agent/comfortReport.ts와 agent/useWearToday.ts에서 오늘 착용한 조합에 피드백을 붙인다. styleJournal.ts와 outfitHarmony.ts에서 타입을 확장하고 LookDiary.tsx에서 옷 구성이 달라지면 피드백을 초기화한다.
- wearComfort.ts와 lookEngine.ts에서 조합과 날씨를 비교하고 agent/outfitAgent.ts 및 agent/AgentBrief.tsx에서 걷기 요청과 착용감을 전달한다.
- 임시 캐시 119개 정리 후 lint, build:alpha(타입 포함), scripts/comfort-check.mjs, wear-today-check.mjs, wardrobe-search-check.mjs, 격리 npm test 통과. python-hcl2 미설치로 infra-check 제외.
- Chrome 샘플 390×844에서 세 가지 피드백 저장·새로고침 및 피드백만 삭제 후 착용 기록 유지 확인. 첫 캡처에서 이전 대화 위치가 보여 마지막 답변까지 스크롤해 다시 촬영. 실기기와 장기 추천 정확도 미검증. 다음 후보는 대화 스크롤 및 추천 이유 점검.

### 2026-12-14 · 16단계 오늘 착용 보고 (e96ecfa 기반 로컬)
- agent/wearToday.ts, useWearToday.ts, AgentBrief.tsx, ContextChat.tsx에서 명시적인 착용 보고를 look.wear에 연결했다. 개인화는 기존 캘린더 기반 모델을 사용한다.
- scripts/wear-today-check.mjs, wardrobe-search-check.mjs, lint, build:alpha(타입 포함), 격리 npm test 통과. python-hcl2 미설치로 infra-check 제외. Chrome 390×844 및 1280×960 샘플 홈에서 두 번 보고 후 새로고침, 기록 한 건 및 5개 ID·대표색 유지 확인.
- 실제 기기, 다른 화면에서의 보고 및 장기 추천 품질 미검증. 다음 후보는 기록한 코디의 착용감 피드백.

### 2026-12-14 · 15단계 선택 조합 홈 적용 (e96ecfa 기반 로컬)
- agent/completePair.ts, AgentBrief.tsx, ContextChat.tsx에서 직전 추천 두 벌과 기존 고정 조건을 검증하고 보유 옷으로 나머지를 채운다. 적용 전 복원 기록을 남긴다.
- scripts/wardrobe-search-check.mjs, lint, build:alpha(타입 포함), 격리 npm test 통과. python-hcl2 미설치로 infra-check 제외. 샘플 Chrome 모바일 홈과 데스크톱 착용 기록 대화에서 두 번 교체 후 적용, 새로고침 후 다섯 ID 유지 확인.
- 실기기 및 되돌리기 조작 미검증. 다음 후보는 적용한 조합의 대화형 착용 기록.

### 2026-12-14 · 14단계 대화에서 추천한 옷 교체 (e96ecfa 기반 로컬)
- agent/wardrobeFollowup.ts, AgentBrief.tsx, ContextChat.tsx, Conversation.tsx에서 검색 후 추천한 두 벌을 홈 코디와 분리해 수정한다. 기준 ID와 이전 후보, 제외 날짜, 페미닌 조건을 다음 응답으로 전달한다.
- node scripts/wardrobe-search-check.mjs, lint, build:alpha(타입 포함), 격리 npm test 통과. python-hcl2 미설치로 infra-check 제외. Chrome 샘플에서 모바일 연속 교체, 데스크톱 전날 착용 제외 확인.
- 실기기 미검증. 다음 후보는 선택한 조합을 홈 코디로 연결하는 기능.

### 2026-12-14 · 13단계 검색 결과에 이어서 추천 (e96ecfa 기반 로컬)
- agent/wardrobeFollowup.ts, wardrobeSearch.ts, AgentBrief.tsx, ContextChat.tsx, Conversation.tsx에서 직전 검색 결과와 번호 선택을 연결했다. 현재 코디를 수정하지 않는다.
- scripts/wardrobe-search-check.mjs, lint, build:alpha(타입 검사 포함), 격리 npm test 통과. python-hcl2 미설치로 infra-check 제외. Chrome 샘플 모바일 단일 및 데스크톱 2번 선택 확인.
- 실기기와 개인 데이터 미검증. 다음 후보는 기준 옷을 유지한 대안 추천.

### 2026-12-14 · 12단계 옷장 검색
- agent/wardrobeSearch.ts를 AgentBrief와 ContextChat에 연결했다. 한국어 규칙 기반이며 별도 모델 호출은 없다.
- node scripts/wardrobe-search-check.mjs, Chrome 모바일 샘플에서 지난달 청바지 한 벌 표시 확인. 개인 데이터와 실기기는 미검증.

### 2026-12-14 · 로드맵 11단계 (로컬, 미배포)

inference/garmentFeatures.ts, photoTraits.ts, outlineModel.json에서 윤곽과 반복 무늬를 분석한다. pixelJobs.ts → photoTools.ts → GarmentForm.tsx에서 사용자 확인 후 빈 분류와 스타일을 채운다. scripts/build-outline-model.mjs 재생성 결과가 기준 JSON과 일치했다. scripts/photo-traits-check.mjs에서 한 개씩 제외해 정답 8, 보류 13, 오답 0. Chrome 샘플에서 일자형 적용과 다음 사진 초기화 확인. 실사진 일반화 미검증.

build:alpha, lint 통과(경고 있음). 격리 npm test 중 style-engine 116.1ms로 중단, 단독 및 해당 단계부터 나머지 재실행 통과. python-hcl2 부재로 infra-check 생략.

### 2026-12-14 · 로드맵 10단계 (로컬, 미배포)

GarmentForm.tsx와 intakeTags.ts에서 신규 등록 시 사진·이름과 현재 옷장의 동명 의류를 참조한다. 수동 수정 및 빈 값 우선. ui/registration.css에서 펼친 입력란이 저장 버튼에 가려지지 않도록 했다. 기존 등록 데이터 변경 및 모델 재학습 없음.

scripts/intake-tags-check.mjs, lint, build:alpha, 격리 복사본 npm test 통과. 경고 있음. python-hcl2 미설치로 infra-check 생략. Chrome 샘플에서 입력·수정·제거·다음 사진 확인. 개인 데이터 저장 및 실기기 미검증.

### 2026-12-14 · 로드맵 9단계 (로컬, 미배포)

scanMatch.ts와 useScanIndex.ts에서 밝기와 기울기를 보정하고 inference/regions.ts와 scanRegions.ts에서 색 차이가 큰 좁은 접촉 영역을 나눴다. scripts/scan-match-check.mjs에 회전·노출·접촉·오분리 검사를 추가했다. 합성 84건 정답 29→81, 오인 4→0, 보류 3건. Chrome 후보 검토에서 세 영역 중 두 이름 확인. 독립 실사진·실기기 미검증.

lint, build:alpha, 격리 복사본 npm test, scan-match-check, multi-scan-check, scan-meter-check 통과. 기존 경고가 있고 python-hcl2 부재로 infra-check 생략. 조건과 한계는 docs/BELLO-ROADMAP.md 참조.

### 2026-12-14 · 로드맵 8단계 (로컬, 미배포)

Capture.tsx와 MultiScanEditor.tsx에 scanMatch.ts, useScanIndex.ts 기반 색·윤곽 비교를 연결했다. 선택적 제외와 복구는 ui/multiScan.css 및 편집기의 기존 선택 상태를 사용한다. 자동 삭제나 자동 등록은 없다.

빌드와 lint 통과(경고 있음). 안내 문구 정리 후 Chrome 가상 카메라에서 합성 3벌 비교와 제외·복구를 재확인했다. scan-match-check, multi-scan-check, scan-meter-check 통과. 빌드 병행 시 shape-engine 10.21ms로 실패 후 단독 및 격리 복사본 npm test 재실행 통과. python-hcl2 부재로 infra-check 생략. 실물·기기별 정확도 미검증.

### 2026-12-14 · 로드맵 7단계 (로컬, 미배포)

shoppingIntelligence.ts에서 후보별 추천 조합을 같은 구성의 보유 옷 대안과 연결했다. agent/ShoppingReview.tsx와 agent/shoppingReview.css에서 조합 선택·부족 품목 안내를 추가했다. scripts/shopping-intelligence-check.mjs에 대체·중복·착용 불가·빈 옷장 검증을 추가했다.

격리 복사본 npm test 통과. 추가 구매 테스트와 build:alpha, lint 통과(경고 있음). Chrome 샘플로 390px 및 1280px 확인. 추천 목록 크기는 신규 코디 수와 다르다. 실기기 및 운영 미검증.

### 2026-12-14 · 로드맵 6단계 (로컬, 미배포)

SpaceHome과 learning에서 비교·선택·교체·착용을 구분하고 옷장별로 기록한다. PersonalRanking에서 결과를 확인하고 Settings에서 추천 학습만 초기화한다. core/ml/bayesPairwise.ts에서 반복 선호 학습 시 과도한 가중치 갱신을 줄였다.

build:alpha, daily-learning-check, personal-ranker-check, daily-looks-check, availability-check 및 별도 fixture 경로의 learning-check 통과. Chrome 샘플에서 선택과 초기화 확인. 실사용 효과와 실기기 검증은 남아 있다. 다음은 구매 전 비교다.

### 2026-12-14 · 5단계 오늘의 코디
SpaceHome.tsx의 기존 다른 코디 버튼에 비교 시트(ui/dailyLooks.css)를 연결했다. dailyLooks.ts와 lookEngine.ts에서 계획·외출 목적·유효한 날씨·착용 빈도·색 차이로 최대 세 조합을 고른다. daily-looks, availability, conversation, collaborative-styling, reference-styling 검사 통과. Chrome 샘플에서 기록 유무에 따른 표시, 적용과 새로고침 확인. 실기기와 실시간 예보는 미검증. 배포 없음.

### 2026-12-14 · 스캔 화면 개선 및 4단계
MultiScanEditor와 scanRegions에 실루엣 표시 및 편집 모드 적용. availability.ts, studio.tsx, GarmentDetail, lookEngine, 홈·옷장·여행·대화에 착용 가능 상태 반영. Chrome 390×844에서 스캔 편집 후 두 벌 검토와 세탁 상태 복귀 확인. multi-scan, scan-meter, availability, conversation, collaborative-styling, reference-styling 검사 통과. 세탁은 기기 로컬이며 실제 여행 및 실사진 검증은 남아 있다. 운영 배포 없음.

### 2026-12-14 · 여러 벌 찾기
Capture, RegistrationSheet에서 MultiScanEditor로 연결. scanRegions와 inference/regions에서 기기 내 영역 탐지 및 자르기. Chrome 합성 3벌 중 2벌 순차 검토 확인. 사진 드래그 시 시트 닫힘과 다음 검토 스크롤 위치 수정. scripts/multi-scan-check.mjs 및 scripts/scan-meter-check.mjs 통과. 실사진 오분리율과 저장은 미검증. 배포 없음. 세부 조건은 BELLO-ROADMAP.md 참고.

### 2026-12-14 · 자동 촬영
Capture, scanMeter, RegistrationSheet, closet.css에서 선택형 연속 촬영과 바로 검토를 연결했다. scripts/scan-meter-check.mjs와 Chrome 가상 카메라 검증. 수동 사진 경로 HTTP 429 및 실기기 검증 과제는 BELLO-ROADMAP.md 참고. 배포하지 않음.

### 2026-12-13 · 기록 달력 월/주 분리 제거 (`design/identity-recovery`, 운영 미반영)
- 사용자 지시(12-10, 12-13 재확인): 달력은 월 하나만. `ui/Calendar.tsx`에서 주간 보기·월/주 전환 버튼·제목 탭 전환·주간 코디 썸네일 줄을 제거하고 제목은 일반 텍스트로. 계획일의 빈 고리 표시는 유지(옷 이미지 아님). 관련 CSS(`ui/archive.css`) 삭제, 제목 글꼴은 `ui/productJournal.css`에서 그대로 적용.
- 검증: 날짜 선택·이전/다음 달 정상, 전환 버튼 0개, 375·390·430 화면, 4너비 × 13경로 smoke, lint·test·typecheck·build:alpha 통과.

### 2026-12-13 · Spatial Depth & Visual Refinement — 내 옷장·직접 코디 (`design/identity-recovery`, 운영 미반영)
- 범위: 내 옷장(page-closet)과 직접 코디(page-direct)만. 새 엔진·데모 없이 기존 Optical Material 토큰과 기존 상태(data-tools-open, aria-pressed, data-dragging)만 사용.
- 빛과 깊이: 두 화면에서만 Key Light를 왼쪽 위로(`--optic-light-x:-.5`) — 그림자가 오른쪽 아래로. 깊이 3단 `--depth-far/rest/lift`를 모든 의류가 공유.
- 내 옷장: 두 벌 묶음의 뒤 옷은 한 단계 멀리(조금 작고 차분하게, 짧은 그림자), 묶음 아래 부드러운 접지 그림자(받침 없음), 한 벌 카테고리는 틀을 더 채움, 누르면 앞 옷이 4px 들림. 갤러리에서 옷을 고르면 앞으로 나오고(6px·1.06배·깊은 그림자) 나머지는 반 걸음 물러남.
- 직접 코디: 콜라주 의류에 공유 깊이 그림자, 선택한 옷은 살짝 떠 있음, 드래그하면 들리고(9px·1.07배) 놓으면 살짝 튀며 안착. 아래 도구 막대 윗선에 작은 꼭짓점이 선택한 옷 아래로 미끄러져 옷과 도구를 연결. 선택 시 다른 옷 흐림을 .42 → .7로 완화.
- 검증: 전후 375·390·430, 조작 영상(옷장·직접 코디 전후), 옷장 흐름 9단계 × 3너비, 코디 고정·교체·빼기·AI 제안 전후 동일, 다른 화면(홈·기록·MY·위시리스트·저장 코디) 전후 픽셀 차이 0%, 4너비 × 13경로 smoke, lint·test·typecheck·build:alpha 통과. 실기기 미검증.

### 2026-12-12 · Original Identity Recovery PHASE 01 — 옷장 메인·공통 내비 (`design/identity-recovery`, 운영 미반영)
- 기준: brand-and-design.md(12-05 승인) + 43f3fe8 빌드. 현재(54554a6)와 375·390·430에서 비교.
- 원인: 12-08 STEP 06~08의 재질 층(`ui/liquidGlass.css`·`opticalMaterial.css`·`tactileMaterial.css`)이 `?optics=b`를 기본값으로 덮어씀 → Ink 활성 Dock·세그먼트·보기 전환이 흰색으로, 카테고리 Optical Frame이 사라짐. 그 외 직접 변경: MY 진입 안경 심볼 → 사람 아이콘, '전체 의류' 제목 숨김, 카테고리 이름/수 배치 변경, Living Signature 대기 모션 삭제, Soft Opal 전송 버튼 교체, Optical Pocket 배경 블러 제거.
- 복원: 승인 재질을 기본값으로(`livingOptics.ts` 기본 a, b·c는 `?optics=` 옵션으로 보존), STEP 06-B 판 제거 규칙은 b에서만, 안경 심볼·'전체 의류'·이름/수 배치·Signature 대기 모션·Soft Opal 전송·Pocket 블러 복원.
- 발전(작게): Optical Frame을 반투명 진주 + 헤어라인으로 가볍게, 카테고리 이름 15/600·수 12 tabular, 떠 있는 조작부(Dock·Composer·Floating Tools) 유리를 더 얇고 맑게(blur 22·saturate 1.4·채움 .66).
- 유지한 12-08 이후 개선: 옷 안에서 펼치는 상세 행, '함께 담기', 옷장 화면 유지(전환 속도), 작은 소품 여백, 화면 로딩 실패 복구 등 기능·성능 변경 전부. Living(#/living)·ML·Agent·Vision·iOS·인프라 코드는 건드리지 않음.
- 검증: 승인/현재/복원 3안 × 375·390·430 비교, 조작 영상(승인·복원), 옷장 흐름 9단계 × 3너비 오류 없음, 4너비 × 13경로 smoke, lint·test·typecheck·build:alpha 통과. 실기기 미검증.
- 범위 밖으로 남긴 차이: 홈 날씨 상세(체감·풍속·강수확률) 표시 변경, MY 상단 통계 카드 추가, 캘린더 월/주 전환 — 승인 후 다음 단계에서 판단.

### 2026-12-11 · 운영 배포 (`design/liquid-polish` → `main`, 사용자 승인)
- `main` 43f3fe8 → 54554a6 fast-forward. 운영 deployment `dpl_5Q9bdrmwasGQGLxxyAsqkLESYapQ` READY, alias `personal-fashion-app.vercel.app` 연결, 커밋 SHA 일치.
- 롤백 지점: 직전 운영 `dpl_2MY3c61nPdnrAaHTxTySGV8D5Fth` (43f3fe8).
- Smoke: 운영 `/` 200, `/api/weather` 응답(입력 검증 400 정상), 배포 후 런타임 오류 0건. 배포 전 동일 커밋으로 375·390·430·1280 × 13개 경로 오류 없음. 실기기 미검증.

### 2026-12-10 · living.css 덧칠 정리 (`design/liquid-polish`)
- 방법: postcss 스크립트로 증명 가능한 것만 삭제 — ① 소스 어디에도 없는 클래스를 쓰는 선택자, ② 같은 선택자가 뒤에서 같은 속성을 다시 정해 덮어써진 선언, ③ `#root .lv-root` 덮어쓰기가 있는 기본 규칙의 같은 속성, ④ 비게 된 규칙.
- 결과: living.css 976 → 829줄, 선언 286개·선택자 106개·규칙 136개 삭제. (하단바·홈은 앞서 dock.css·home.css로 분리)
- 검증: 정리 전후 24개 상태(8개 화면 × 첫 화면·스크롤, 요청·결과·비교, 날짜 선택, 모아 보기, MY 탭 3개, 저장 코디 열기)를 390에서 픽셀 비교 — 전부 0.000%(요청 창 0.074%는 정리 전 반복 촬영에서도 나오는 깜빡임). lint·test·typecheck·build:alpha 통과.

### 2026-12-10 · 하단바(Dock) 재작성 (`design/liquid-polish`, 운영 미반영)
- 문제: 탭 상태에서 현재 위치 표시가 바 끝으로 비어져 나옴, 보라색 숫자 배지, 얇은 아이콘; 도구 상태에서 버튼들이 끈적하게 붙어 울퉁불퉁한 덩어리, 왼쪽 원이 잘린 물방울 모양, 전환 첫 프레임에 검은 캡슐이 사선으로 찢어짐.
- 변경: 하단바 스타일을 `living/dock.css` 한 곳으로 모으고 living.css의 하단바 규칙 38줄 삭제. 탭은 Regular 아이콘 + 현재 위치는 Fill 아이콘, 현재 위치 표시는 바 안쪽 흰 알약, 배지는 검정. 도구 상태는 원(뒤로/현재 위치) · 검정 캡슐(주 동작) · 유리 캡슐 하나(보조 도구 묶음) 세 조각으로 분리(간격 10, 혼합 반경 14). 코디 아이콘은 티셔츠로 교체.
- MorphBar: 윤곽 계산 범위를 좌우 32px 넓혀 화면 끝을 넘는 순간에도 모양이 찢어지지 않게 함.
- 검증: 390 브라우저 에뮬레이션에서 홈·스크롤 축소·코디·위시·여행·기록 날짜 선택과 전환 프레임 확인, 오류 없음. lint·test·typecheck·build:alpha 통과. 실기기 미검증.

### 2026-12-10 · Living 공간 규칙(room.css)과 기준 화면 Home 재작성 (`design/liquid-polish`, 운영 미반영)
- 목적: 화면마다 덧칠된 스타일(8겹)을 멈추고, 공간 규칙을 먼저 정한 뒤 기준 화면 하나를 처음부터 다시 쓴다.
- 규칙(`living/room.css`): 왼쪽 위 Key Light 한 방향 · 옷 뒤에 받침/판/유리 금지, 모든 옷은 같은 그림자(`--obj-shadow`) · 유리는 조작부에만 · Ink는 주 동작과 선택에만 · 글자 4단계(34/17/15/13), 묶음은 카드 대신 글자와 가는 선.
- Home(`living/home.css`, 클래스 `hm-*`): 오늘 코디를 360px로 크게, 설명은 왼쪽 정렬 2단(종류/이름), 최근 입은 옷·저장 코디는 상자 없이 한 줄로, 여행·위시는 가는 선 목록. living.css의 Home 규칙과 바닥 격자·Home 받침대는 삭제.
- 함께 고침: 결과 화면 '적용' 버튼이 흰 글자만 보이던 문제, 펼친 요청 창 뒤로 내용이 비치던 문제, 코디 조각 선택 시 나머지 흐리게가 적용 안 되던 문제.
- 검증: 390 브라우저 에뮬레이션(요청→결과→비교→조각 선택) 오류 없음, lint·test·typecheck·build:alpha 통과. 실기기 미검증.
- 미해결: 나머지 7개 화면은 아직 옛 규칙(받침대·유리 카드)을 쓴다 — Home 승인 후 같은 규칙으로 하나씩 옮긴다.

### 2026-12-09 · Living Atelier · Continuous Workspace 4차 (`design/liquid-polish`, 운영 미반영)
- 변경: 새 `living/{Ask,Composed,Looks}.tsx`, `living/{Home,Travel,Wish,Living,Closet,Drum}.tsx`, `living/living.css`.
- 홈: 상황에 따라 무대가 바뀜(AI 결과 > 오늘 기록·계획 > 만들던 코디 > 최근 착용). 형태가 바뀌는 입력부(접힘→펼침·제안→처리→결과·도구). 요청은 기존 온디바이스 에이전트 `executeOutfit`/`reviseOutfit`(고정 유지) 실행, 처리 단계는 에이전트가 실제 호출한 도구 기록. 결과: 비교·수정·적용·저장(saveLook)·되돌리기, 옷 탭 → 고정/바꾸기. 키보드 높이만큼 입력부가 올라감(visualViewport).
- 저장 코디(`#/living/looks`): Coverflow. 앞 코디 탭 → 제자리 확대, 옷별 바꾸기·빼기(같은 코디로 저장), 수정(코디 화면)·오늘 입음·날짜 계획·여행 날짜에 넣기.
- 여행: 고른 날짜가 가운데로 와서 무대로 커짐. bello 코디(고정 유지, 저장된 실제 예보 있을 때만 날씨 반영), 저장 코디 가져오기, 옷 고정·빼기·바꾸기 → journeys.looks/pins 저장 → 챙길 옷 즉시 갱신. 챙길 옷은 같은 화면에서 펼침.
- 위시리스트: 확인된 가격(상품 근거 confirmed일 때만)·입력한 가격 구분, 상품 페이지 링크, 만들 수 있는 코디 수(lookEngine), 어울리는/겹치는 가진 옷, 두 상품 비교, 샀어요 → 기존 화면과 같은 경로(updateGarment ownership owned).
- 연속성: 코디에 담으면 그 옷 이미지가 Dock의 코디 칸으로 날아감(core/interaction/dom.fly).
- 테스트: npm test·lint·typecheck 통과. 375/390/430 에뮬레이션 흐름 통과(결과 5벌, 후속 요청 후 고정 유지, 적용·계획·여행 넣기·챙김 저장 확인, 콘솔 오류 0).
- 미검증/한계: 실제 iPhone. 샘플 모드에서는 위시리스트 "샀어요"가 저장되지 않음(샘플 옷은 고정 데이터 — 기존 앱과 같은 제약, 오류 문구로 안내). 홈 AI는 규칙·온디바이스 에이전트이며 LLM 대화는 아님. 일정은 계획·여행만 사용(외부 캘린더 미연결). /living은 Preview 경로이며 운영 화면은 그대로.

### 2026-12-09 · Living Atelier · Optical & Spatial 3차 (`design/liquid-polish`, 운영 미반영)
- 목적: 2차에서 남긴 문제 해결 + 유리 Dock·광학 선택부 + 홈·여행·위시리스트 착수.
- 변경: `living/{Living,dock,Closet,Drum,Archive,StyleField,Me,Weighted,data}.tsx|ts`, 새 `living/{Lens,Home,Travel,Wish}.tsx`, `ui/MorphBar.tsx`(lens 층·onPaint), `living/living.css`.
- 구현:
  - Dock: 배경이 비치는 얇은 유리(MorphBar 윤곽을 clip-path로 받아 backdrop-filter), 위 반사·아래 어둠 테두리, 같은 윤곽의 그림자. 현재 위치는 검은 버튼 대신 유리 렌즈(비교 A/B/C 이미지). 실행 버튼만 Ink. 스크롤 내리면 현재 위치 하나로 모이고 올리면 펼쳐짐. 5곳(홈·옷장·코디·기록·나), 여행·위시리스트는 홈에서 들어가고 Dock이 그 화면의 도구가 됨. 화면 간 도구 신호 충돌 버그 수정.
  - 광학 선택부(Lens.tsx): 분류·보기·MY 배열에 이동·늘어남·착지 눌림이 있는 유리 렌즈.
  - 광학 크기(Weighted.tsx): 사진의 실제 보이는 실루엣을 읽어 분류별 비율로 맞추고 바닥에 세움(투명 여백 차이 해소).
  - 옷장: 드럼·격자에서 옷을 누르면 그 자리에서 들리고 Dock이 담기/오늘 입음/자세히로 바뀜(상세 진입 없이 조작). 코디에 담긴 옷은 떠 있는 체크 대신 옷 윤곽을 따라 Opal 테두리. 격자는 3열 규칙 + 공통 바닥. 앞의 옷 색이 공간 빛에 아주 옅게 번짐.
  - 기록: 확장된 날짜 칸 자체가 편집 공간(옷 탭 → 그 칸이 주 전체 폭으로 넓어지며 후보가 칸 안에 나타남). 아래 중복 목록 제거.
  - MY: 36벌 초과 시 색 가족·분류·안 입은 옷을 묶음(앞 2~3벌 + 개수)으로, 탭하면 그 자리에서 펼침(5열, 필드 높이 확장).
  - 홈: 지금 열린 일(작업 중 코디·오늘·다음 여행·위시리스트)을 실제 옷과 함께 가까운 순으로. bello 입력은 기존 bello 대화로 초안을 넘김(새 AI 경로 아님).
  - 여행: 위는 날짜별 코디, 아래는 챙길 옷(journeys.packingIds). 날짜를 고르면 그날 옷만 밝아지고, 각 옷 아래 점이 입는 날을 표시. 탭으로 챙김 저장.
  - 위시리스트: 후보 가운데, 왼쪽에 이미 가진 비슷한 옷(같은 분류·CIEDE2000<14), 오른쪽에 함께 입을 옷(기존 관계 순위·이유).
  - 성능: 드럼은 앞 ±5벌만 매 프레임 갱신, 공유 레이아웃 id는 앞 옷만, 격자 content-visibility, 광학 크기 측정은 옷마다 1회.
- 테스트: npm test·lint·typecheck·build 통과. Chrome 에뮬레이션 375/390/430에서 8개 화면 오류 0. 흐름 스크립트(코디·기록 칸 안 교체 저장·저장 코디로 기록·여행 챙김 저장·MY 묶음 펼침) 통과. 테스트 데이터 `?agent-preview=sample&living-stress=120`(메모리 안에서만 복제, 저장 안 함): 격자 스크롤 p95 16.8~33ms, 드럼 회전 p95 33ms(21벌일 때 16.8ms), MY 배열 전환 p95 16.8ms.
- 미검증: 실제 iPhone Safari(유리 backdrop-filter+clip-path, 격자 트랙 전환), 실제 개인 데이터, 여행·위시리스트는 테스트 고정값으로만 확인.
- 남은 일: 120벌 드럼 프레임 저하 원인(필터 재래스터) 정리, 홈 bello 입력의 제자리 응답, 여행 날짜별 코디 편집(현재는 기존 여행 화면), iPhone 실측.

### 2026-12-09 · Living Atelier · Creative Direction 2차 (`design/liquid-polish`, 운영 미반영)
- 목적: 일반 모바일 앱 문법을 벗어난 화면 구성. 옷장=갤러리 드럼, 기록=탄성 격자, MY=옷 자체로 그린 스타일 초상, 조작부=단계적으로 튀어나오는 Dock.
- 변경: `living/Drum.tsx`(새), `living/StyleField.tsx`(새), `living/Weighted.tsx`(새), `living/{Closet,Archive,Me,Living,dock}.tsx`, `living/living.css`, `ui/MorphBar.tsx`(spring·delay 옵션), `core/interaction/physics.ts`(SPRINGS.bloom).
- 구현: 드럼(원근 호, 손가락 관성 → 가장 가까운 옷에 자석 정착, 뒤의 큰 분류 단어가 시차·속도에 반응) · 기록(선택한 날의 열·주가 격자 트랙 애니메이션으로 커지고 다른 주는 입은 색의 실로 압축, 칸 안에서 옷 교체 → 착장 기록 직접 수정 / 계획은 새 코디로 저장, 좌우 스와이프로 월 이동, 월 숫자 키네틱 전환) · MY(색: 색상 순서 원주+무채색 명도 척추, 구성: 분류별 기둥, 시간: 최근성×횟수; 같은 옷 객체가 세 배열 사이를 이동, 색 가족 탭 → 해당 옷이 펼쳐짐, 옷 탭 → 함께 입은 옷 실선·84일 착용 리본·Dock 도구, 상단 단어가 글자 단위 스프링으로 등장) · Dock 도구가 70ms 간격으로 튀어나오고 살짝 튕겨 정착, Dock 소유권 버그 수정(화면 전환 중 도구 사라짐).
- 테스트: npm test·lint·typecheck·build 통과. Chrome 390×844 에뮬레이션 흐름 스크립트 통과(코디 정렬선·고정 유지·되돌리기, 기록 칸 안 교체 저장 확인, 계획/기록 저장, 콘솔 오류 0). 드럼 회전 p95 16.8ms, Dock 변형 p95 16.7ms.
- 미검증: 실제 iPhone 터치·Safari(격자 트랙 전환은 Safari 16+ 필요), 개인 옷장(옷 100벌 이상에서 MY 배치·완화 비용), 375/430 폭.
- 남은 일: 홈·여행·위시리스트에 같은 언어 적용(이번 차수 미착수), 드럼 안 옷 직접 도구(현재는 상세 진입 후 Dock), 실제 기기 검수.

### 2026-12-09 · Living Atelier 미리보기 (`#/living/*`, 브랜치 `design/liquid-polish`, 운영 미반영)
- 목적: 옷장·코디·기록·MY 네 화면을 Living Atelier 방향으로 재설계(실데이터·실제 저장). 중간 검수 의견(평면적·산만, 숫자 과대, 탁한 회색, 텍스트 메뉴, 나열된 버튼, MY 통계 나열)을 같은 작업 안에서 반영.
- 변경: `living/{Living,dock,Closet,Canvas,Archive,Me,data}.tsx|ts`, `living/living.css`, `main.tsx`(라우트 1줄), `docs/design/living-atelier.md`.
- 구현: Floating Dock(MorphBar 형태 엔진, 장소↔도구 연속 변형) · Pearl 공기층 · 타입 비율 축소 · 범주별 시각 무게 · 레일 원근/회전 · 옷장 Focus(공유 요소, 사실 표, 함께 입은 옷) · 코디 무대(구성 엔진, Magnet 드래그+정렬선, 고정/바꾸기(순위 이유)/빼기, 규칙 엔진 다듬기(고정 불변), 비교, 되돌리기, 저장) · 기록(월→주 접힘, 입음/계획 구분, 저장 코디로 기록·계획) · MY 원형 계기(색·구성·84일, Orbit 회전).
- 테스트: npm test·lint·typecheck·build:alpha 통과. 브라우저 에뮬레이션(Chrome, 390×844, 샘플 옷장)에서 흐름 스크립트 통과 — 정렬선 스냅, 고정 유지(AI 후), 되돌리기 복원, 기록/계획 저장, 콘솔 오류 0. 프레임: 레일 스크롤 p95 16.8ms, Dock 변형 p95 16.8ms(최대 33ms 1회).
- 미검증: 실제 iPhone 터치·Safari 성능, 개인 옷장 데이터, 다크 모드, 375/430 폭.
- 남은 일: Home·Travel·Wishlist로 확장, 실제 기기 검수, 승인 후 기존 화면 교체 여부 결정.

### 2026-12-09 · AWS 아키텍처·네트워크 설계와 로컬 구현 (브랜치 `design/liquid-polish`)

- AWS 리소스 생성·`terraform apply` 없음. 설계·코드·로컬 검증만. 문서: `docs/infra/architecture.md`(감사·목표 구조·데이터/권한 흐름·로컬과 AWS 차이), `cost.md`(공식 단가 기반 계산·종료 절차), `labs.md`(구성 요소별 학습 표·실습 6개).
- ✅ 로컬 구현: `core/sync`(HLC, 조건부 커밋, 충돌 보관, 오프라인 큐·백오프·상태), `infra/lambda/sync`(HTTP API 핸들러, DynamoDB 단일 테이블 어댑터), `scripts/sync-dev-server.mjs`(API Gateway+JWT+Lambda 로컬 대체), `scripts/sync-check.mjs`, `scripts/build-lambda.mjs`(4.4KB).
- 📐 Terraform: `infra/terraform/modules/{data,storage,auth,api,observability,budget,lab-network,lab-host}`, `envs/{production,lab}`. 검증은 `scripts/infra-check.py`(HCL 파싱+배선·보안 규칙, 위반 주입 테스트로 탐지 확인). `terraform validate/plan`은 이 환경에서 불가(바이너리·레지스트리 접근 불가).
- MY › 데이터 관리에 실제 저장 상태(이 기기에만 · 동기화 꺼짐 · 오프라인 · 마지막 백업 파일 날짜).
- 미검증: 실제 AWS 배포, Cognito RS256 토큰, DynamoDB 트랜잭션 실제 동작·비용, S3 presigned URL(미구현), Docker Compose(LocalStack·MinIO·DynamoDB Local) — 이 환경에 Docker 데몬 없음.

### 2026-12-09 · Generative Interface Engine 1단계 (브랜치 `design/liquid-polish`)

- **형태 엔진 `core/shape/`(CORE, 직접 구현):** 둥근 사각형 SDF(정확한 거리), 다항식 smooth-min 합집합(weight로 생성·소멸), marching squares(안장점 처리, 루프 연결, 2차 곡선 다듬기)로 SVG path, 스프링 기반 morph 상태(진행 중 목표 변경 시 위치·속도 유지, 원형 복원). 기존 홈 HUD의 WebGL SDF 셰이더(`spaceLiquid.ts`)와 달리 CPU·SVG라 작은 컨트롤에 싸고 테스트 가능. 프레임당 1.8ms(node, 3개 형태, 358×72, 2px).
- **`core/interaction/controlMachine.ts`:** 형태와 동작을 한 상태에서 읽는 상태 머신(무시되는 이벤트, 되돌리기).
- **`ui/MorphBar.tsx`:** SVG 형태와 DOM 버튼이 같은 스프링 값을 공유(보이는 모양 = 누르는 영역). 옷장 선택 바에 적용: 빈 상태는 한 덩어리, 고르면 취소가 왼쪽으로 떨어져 나오고 검은 `코디하기`가 오른쪽에서 부풀어 나옴. 바를 `#root`로 포털해 스크롤 시 화면 중간으로 떠오르던 기존 문제도 수정(`main`의 `translate`가 fixed 기준을 바꾸고 있었음).
- **구성 엔진 `core/layout/composition.ts` + `outfitLayout.composeBest`:** 겹침·균형·여백·채움·예약 영역·정렬 어긋남·변경 비용 점수. 후보 = 기준 배치 3개 + 연속성 후보(이미 있던 옷은 그대로). 코디 보드는 기준 프레임에서 구성 후 크기만 맞춰 그려서, 패널 때문에 보드가 잠깐 줄어도 재배치하지 않음. 브라우저 확인: 스커트→트라우저 교체 시 트렌치·셔츠·신발·가방 위치 변화 0px.
- **AI 작업 상태:** 대화 입력의 중지 버튼이 실제 단계(`모델 확인 중` 등 agentTurn 상태)를 이름으로 보여주는 알약으로 늘어남. 가짜 진행률 없음.
- 성능(브라우저 에뮬레이션, CPU 4배 스로틀): 선택 비행 최대 프레임 200→117ms(바에서 backdrop-filter 제거 효과 포함). iPhone 미검증.
- 미완: 여행 작업 공간·코디 작업 공간 하단 컨트롤에 MorphBar 적용, 캘린더 날짜→기록→저장 형태 연결, Material Intelligence(조작 시에만 반응하는 재질), Semantic Interface Engine 확장.

### 2026-12-09 · 개인 추천 순서 모델 + 디자인 방향 3안 (브랜치 `design/liquid-polish`)

- **개인 추천 순서 모델**(`docs/ai/personal-ranker.md`): `core/ml`(CORE: 콜레스키, 베이즈 pairwise 로지스틱·라플라스·증분 갱신, NDCG/MRR/P@k/R@k/pairwise/보정, 시간 분할, 부트스트랩 하한) + `learning/rankingData·personalRanker·apply.ts`. 기기 안에서 학습하고 나중 기록으로 규칙과 비교한 뒤 게이트(+3%p, 97.5% 하한>0, hit@1 유지)를 통과해야 저장. MY › bello가 기억하는 나에서 사람이 켜야 홈 추천 후보 순서를 바꿈. 되돌리기 있음. 새 세션 5개마다 재학습.
- 평가는 **시뮬레이션 사용자만**: NumPy와 가중치 차이 9.3e-15, pairwise 정확도 .49→.86(취향 비율 .5), 무신호 사용자 오통과 2/60. 실제 기록 평가 미검증.
- `scripts/personal-ranker-check.mjs`(npm test). 시뮬레이션 내보내기는 `research/ml02-learning-pipeline/export_sim.py`로 다시 만들며 커밋하지 않음(20MB, .gitignore).
- 옷 고르기 중에는 옷장 사진의 공유 레이아웃 id를 끔(선택마다 전체 재측정 방지). 4배 CPU 스로틀에서 선택 비행 최대 프레임 283→200ms. 남은 비용은 대부분 브라우저 렌더링(블러 재질) 추정.
- 디자인 방향 시안 3안(Design 캔버스, 실제 조작 가능): A 하나의 무대, B 색인, C 시간 축. 사용자 선택 대기.
- 미완: 여행·코디 작업 공간 하단 컨트롤 변형, AI 작업 상태 시각화, 의류 단위 신호(위시 저장·구매)의 학습 계약 반영.

### 2026-12-08 · Living Interface (브랜치 `design/liquid-polish`, `84a53c9`·`ce758ff`)

- **YEIWON CORE `core/interaction/`** (CORE, BELLO import 없음): `physics.ts` 스프링(snap/release, 진행 중 재목표 시 위치·속도 연속), rubberband, 플릭 투사·스냅, 비행 호. `dom.ts` `fly`(시각 복제만 이동, 실제 요소는 제자리), `sharedGroup`(View Transition API, 여러 요소 동시), `flipChildren`(키 기반 FLIP, 사라지는 요소는 페이드 유령, 컨테이너 높이까지). 모두 `prefers-reduced-motion`/미지원 브라우저에서 즉시 상태 변경. 테스트 `scripts/interaction-core-check.mjs`(npm test 첫 단계).
- **옷장 선택 바**: 가장자리에서 자라나고, 고른 옷 사진이 바의 스택으로 날아가며, 개수가 굴러 바뀌고, `코디하기`는 스택 사진을 직접 코디 보드의 옷으로 이어 줌(공유 요소, `view-transition-name` = `look-<id>`).
- **위시리스트 제자리 상세**: 옷을 누르면 그 줄 바로 아래에 상세 줄이 펼쳐지고(노치가 옷을 가리킴) 나머지 격자는 내려감. 떠 있는 도구 팝오버 대신. 소유 옷은 기존 비모달 작업 공간(focus/detail/compose) 유지.
- **캘린더 월↔주**: 선택한 주는 제자리에 남고 나머지 주가 접히거나 펼쳐짐, 주간 코디 줄이 높이째 자라남. 빠른 연속 전환에도 선택 날짜 유지, 유령 0개.
- **MY**: 취향 분석에 착장 색 비율 리본, 최근 12주 착장 리듬(기록이 있을 때만), 기록 수 롤링 숫자, 열린 쪽 버튼이 실제로 넓어짐.
- 검증: 4개 흐름 Playwright 영상(390×844, 터치 에뮬레이션)과 `reduce` 재실행에서 콘솔 오류 0. 프레임: CPU 1배 캘린더 p95 16.7ms, 4배 스로틀 캘린더 p95 50ms·최대 117ms, 선택 비행 4배 최대 283ms(옷장 전체 재렌더가 원인 추정, 미해결). iPhone 실기기 미검증.
- 미완: 여행·코디 작업 공간의 하단 컨트롤 변형, AI 작업 상태 시각화 신규 작업 없음(기존 TaskTrail 유지).

### 2026-12-08 · Product Design Refinement · 모션 절제와 옷장·코디 UX (`design/motion-restraint`, 검수 대기)

- 기준: `design/optical-calibration` 위. 전면 리셋·다중 시안 지시는 취소됨. 브랜드·광학 재질 유지, 표현만 정제.
- 제거한 모션(목적 없음): 날씨 아이콘 무한 회전·흐름·비(홈·브리프), 시그니처 대기 호흡·렌즈 반복, 생각 중 호흡, AI 완료 빛 쓸기, 온보딩 바닥·광택 반복, 옷걸이 흔들림, 핀 떨어짐 반동, 아이콘 눌림 회전(+·셔플), 사진 눌림 들림, Dock 렌즈 찌그러짐, 바 전체 눌림 축소, 아이콘 버튼 축소(배경 눌림으로 대체), 답변 글자 하나씩 등장(최대 약 2초 지연 → 0.18초 한 번).
- 수정한 모션: 렌즈·Dock 렌즈 스프링 반동 제거(임계 감쇠), 표면 스프링 bounce 0, 버튼 눌림 스프링 → 0.09초 트윈, 홈 등장 곡선 overshoot 제거, 새 옷 도착 0.42→0.26초.
- 유지: 화면 전환(대화 열기·닫기, 작업 공간 펼치기), 옷이 패널로 이동하는 연결, 의미 있는 상태(마이크 듣는 중, 저장 표시, 로딩), 브랜드 시그니처 인사.
- 직접 조작: 드래그 중 다른 조각의 위치 전환 0.32초가 손가락을 늦게 따라오게 했음(:active가 터치에서 유지되지 않음) → 드래그 중 전환 끔. 손가락-조각 거리 9→38px 누적 → 0~1px(마지막은 캔버스 경계).
- 독립 발견 UX 문제와 수정: (1) 옷을 누르면 조절 줄이 새로 생겨 '옷장에서 고르기'가 입력창 밑으로 밀림 → 줄이 항상 같은 자리(안내 문구), 상자 없는 한 줄로. (2) 옷장 선택 패널이 Dock 위에 떠서 하단이 3층 → 패널이 Dock 자리를 대신하고 떠 있는 bello 버튼도 숨김(패널 안에 같은 버튼). (3) 가방·신발·소품이 같은 타일에서 작아 보임 → 분류별 여백 조정. (4) 패널 안내 문구 삭제.
- 검증: lint·typecheck·test·build 통과. A(기존)·B(모션·광학 끈 정적 기존)·C(최종) 5화면 비교, 같은 연속 조작 A/C 나란히 영상.
- 미검증: 실제 iPhone(촉감·120Hz 드래그·블러), 실제 언어 모델 스트리밍.
- 후속(사용자 피드백 "고정 모양이 별로, UI가 늘었다 줄었다 할 때 옷이 움직여 불편"):
  - 원인 1: 고정하면 그 옷 위치를 저장하면서 자동 배치가 다시 계산돼 다섯 벌이 모두 움직임(크기 최대 +14px, 위치 최대 25px). 고정은 이제 위치를 바꾸지 않고, 다른 코디·교체 때 고정된 옷 자리만 그대로 둔다.
  - 원인 2: 옷장 서랍을 열면 캔버스 높이가 줄며 배치를 새로 짜 구도가 바뀜. 이제 같은 구도를 한 장의 그림처럼 축소(드래그 좌표도 축소된 무대 기준).
  - 원인 3: 옷을 누르면 조절 줄이 새로 생기거나 두 줄로 늘어남. 줄은 항상 한 줄·같은 높이, 셔플·옵션은 같은 줄 오른쪽.
  - 고정 모양: 도구의 검은 블록 '해제' → 채운 핀 아이콘 + '고정됨'(모양·크기 그대로). 사진 위 핀 표시는 없애고, 조절 줄에 '고정 · 옷 이름'으로 표시.
  - 측정: 탭·고정·닫기 동안 다섯 벌 좌표 변화 0px.

### 2026-12-08 · Design Consistency & Optical Calibration (`design/optical-calibration`, 검수 대기)

- 지시: 전면 디자인 리셋(`design/visual-recovery`)은 보류. 기준 브랜치 `feature/learning-pipeline` 위에서 컴포넌트 사이 재질·상태·모션 불일치만 보정.
- 감사: 같은 역할에 서로 다른 값(테두리 3~5겹, 흰 반사광 #ffffff 1px+Fresnel 원뿔 그라디언트, saturate 1.45·brightness 1.04, 왼쪽 위 조명과 수직 조명 혼재, 초록 기가 남은 그림자 #23483e/#29443f, Aqua 선택 배경 #d9edeb/#ddf3f1, 반동 곡선 cubic-bezier(.3,1.4,…)).
- 토큰: `ui/brand.css`에 Material·Highlight·Border·Shadow·Elevation·Interaction State·Motion·Icon·Spacing 한 벌. 기존 토큰(--shell-rim/lift, --control-edge/lift, --hybrid-*, --glass-outline, --field-rim/glow, --empty-*, --o-rim/float/crescent)을 새 토큰으로 연결. `--material-blur`는 focused.css와 이름이 겹쳐 `--material-backdrop`으로.
- 보정: 이중 테두리(Fresnel ::before, 렌즈 무지개 테두리) 제거, 반사광 축소, 그림자 수직·무채색, 유리 채움 상향(가독성), Ink 기본 버튼·고정 버튼·선택 렌즈 평면 잉크로 통일, AI 동사만 다른 재질이던 것 통일, 반동 없는 짧은 상태 전환(90·140·160ms).
- 전송 버튼: 크기·모양·위치 고정, 비활성(옅은 채움+흐린 아이콘) → 활성(잉크) 색만 140ms 전환, 재마운트 제거. 입력·삭제·전송·생성 중(정지 버튼)·중단 실제 확인(로컬 모델 응답 지연을 테스트에서 흉내).
- 결함 수정: 대화 열기 입력창이 열리는 애니메이션 도중 폭을 재서 80px로 찌그러지던 문제(`agent/FocusChat.tsx`, 그려진 폭과 레이아웃 폭이 같아질 때까지 다시 잼). 고정한 옷이 도구를 닫으면 표시가 없던 문제 → 옷 아래쪽 모서리에 작은 핀 표시(캔버스는 모든 조각 위 레이어, 홈은 조각 안).
- 검증: lint·typecheck·test·build 통과. headless Chrome 390px 전후 비교(채팅 입력 전후, 대화 열기, 1·2벌 선택, 필터, 고정 직후·도구 닫기, 시트), 옷장→bello 대화→기록→코디 연속 조작 영상. 콘솔 오류 0.
- 미검증: 실제 iPhone(블러·반투명 체감), 실제 언어 모델 응답 스트리밍(지연만 흉내).

### 2026-12-08 · ML 02 실제 데이터 파이프라인과 지속 선호 학습 (`feature/learning-pipeline`, 검수 대기)

- 기준: `research/first-principles` 위(운영 미반영). 계약 `docs/ai/learning-pipeline.md`, 연구 `research/ml02-learning-pipeline/README.md`.
- 운영 앱 기록(승인 범위, 기기 안만): 홈 자동 추천·다른 코디·코디 띠·대화 적용·직접 코디 섞기에서 후보와 **실제로 600ms 이상 보인 후보**, 선택·넘김·고정·교체·삭제·되돌리기·저장·착용·거절/좋아요. IndexedDB `bello-learning-<옷장><모드>`, 중복 방지, 무결성 검사, 스키마 버전, 내보내기·가져오기(병합)·초기화·기록 끄기(설정 › 데이터 관리 › 취향 학습 기록). 옷 이름·사진·신체·대화 원문 없음(테스트로 단언).
- 특징 계약 f1 37개, TS↔Python 차이 0. 모델 레지스트리(Shadow → 승인 → 폐기, 롤백), **합성 데이터 모델 승인은 코드로 거절**. Shadow는 점수만 남기고 추천 순서·고정 의류 불변. 개발자 진단 `?debug=perf`.
- 연구(전부 시뮬레이션, 실제 취향 학습 아님): 40세션 전에는 베이즈 pairwise(규칙 사전)가 가장 안정, MLP는 선형보다 낫지 않음, 보지 않은 후보를 부정으로 쓰면 NDCG@3 .79→.66, 취향 변화는 온라인 갱신이 가장 빨리 회복, 탐색은 Thompson 후회 최소. 내보낸 모델 TS 점수 차이 1.8e-15. 노트북 실행 완료.
- 검증: lint·test(learning-check 포함)·typecheck·build:alpha 통과. headless Chrome 390px 샘플 옷장: 노출·넘김·저장 기록, 무결성 정상, 설정 블록·내보내기·초기화 확인, 앱이 내보낸 파일을 Python 로더·특징 일치 검사·`--real` 평가까지 통과. 4x CPU에서 다른 코디 6회 긴 작업 합계 기록 켬 436ms vs 끔 520ms(3회 평균, 차이 없음 — 기존 비용), 스냅숏 최대 21ms(유휴 시간).
- 수정: Observatory 학습 행의 `$` 표시 버그.
- **미검증**: 실제 iPhone, 개인 옷장 실사용 기록(아직 없음), 실데이터 학습 효과.
- 다음: ML 03 콜드 스타트·하이브리드. 실제 기록 40세션 이후 `experiment.py --real`.

### 2026-12-08 · 자체 기술 R&D 지시 · 첫 연구 스프린트 (`research/first-principles`)

- 기술 지도 `docs/research/technology-map.md`: 운영 코드에 학습된 자체 모델 0개, 자체 기술의 중심은 규칙 시스템과 GLSL 셰이더, 노출 기록 부재가 학습의 첫 걸림돌.
- 로드맵 `docs/research/roadmap.md`: R1 선호 학습 → R2 Exposure Log → R3 콜드 스타트 → R4 조명 색 보정 → R5 스프링 적분기 → R6 셰이더 vs Liquid Glass → R7 레이아웃 엔진 → R8 동일 상품 판별.
- 실험 `research/ml01-outfit-preference/`: NumPy MLP 직접 역전파(기울기 검사 7.5e-8), PyTorch 일치(1.7e-16), 실제 lookEngine·tasteModel 호출로 비교. 합성 30명, 100회 피드백 NDCG@3 규칙+취향 0.54 → 선형 0.92·MLP 0.89, 5회에서는 차이 없음, MLP가 선형을 넘지 못함. TypeScript 추론 일치(2.7e-15). 노트북 실행 확인.
- **합성 데이터 결과다. 실제 취향 학습 아님. 운영 미반영.**
- STEP 10 실기기 검증은 사용자 결과 대기(`feature/native-ios`).

### 2026-12-08 · STEP 09 Adaptive Performance & Runtime (`feature/adaptive-performance`, 검수 대기)

- 기준: STEP 08 브랜치 위(운영 미반영). 기록 `docs/product/adaptive-performance.md`, 관측 계약 `docs/ops/observability-contract.md`.
- 측정: production 빌드·headless Chrome(GPU 없음)·1x/4x. iPhone·Safari·배터리·발열 미측정.
- 해결: 숨긴 유지 화면 재렌더 차단(RouteLayer memo), 옷장 화면 유지, Studio context 메모, 배경 제거 픽셀 처리 worker 이동(인라인 폴백·결과 동일 확인), 입력 중 배경 비전 작업 지연(최대 3초), Composer field-sizing, 보조 화면 코드 분할+유휴 미리 받기+다시 시도, 가방 컷아웃 WebP.
- 결과: AI 배경 제거 중 드래그 50ms 초과 6→0(1x), Dock 20회 p95 33→17ms(1x), 작업 공간 4x 50ms 초과 17→9~11, 시각 차이 0%. 4x Dock은 목표 미달(4.4%).
- 추가: Adaptive Graphics Quality(정밀·균형·효율, 2창 연속 판정·쿨다운·상한, MY에서 선택), Performance Observatory(`?debug=perf`).
- 테스트 `adaptive-quality-check` 추가. lint·typecheck·test·build 통과.

### 2026-12-08 · STEP 08 Tactile Experience & Haptic Engineering (`feature/tactile-haptics`, 검수 대기)

- 기준: STEP 07 브랜치 위(운영 미반영). 기록 `docs/product/tactile-system.md`.
- 감사: 기존 `haptic()`은 등록된 적 없는 WK 브리지만 호출(실제 진동 경로 없음), 화면 이동마다 늦게(4x 351ms) 울림, 메뉴 열기에도 울림, 버튼 누름은 .97 하나.
- 구현: Semantic Haptic Adapter(`ui/haptics.ts`, Capacitor→브리지→vibrate→iOS switch→없음, 접기, 사용자 끄기), 역할별 Optical Press(`ui/tactileMaterial.css`), 핀 내려앉기, 캔버스·Dock·옷장 담기 연결, 이동·메뉴 햅틱 제거, `?tactile=a|b|c`.
- 결과: 누름 반응 지연 모드 간 차이 없음(1~2프레임), 햅틱 API 호출 pointerdown 후 6~10ms(1x), 드래그 중 호출 1회. `haptics-check` 추가, typecheck·test·build 통과.
- **미검증**: 실제 진동(모든 기기), iPhone, Capacitor 햅틱 플러그인 실기기 빌드.

### 2026-12-08 · STEP 07 대표 흐름: 옷장 Composable Workspace (`feature/composable-workspace`, 검수 대기)

- 기준: STEP 06 브랜치 위(운영 미반영). 기록 `docs/product/composable-workspace.md`.
- 감사: 다른 옷을 누르면 교체만 됨, 여러 벌 코디는 6탭+`#/direct` 이동, 편집 중 "옷장에서 고르기"가 두 번째 옷장을 엶, 작업 상태가 useState라 이동·새로고침에 사라짐.
- 구현: 같은 표면이 담은 수에 따라 piece(동사+함께 담기)/pair(비교)/look(선반)으로 재구성(`ui/workspaceLayout.ts`), 옷장 타일을 눌러 담기·빼기(최대 6), 편집↔선반 접기(실제 옷장이 선택기), 나머지 채우기(규칙 엔진), `closet.workspace` scoped state로 복원, 2벌 이상은 대화 맥락에 draft로 전달.
- 결과: 3벌 코디 시작 6탭+이동 → 4탭·이동 0, 저장 후 같은 갤러리로 복귀, 새로고침 복원. 테스트 `workspace-layout-check` 8, lint·typecheck·test·build 통과.
- 성능: 4배 감속 담기 4회에서 50ms 초과 프레임 STEP 06 4–5 → 5–8(원인 줄였으나 남음). iPhone 미검증.
- 다음(승인 후): 저장 코디·여행·대화·위시리스트 확장, 메뉴 분리·결합, 햅틱 이벤트.

### 2026-12-08 · STEP 06 Finalization (`feature/optical-material`)

- 재질 v2: 바깥 헤어라인·Fresnel 선·굴절 띠·내부 확산·두께·초승달 정반사·3단 부유 그림자·`@property --touch` 터치 반응을 공통 토큰으로. 실제는 투과뿐, 나머지는 근사로 명시.
- 확장: 떠 있는 bello 버튼, Optical Pocket, Frosted Focus Chat(반투명), Composer, Ink 주요 버튼·비활성 식각, 보조·추천 칩, 저장 코디 카드 경계, 시트 경계.
- 수정: 밝은 선택 렌즈가 검게 변하던 첫 시안 회귀, Aqua 계열 초록 잔재(시트 그림자·고대비 채움·포커스), **사진 등록 중복 분리**(`separatePhotoOnce`, 추론 1회 확인).
- 검증: lint·typecheck·test·build 통과, 연속 터치·AI 추론 중·한국어 IME(CDP 조합) 확인, 화면별 전후·영상. `test:flow`는 오래된 등록 흐름 기대로 실패(기존 문제, 갱신 필요).
- 미검증: iPhone 실기기 전부, 여행 일정 작업 공간 조작부 화면.

### 2026-12-08 · STEP 06 Optical Precision & Living Material (`feature/optical-material`, 진행 중)

- 방향: 사용자 선택 B 기본 + C 일부. 기존 CSS는 그대로 두고 `ui/opticalMaterial.css`(마지막 로드)에만 추가 → 삭제로 롤백.
- 감사: 기존 `glassSurfaces`의 실제 SVG 굴절(Chromium 전용)을 Dock·Composer·도구가 덮어써 쓰지 않음, `DockLens.tsx` 죽은 코드, 포털 의류 도구 때문에 맥락 광원이 켜지지 않던 문제 발견(수정).
- 대표 비교(Dock, `?optics=a|b|c`): b(CSS 광학 근사) 채택. c(실제 굴절)는 Chromium 전용이고 뒤 글자가 선명히 읽혀 내비와 경쟁 → 미채택. WebGL 셰이더는 DOM 배경을 굴절시킬 수 없어 구현 안 함.
- 적용: 옷장(회색 판 제거·접지 그림자·한 방향 광원), 선택 렌즈 두께(Ink, Dock은 승인 차콜 유지), Dock·의류 도구 Clear Optical(투과·Fresnel 링·두께·터치 하이라이트·압축), Composer Soft Opal, Responsive Atmosphere(팔레트 보조색 두 번째 광원), Intelligence Atmosphere(실제 다운로드·추론·응답만, 루프 없음).
- 검증: lint·typecheck·test(신규 intelligence 점검 포함 runtime 7)·build. 390 전후 스크린샷, 조작 영상 2개. 데스크톱 headless에서 a/b/c 스크롤 프레임 차이 없음(실기기 대표성 없음).
- 미검증: iPhone Safari 실기기 전부. 남은 확장: 저장 코디·여행 조작부, Optical Pocket, Focus Chat, 기본 스타일 버튼, 팝업.
- 발견(기존 문제): 사진 등록 시 ProductCapture와 GarmentForm이 같은 사진을 두 번 분리(첫 요청 취소) → STEP 07에서 결과 인계로 정리.

### 2026-12-07 · STEP 05 On-device Vision & Inference Runtime (`feature/on-device-vision-runtime`, 운영 반영)

- 운영 반영: 사용자 승인(22:40). `90c644e` → `7afbe1a` fast-forward, `dpl_77RXdy2qRCoHEUZ6PVdSQfW616MP` READY, alias 일치. Smoke(사용자 Mac 내장 브라우저, 샘플 옷장): 번들 `index-DXMTXPmq.js`, `/matting/u2netp.onnx` 200, `/api/weather?city=seoul` 200, `/api/llm/models` → `{available:false}`, 비비드 그린 티 등록 → 상의·**비비드 그린**(STEP 04 오분류 해소), 캐시된 모델로 추론 1073ms·긴 프레임 0. 저장하지 않고 닫음. 롤백: `dpl_3ekqM5wQBFGM5RLxc5SEH6J5yoCe`.
- **완료 아님**: iPhone 실기기 항목 전부.

- 목적: 0.955 분리 품질을 유지하며 색 인식·런타임·실패 대응·Smart Capture를 제품 수준으로. 상세·수치·출처: `docs/ai/on-device-vision.md`.
- 통합: `perf/on-device-vision`을 최신 main 위에 병합(`f943329`). 같은 42장·같은 방법으로 IoU 0.9549 재현.
- 색: `colorAnalysis.ts`(OKLab k-means 팔레트), 견본 11개, CIEDE2000 이름. 53장 정답 세트 대표색 계열 66%→94.3%, 거짓 보조색 0/42. 엔진 `paletteEcho`·`patternLoad`·tasteModel 연결.
- 런타임: `inference/`(runtimeRouter·capabilities·registry·profiler·vision). STEP 03 `ModelRouter`가 공통 라우터를 상속. 워커: 실제 바이트 진행률, 손상 캐시 재다운로드, 오류 코드. 스케줄러: 우선순위·오래된 요청 대체·동시 1건.
- 실험: FP16·INT8 3종·256/384 → 전부 미채택(레지스트리에 수치). MobileNetV2 분류 미채택, 임베딩 후보(색 게이트 필요). FashionSigLIP 다운로드 불가(HF 차단).
- Smart Capture: 보조색 칩(삭제 가능), 중복 후보 안내, 실제 바이트일 때만 %, 모델 실패 시 휴리스틱 + 확인 필수 + 안내 문구, "원본만 보관하기"는 분리 결과의 보조색 삭제.
- 검증: lint·typecheck·test(신규 `inference-runtime-check` 6, `vision-color-check` 6, worker check 포함)·build:alpha 통과. 브라우저: 정상 경로(분리·팔레트 저장·프로파일러), 모델 요청 차단 경로(확인 전 저장 비활성 → 확인 후 저장, 원본만 보관 저장). 데스크톱 Chromium 콜드 추론 2.2초 동안 긴 프레임 2개.
- Preview `dpl_9hSNpb3jtRxPiVvVzqXuHuC9zi6p`(`4319083`): 사용자 Mac 내장 브라우저에서 샘플 옷장 등록 실행 — 모델 콜드 로드 1971ms·추론 1133ms·총 3.1초, 긴 프레임 1개(106ms), 줄무늬 티 → 상의·화이트 55%·네이비 45% 저장(그려 넣은 네이비 #24324f, 추출 #25324e). 콘솔 오류는 Preview 전용 Vercel 툴바 CSP뿐. 이 Mac은 WebGPU 어댑터 있음(shader-f16) — WebGPU 경로 측정 후보.
- 관찰: 등록할 때마다 첫 분리 요청이 약 130ms 만에 취소되고 다시 시작됨(같은 key 대체로 처리돼 결과 영향 없음, 비용 작음). 후속 정리 대상.
- 미검증: 실제 iPhone, 실사진, WebGPU. AWS는 계약 문서만, 리소스 생성 없음.
- 커밋: `33121ee`(색) · `65a3909`(런타임) · 이 문서 커밋.

### 2026-12-07 · STEP 04 Personal Intelligence (`feature/personal-intelligence`, 운영 반영 승인)

- 운영 반영: 사용자 승인(21:08). Preview `dpl_Fd8rd62uZkwSbWEQfxNvXYBKm36R` 검수 — 375·390·430·데스크톱, 기억 명령(신체 치수 거부)·저장 코디 블록·규칙 모드 표시·추정 취향 "내 취향 아님"·취향 분석 패널, 콘솔 오류는 Preview 전용 Vercel 툴바 CSP 차단뿐.
- 운영: `f62d389` → `f2509ad` fast-forward, `dpl_HyCBpN8rT2X68dSgn5aQ57qTecKq` READY, alias 일치. Smoke: 번들 `index-DWhRsLkt.js`(검수한 Preview와 동일), `/api/llm/models` → `{available:false}`, `/api/weather` 응답 정상. 운영 화면 조작 확인은 컴퓨터 연결이 끊겨 서버 측 확인으로 대신함. 롤백: `dpl_AJy9EUBALQhipUd3N2Jrv7pJG1iY`.

- 기반: STEP 03 + `feature/style-memory-engine` 병합(전체 코디 빔 탐색·제약·취향 분리는 재개발하지 않음).
- 변경:
  - `tasteModel.ts`: 행동별 가중·45일 감쇠·상한·신뢰도·억제.
  - `memoryRecords.ts`: 기억 레코드·관련 기억 검색·민감 정보 거부.
  - `styleProfile.ts`: 상황·계절별, 데이터 부족 표시.
  - `shoppingIntelligence.purchaseFit`: 예상 활용도와 착용 기록 구분, 확인 가격만.
  - `lookEngine` exclude·lookShortfall.
  - `personalBackup.ts`: 백업에 개인화 포함, 합치기만.
  - `visionContract.ts`: STEP 05 계약.
  - 에이전트 도구 `get_style_profile`·`recall_memory`, Context Builder 관련 기억 3줄.
  - MY 기억 화면 "행동에서 추정한 취향"(근거·내 취향 아님), 취향 분석 패널 상황별 경향.
  - 홈·대화 기억 명령 공통화, 프로액티브 2종(오래 안 입은 옷·새 위시리스트).
- 테스트:
  - `personal-intelligence-check` 16개, npm test 전체, eval 54/54·50/50·10/20(변화 없음), lint·typecheck·build:alpha.
  - 브라우저 기억·프로필·STEP 01~03 회귀.
  - 6배 CPU 제한 성능은 STEP 04 전과 같은 수준.
- 비교:
  - 엔진 전후(색 충돌 348→49 등).
  - 시뮬레이션 21~30일 수락률: 학습 없음 23%, 기존 63%, 새 모델 71%. 싫은 습관 코트 9.2%→1.7%.
  - 시뮬레이션이라 실제 효과는 미검증. 상세 `docs/ai/personal-intelligence.md`.
- 색: OKLCH·CIEDE2000 비교 결과 일관된 우위가 없어 CIELAB 유지. 선명한 원색 이름 오류는 견본 부족 탓이라 견본 추가는 결정 필요.
- 미검증: 실사용 학습 효과·수락률·만족도, 실기기, 실제 LLM 설명.
- 다음: 실사용 데이터로 가중치 보정, STEP 05(팔레트·임베딩), 색 견본 결정.

### 2026-12-07 · STEP 03 LLM & Intelligent Agent (`feature/llm-agent-step03`, 검수 대기)

- 기반: STEP 02 `feature/continuous-conversation`.
- 변경:
  - `agent/llm/router.ts`: Hybrid Model Router(우선순위·가용성 캐시·동의·유료 차단·기록 예산·사용 기록).
  - `agent/llm/runtimes.ts`: Mac FM → Mac 로컬 OpenAI 호환(Ollama/MLX/llama.cpp) → 동의한 외부 프록시. 없으면 규칙 모드.
  - `agent/llm/agentTurn.ts`·`contextBuilder.ts`: 실제 상태 라벨, 요청 ID·revision, 짧은 브리프 + 도구 검색.
  - `agent/llm/tools.ts`: 도구 20개(코디에서 빼기≠삭제, 날씨 비추측, 가격 없음, 여행 적용 승인).
  - `agent/llm/adapters.ts`: 규칙 플래너 확장, 일상 대화·삭제 거부 답.
  - `api/llm/[...route].js`: 서버 키·동의 헤더·서버가 모델 결정·재시도/유료 폴백 없음. 환경변수 없으면 꺼짐.
  - `agent/ContextChat.tsx`: 라우터 → runAgent, 프레임 단위 스트리밍, 작업 공간 자동 적용(되돌리기), 오래된 결과 미적용, "제한된 규칙 모드 · AI 미연결" 표시.
  - 채팅 UI: 카드와 입력창을 한 표면으로 합치고 입력 여백 정리(사용자 피드백).
  - 저장 코디 검색·착용 분석 블록, 여행 다른 날짜 적용 버튼.
- 테스트: `llm-step03-check` 15개, eval step03 54/54·기본 50/50·holdout 20개 중 10개(규칙, 불변식 위반 0), npm test·lint·typecheck·build:alpha 통과. 상세 `docs/ai/llm-step03.md`.
- 미검증: 실제 LLM 품질(Mac 미연결·가중치 차단), iPhone 실기기, 외부 모델(키·동의 UI 없음).
- 다음: Mac에서 Qwen/Foundation Models eval → 외부 모델 사용 여부 결정 → 네이티브 Foundation Models 대화 메서드.

### 2026-12-07 · STEP 02 Continuous Conversation (`feature/continuous-conversation`, 검수 대기)

- 기반: STEP 01 `ux/wardrobe-workspace` + `feature/llm-agent-contract` 병합(Model Adapter·Tool Registry).
- 변경:
  - `agent/ContextChat.tsx`: 렌즈 → 대화 카드 → 전체 스레드. 기존 Composer·FocusChat·Conversation 재사용.
  - `agent/workContext.ts`: Context Contract, 게시 저장소, revision, 모델 직렬화.
  - `agent/conversationAgent.ts`: 일반/과업 분리, 엔진 기반 답, adapter 문장화와 폴백.
  - `agent/uiBlocks.ts`·`agent/BlockView.tsx`: 6종 블록 registry와 검증.
  - 게시: 작업 공간·옷장·위시리스트·여행 날짜·저장 코디·기록.
- 검증: conversation-check, 브라우저 시나리오(옷장·작업 공간 고정·여행 날짜·전환·초안·IME·프레임), 회귀, npm test 23개·build 통과. 상세 `docs/ai/conversation-contract.md`.
- 미검증: 실기기 키보드·safe-area·VoiceOver, 위시리스트 화면 데이터, 실제 LLM.

### 2026-12-07 · Continuous Workspace: Wardrobe First (`ux/wardrobe-workspace`, 검수 대기)

- 기존: 옷장 → 직접 코디가 `go('direct')`로 옷장 레이어를 교체해 스크롤·선택이 사라지고, 기존 홈 코디에 옷이 더해졌다.
- 변경: 보유 의류를 누르면 하나의 Optical Surface가 포커스 → 상세 → 코디로 자라고 다시 접힌다(`ui/WardrobeWorkspace.tsx`). 코디 단계는 기존 `OutfitCanvas`(`embedded`)와 `StylingDock`을 그대로 쓴다. AI 추천은 고정 + `arrange`.
- 검증: 375/390/430/1280에서 흐름 전체, 검색어·스크롤 유지, 저장, 쓸어내리기·바깥 터치 복귀, 직접 코디 페이지 회귀, npm test·lint·build 통과. 상세 `docs/product/wardrobe-workspace.md`.
- 미검증: 실기기 iPhone, 위시리스트 데이터, 브라우저 뒤로가기로 접기.
### 2026-12-07 · LLM·Agent 실행 계약 (`feature/llm-agent-contract`)

- 목적: 규칙 기반 대화와 실제 언어 모델 실행을 같은 계약으로 분리하고, 옷장 검색·취향·추천·고정·교체·저장을 검증 가능한 도구로 연결.
- 변경: `agent/llm/`(contract·tools·adapters·runAgent), `native/StylingAgent.swift`, `server/local-agent.mjs`, `vite.config.js`(`/api/agent-model`, 로컬 전용), `agent/outfitAgent.ts` 어휘·후보 선택 수정, `scripts/agent-contract-check.mjs`(npm test), `scripts/agent-eval.mjs`, `docs/ai/`.
- 테스트: 계약 검사 통과, 한국어 50개 규칙 기반 50/50(같은 세트로 수정해 과대평가), 불변식 위반 0, npm test 22개·lint·typecheck·build:alpha 통과.
- 미검증: Mac Foundation Models 실행과 Swift 컴파일, Qwen 양자화 모델 비교(Mac 연결 끊김·가중치 다운로드 차단). 실행 방법은 docs/ai/agent-contract.md.
- 다음: Mac에서 실측 → 채팅 UI에 `runAgent` 연결.
### 2026-12-07 · Personal Style & Memory Engine (`feature/style-memory-engine`, 운영 미반영)

- `lookEngine.recommendLooks`: 슬롯별 상위 10개 후보를 빔 32개로 조합해 코디 전체를 평가(색·스타일 궁합, 선명한 색 과다, 계절, 보유/후보, 착용 주기, 말한 취향/추론 취향 분리, 교체·거절 피드백), 서로 다른 코디 최대 3개와 근거·의류 ID 반환. `arrange`·`suggestions` 호출 형태 유지.
- 새 파일 `outfitHarmony.ts`, `colorScience.ts`, `styleMemory.ts`, `useStyleMemory.ts`. 코디 결과·스타일리스트·홈·여행에 연결, 교체 피드백 `look.feedback` 기록.
- 생성 옷장 300개 비교: 색 충돌 348→49, 계절 불일치 629→81, 보유 옷 있는데 위시리스트 497→0, 호출 0.76ms. 상세 `docs/ai/style-memory-engine.md`.
- 테스트: `scripts/style-engine-check.mjs`(npm test 등록), 기존 21개 스위트, 여행·코디 저장·홈 화면 회귀 통과. 근거 화면 표시와 실사용 보정은 미완.
### 2026-12-07 · On-Device Vision 최적화 (`perf/on-device-vision`, 운영 미반영)

- 기준선: 배경 휴리스틱이 어두운 소파·콘크리트 위 옷을 크게 잘라낸 채 확인 없이 통과(42장 중 8장 IoU<0.9), 사진마다 Worker·런타임·모델을 다시 올림(2.35초).
- 변경: `subjectMask.ts` 장기 Worker(큐·취소·시간 초과·45초 유휴 해제·오류 복구·환경 감지), `public/cutout-worker.js` Cache Storage + SHA-256 확인, `photoTools.separatePhoto` 모델 우선 + 휴리스틱 교차 확인(겹침 0.9 미만이면 확인 요청), 휴리스틱이 답을 냈을 때 모델 대기 12초 상한.
- 결과(합성 42장, 클라우드 Chromium): 평균 IoU 0.856→0.955, 0.9 미만 12→4장, 사진당 중앙값 2.27→1.56초, 평균 1.43→1.59초, 메모리 최대 467→539MB. 상세 `docs/qa/on-device-vision-2026-12-07.md`.
- 채택하지 않음: ORT 1.31 WASM(이득 없음), WebGPU(미검증·런타임 29MB), ISNet(품질 최고지만 179MB), BiRefNet lite(메모리 부족), FashionSigLIP(813MB, 분리 모델 아님).
- 테스트: `scripts/vision-worker-check.mjs`(npm test 등록), 벤치 `scripts/vision-bench/`. 실기기·실사진·완전 오프라인 미검증.

### 2026-12-05 · Alpha Polish 1단계 (`polish/optical-coherence`)

- 목적: 사용자 검수 지시서 3건(Alpha UI Polish, UX Regression & Travel, Optical Coherence)의 시각 정리 범위. 제스처·성능은 2단계로 분리(사용자 결정).
- 사용자 결정: 배경은 시안 A·B·C 비교 후 **A Key Light** 채택. 주요 저장 버튼(치수 저장·여행 저장)은 Ink 유지, 빈 상태·보조 버튼만 Optical.
- 변경: 입력 포커스를 `ui/fieldMaterial.css` 하나로 통합(터치·포인터는 은은한 광학 반응, 키보드 Tab만 2px 링). 화면별 링 규칙 6곳 제거. MY 카드 외곽선·열림 상태를 광학 경계로. 상품 링크 우측 아이콘 하나만(빈 값=붙여넣기, 값=지우기). 채팅 `제안 적용` 칩 표면. 여행 달력 펼침 시 기간 적용이 Dock 위로 오도록 실측 스크롤. 여행 코디 툴바 한 줄(날짜 고정을 아이콘 토글로). `ui/PearlField.tsx` Key Light.
- 이미 해결돼 있어 손대지 않은 항목: 신체 치수-저장 버튼 간격(약 15px), MY 확장 모션(연속, 약 300ms), 홈 첫 옷 등록 Optical 버튼, 여행 IME 검색, 날씨 출처 표기 위치, 추천 질문 칩.
- 테스트: npm test 12개 스위트·lint·typecheck·build:alpha 통과. 375/390/430/1240 가로 넘침 없음. 로컬(클라우드 Chromium, Open-Meteo 응답 고정값)과 Preview(실제 날씨)에서 확인. 실기기 iPhone 미검증.
- 작업 환경 메모: Cowork VM은 브라우저 다운로드가 막혀 있어 클라우드 작업 공간에서 공개 저장소를 클론해 개발·Playwright 검수 후 변경 파일만 Mac worktree로 옮겨 커밋했다. 클라우드는 Open-Meteo가 막혀 있어 Playwright route로 응답을 고정했다.

### 2026-12-05 · 문서 통합과 인수인계 (docs)

- 목적: 장기 개발 지침을 기존 문서와 통합하고, 새 세션이 최소 컨텍스트로 이어갈 수 있게 한다.
- 변경: `CLAUDE.md`·`AGENTS.md`·`docs/HANDOFF.md`·`docs/product/brand-and-design.md`·`docs/product/roadmap.md` 신규, `README.md`의 낡은 디자인 기준(Aqua)과 Notion 링크 수정. 코드 변경 없음.
- 테스트: 문서 안 파일 경로 존재 확인. 앱 테스트는 코드 변경이 없어 다시 돌리지 않음.
- 미해결: 위 표 참조. 커밋: 작업 브랜치의 이 문서 커밋.

### 2026-12-05 · GitHub 동기화와 여행 채팅 날짜 질문 수정 (`6507bf1`)

- 목적: 운영 배포 뒤 GitHub `main`과 운영 버전을 맞추고, 여행 채팅이 이미 고른 날짜를 다시 묻는 문제를 수정.
- 원인: 날짜 컨텍스트는 정상 전달되었다. "이날 뭐 입을까?"가 어떤 의도 정규식에도 맞지 않아 "어느 날…"을 묻는 기본 답변으로 빠졌다.
- 변경: `TripWorkspace.tsx` 두 줄. "뭐/무엇을/어떻게 입…"을 기존 코디 추천으로 연결하고, 기본 답변에 선택 날짜를 넣었다.
- 테스트: npm test 12개 스위트, lint 0, build:alpha 통과. Preview와 운영의 샘플 옷장에서 "12월 17일 낮에 입을 조합을 내 옷에서 골랐어요"와 제안을 확인.
- 배포: 작업 브랜치 → `main` fast-forward(`50e0c87..6507bf1`, 강제 push 없음) → 운영 자동 배포. QA 기록 커밋 `20d965b` 포함.

### 2026-12-05 · ChatGPT Alpha 작업 인수와 운영 배포 (`7fd5cce`)

- ChatGPT Work의 여행 IME 검색·날짜별 예보·채팅 바인딩(`572b9f3`·`9c2a186`·`7fd5cce`)을 회귀 검사한 뒤 운영에 배포.
- 확인: 제주·제주도·부산·도쿄·Tokyo·오사카 조합 중 검색, 제주 12/15–18 저장·좌표·시간대·새로고침 유지, 4일치 날씨 잘림 없음, 예보 범위 밖 "미제공", 375/390/430/1240 가로 넘침 없음, 옷장·직접 코디·저장 코디·가상 피팅·MY·바텀시트 회귀 없음.

### Product Refinement — 독자 판단 수정 (design/motion-restraint)
- 홈: 날씨를 못 받으면 상태 한 줄만 표시(빈 '—' 세 줄 제거). 프로필 기본 이미지는 bello 안경 대신 사람 아이콘(안경은 bello 탭·대화 전용 의미로 정리).
- Dock 옆 컬러 도구: 떠 있는 기울어진 막대 → Dock과 같은 재질의 원형 버튼, 기울기 완화.
- 옷장: 개수 중복 표시 제거(제목 아래 '샘플 · 21벌'만, 검색·필터·카테고리 진입 시에만 결과 수 표시).
- 옷장 포켓 메뉴: 화면 전체 블러 → 옅은 dim.
- 상세 패널: 패널 아래 틈으로 그리드 캡션이 비치던 문제 → 하단 페이지색 wash.
- 저장 코디 스택: 옆 카드가 화면 안쪽 18px 선에서 잘리던 것 → 화면 가장자리에서 잘림.
- 대화 진입 버튼(안경): 스크롤 중에는 비켜났다가 멈추면 복귀(내용 가림 감소).
- 의류 위치 회귀: 탭·고정·닫기 0px 변화 유지.
- 남은 항목: 여행 폼의 비활성 '여행 저장' 대비가 낮음, 저장 코디 색 점이 페이지 점처럼 읽힘, 실기기(iPhone) 미검증.

### Liquid Glass & Soft Motion (design/liquid-polish, design/motion-restraint 위)
- 목적: 떠 있는 컨트롤 전체를 하나의 Liquid Glass 재질로 통일하고, 검은 선택 pill과 재질이 섞인 어색한 조합을 정리, 모션을 부드럽게.
- 변경: `ui/liquidGlass.css`(신규, main.tsx 마지막 레이어), `ui/brand.css` 모션 토큰, `ui/livingMaterial.ts` 스프링, `agent/ContextChat.tsx` 스프링.
- 구현: 배경에 Pearl·Opal·Iris 깊이(유리가 굴절할 대상). 재질 = blur+saturate(Chromium은 #bello-hybrid 굴절 추가)+상단 밝은 베일+그라데이션 림+스페큘러/코스틱 엣지+Iris 그림자. 대상: Dock·컬러 도구·Composer·검색·세그먼트·저장 보기 전환·떠 있는 도구·bello 진입·대화 peek·포켓·상세 패널·직접 코디 dock·시트·프로필. 선택은 검은 slab 대신 밝은 유리 렌즈(모든 morphing-control 공통). Ink는 화면당 주 액션만. 필드는 같은 계열 얇은 유리. 비활성 주 버튼 이중 흐림 제거.
- 모션: release 340ms·state 220ms·reveal 320ms·space 520ms(ease-out-expo 계열), 렌즈 스프링 320/28(감쇠비≈.83), 화면 진입 8px 페이드, 누름 .94 → 부드럽게 복귀. reduced-motion·reduced-transparency 대응.
- 검증: lint/test/typecheck/build 통과, 의류 위치 회귀 0px, 전후 14화면·조작 영상(liquid-before/after.mp4). iPhone 실기기 미검증(Safari는 굴절 없이 blur+saturate 경로).
- 남은 것: 저장 코디 카드·MY 카드 등 콘텐츠 카드는 기존 오팔 유지(유리 아님), 캘린더 오늘 표시는 Ink 유지.

### Product Design Refinement 2 — 옷장·코디 작업 공간 (design/liquid-polish)
- 목적: Product Design Refinement 지시(과한 광택·반발 제거, 옷장·코디 우선, 터치·중첩·가림 감소) + 사용자 레퍼런스(Bento grid, Coverflow, Glass, 편집 숫자 타이포) 적용.
- 연속 사용으로 찾은 문제와 수정:
  - 코디할 옷 선택: 결과 버튼이 옷 위에 떠 있고 '선택 취소'가 목록 맨 끝(약 2,800px 아래)에 있었음 → Dock 위 한 줄 유리 바(취소 · N벌 선택 · 코디하기). 선택 중에는 3열 그리드, 선택한 옷은 옅은 유리 판+체크(두꺼운 테두리 없음), bello 진입 버튼 숨김.
  - 직접 코디 하단 4겹(조절 줄·옷장에서 고르기·Composer·Dock) → '옷장에서 고르기'를 조절 줄의 옷걸이 버튼으로 접어 캔버스 확대. 옷이 없을 때만 큰 버튼 유지.
  - 교체 중·옷장 서랍 열림 중 Composer가 후보/목록을 가림 → 해당 작업 중 Composer 숨김. 교체 패널 유리 재질.
  - 옷장 전체 조망 → Bento: 가장 많은 카테고리는 가로 전체(큰 숫자), 다음은 세로로 긴 칸, 홀수로 남는 마지막 칸은 가로로 넓힘.
  - 저장 코디·교체 후보 → Coverflow(가운데는 정면, 양옆은 세로축으로 돌아 물러남).
  - 광택 정리: 림·스페큘러 약화, 누름 .97, 스프링 반발 0(감쇠비≈.94).
- 변경 파일: Closet.tsx, OutfitCanvas.tsx, ui/LivingWardrobe.tsx, ui/RecordStack.tsx, ui/StylingDock.tsx, ui/garmentTools.css, ui/liquidGlass.css, ui/livingMaterial.ts.
- 검증: lint/test/typecheck/build 통과. 의류 위치 회귀 0px(탭·고정·닫기), 서랍은 기존대로 한 장 축소. 전후 화면 refine-before-after.png, 동선 영상 refine-before/after.mp4. iPhone 실기기 미검증.
- 남은 것: 떠 있는 옷 도구(고정·교체·제거·AI 수정)가 옆 옷을 일부 가림, 조절(작게·크게·회전)은 아래 줄에 따로 있음 — 하나로 합칠지 검토. MY·여행 화면에는 공통 원칙만 적용(구조 변경 없음).

### Additional UI References 반영 (design/liquid-polish)
- Bento: 옷장 전체 조망에서 제거(일반 탐색은 균일한 유리 트레이 2열, 큰 숫자 캡션만 유지) → 저장 코디 갤러리에 적용(5개마다 가장 최근 코디가 가로 전체·16:10, 나머지는 2열).
- Coverflow: 회전 축소(저장 코디 34°→14°, 교체 후보 30°→12°), 반발 없음. 스택 보기·가로 스와이프와 같은 구조 위에서 동작.
- Glass: Chromium 굴절(#bello-hybrid) 제거, saturate 1.9→1.45, 베일·림·스페큘러 약화, Pearl/Iris로 색 확산. Composer·Dock·Floating Tools·시트 동일 재질 유지.
- 데이터 시각화: 옷장 분석 '옷장 활용도'에 원형 게이지(실제 착장 기록 ÷ 보유 의류, 두꺼운 둥근 끝 선, Ink on Opal, 호 끝에만 옅은 Iris glow). 기록이 없으면 기존 안내 문구 유지.
- 보류: 여행 준비 상태 게이지 — `packed` 필드는 저장되지만 화면·입력 흐름이 없어 측정값이 없음(임의 진행률 표시 금지). Stacked Task Objects — 현재 AI 작업은 한 번에 하나이고 실제 단계 상태가 노출되지 않아 쌓을 대상이 없음. 동시 작업(여러 코디 생성·분석 대기열)이 생기면 재검토.
- 검증: lint/test/typecheck/build 통과, 의류 위치 회귀 0px, 전후 refine2-before-after.png, 동선 영상 refine2-after.mp4. 활용도 게이지는 샘플 옷장에 착장 기록 3건을 주입해 확인(브라우저 에뮬레이션). iPhone 미검증.

### Advanced UI/UX Evolution 1차 + Reusable Core 기록 (design/liquid-polish)
- Object-centric: 직접 코디에서 옷을 누르면 떠 있는 도구(옆 옷을 가림)와 아래 조절 줄(작게·크게·회전·맨 앞으로)로 나뉘던 조작을 **하나의 도구줄**로 통합. 조절 줄 자리(52px 고정)에 이름 · 고정 · 교체 · 빼기 · 조절 · AI(위시리스트 옷은 구매). '조절'을 누르면 같은 자리에서 작게·크게·회전·맨 앞으로. 캔버스 위에는 아무것도 뜨지 않고 아래 영역도 움직이지 않음. 고정한 옷은 교체·빼기·조절 비활성(AI 수정은 가능). 선택한 옷 외에는 살짝 물러남(opacity .42, 도구줄이 열린 동안만). 빈 곳을 누르면 선택 해제. 홈은 같은 버튼·순서의 떠 있는 도구 유지(홈에는 조절 줄이 없음).
- 캔버스 높이: 51dvh → 화면 높이에서 머리글·도구줄·입력창·Dock를 뺀 값(최대 640px). 빈 띠 제거.
- Adaptive Composition(`outfitLayout.composeLayout`): 묶음을 경계 기준으로 수직 중앙, 작은 묶음은 최대 1.12배까지 프레임을 채움, 8벌 이상 격자의 마지막 줄 가운데 정렬. 고정 위치가 있으면 기존대로 아무것도 옮기지 않음.
- Visual Intelligence: 착용 요약 블록을 많이 입은 순으로 정렬하고 최다 착용 대비 막대 표시(실제 횟수). Generative UI 레지스트리는 이미 Palette·Compare·Saved looks·Candidates·Trip day·Purchase fit·Wear summary를 데이터 계약으로 갖고 있어 새 타입은 추가하지 않음(Task Status·Inline Actions는 실제 다단계 작업 상태가 생길 때).
- Reusable Core: `docs/core/core-inventory.md`에 CORE/HYBRID/PRODUCT 감사 기록. `ui/viz/RingGauge.tsx`를 제품 데이터·색 없이 분리(첫 CORE 모듈), `outfitLayout.ts`에 HYBRID 표기.
- 검증: lint/test/typecheck/build 통과. 의류 위치: 탭·고정·닫기 0px. 고정 → 다른 화면 → 복귀 시 고정 유지, 빼기 → 되돌리기 복원 확인. 전후 evolution-before-after.png, 조작 영상 object-bar-before/after.mp4. iPhone 실기기 미검증.
- 남은 것: 홈 떠 있는 도구의 가림, 여행 준비 상태(입력 흐름 없음), HYBRID 모듈의 파라미터 분리.

### Intelligence Workspace 1차 — 한 흐름 완성 (design/liquid-polish)
- 흐름: 옷장 선택(3열·선택 바) → 코디하기 → 옷 고정(도구줄) → 다른 옷에서 **AI** → 같은 자리에서 AI 제안(Coverflow 후보 + 근거) → 교체 확정 → 되돌리기/다시 실행 → 저장. 전에는 AI 버튼이 작업 공간을 떠나 홈 대화로 이동했음.
- AI 제안은 작업 공간 안에서: 고정한 옷과 나머지 옷은 그대로, 누른 옷의 자리만 후보를 다시 정렬. 근거는 실제 함수에서만 나옴(`outfitHarmony` colorPair·paletteEcho·stylePair, `lookEngine.affinity` 저장 +3/착용 +5). 이 후보를 다른 후보와 구별하지 못하는 근거(예: 남은 무채색 옷이 "어떤 색과도 어울려요")는 숨김. 점수 숫자는 보여주지 않음. LLM 호출 없음 → 패널에 "규칙 기반 · 색 조화·분위기·저장/착용 기록으로 순서를 정했어요" 표기.
- 고정 옷에서 AI를 누르면(또는 후보가 없으면) 기존처럼 모든 고정을 유지한 채 대화로 요청(LLM 연결 시 LLM, 아니면 규칙 모드).
- 출처 구분: AI가 바꾼 옷은 도구줄 이름 옆 `AI` 표시와 조절 줄 "AI 교체 N", 실행 취소 라벨 "AI 부분 교체". 사람이 직접 교체하면 AI 표시가 지워짐. 상태는 `look.aiTouched`에 보존.
- 예측 제안: 코디에 신발이 없고 옷장에 신발이 있으면 조절 줄에 "신발 추가 · 이름"(같은 순위 함수의 1위) 한 번만. 누르면 추가(되돌리기 가능), ×로 이 조합에서는 다시 안 보임. 팝업·자동 적용·화면 이동 없음.
- 일반 '교체'도 같은 순위를 씀(근거 문구는 AI 제안에서만).
- 자체 개발 vs 외부: 순위·근거·구도·도구줄·출처 표시 모두 자체 코드. 외부는 React·motion(애니메이션), react-icons(아이콘)뿐. 유료 API·AWS 사용 없음.
- 검증: lint/test(+replacement-ranking-check)/typecheck/build 통과. 의류 위치 0px, 고정 유지·복귀, 되돌리기/다시 실행, 빠른 연속 조작 25회+AI 열기/취소 5회 오류 0·페이지 스크롤 0, 후보 이동 시 패널 높이 고정. 영상 intelligence-flow.mp4. iPhone 미검증, 실제 LLM 연결 상태 미검증(로컬 모델 없음).

## 2026-12-08 · 기능 완성 스프린트 1 (캘린더·여행·MY)
- 캘린더: 월/주 전환을 제목 탭에 숨기지 않고 월 행 오른쪽 `월 | 주` 토글로 노출. 주 보기는 날짜 아래 7일 코디 줄(입은 코디는 진하게, 계획은 흐리게+보라 테두리, 빈 날은 비어 있음). 선택 날짜는 월↔주 전환에도 유지.
- 계획 ≠ 착용: 오늘·미래 날짜에 "이날 입을 코디 계획하기" → 저장 코디 시트에서 선택 → `look.plans`에만 저장. 착용 통계(`look.wear`)에는 들어가지 않음. 계획된 날은 날짜 아래 빈 링, 날짜 패널은 "예정 코디 · 이름" + 메뉴(코디 편집·계획 삭제) + "입었어요 · 착용 기록으로 남기기"(누를 때만 착용으로 옮김).
- 여행: 날짜별 코디에서 준비물 자동 집계(`packingIds`, 중복 제거, 카테고리 순). 각 항목에 "1일차 · 3일차 · 2번 입어요", 체크하면 `trip.packed`에 저장, "N벌 중 M벌 챙김". 코디를 바꾸면 목록이 즉시 다시 계산됨. 날씨는 지역 미지정이면 그 사실을 그대로 표시(추정값 없음).
- MY: 실제 수치만 — 보유 옷·저장 코디·착장 기록 개수, 최근 90일 자주 입은 옷(횟수), 90일 기록이 없는 옷(최근 기록 3건 이상일 때만; 기록이 적으면 판단하지 않는다고 표시). 기존 기억·추정 표시·백업·학습 기록은 유지.
- 분류(YEIWON CORE): Calendar = HYBRID(`thumbForDay` 주입), 준비물 집계 = PRODUCT. `docs/core/core-inventory.md` 갱신.
- 검증: lint/test/typecheck/build 통과. 시드 데이터로 브라우저 촬영(달·주·계획 시트·계획일·여행 준비물·체크·MY). iPhone 미검증.

## 2026-12-08 · 기능 완성 스프린트 2 (구매 판단 · AI 한계 표시)
- 살말 판단 화면에 "확인한 정보" 목록: 상품 식별·가격·색상·소재·실측. 저장된 근거가 없는 항목은 값 대신 `미확인`(흐린 글씨)으로 표시, 추정값을 만들지 않음. 색은 판매처 옵션이면 "판매처 옵션", 직접 지정이면 "직접 지정", 나머지는 "판매처 옵션 미확인". 가격은 출처(등록한 가격 / 저장한 판매처 표시 가격)를 같이 표시. 기존 동일·유사·용도 겹침 비교는 그대로(가짜 적합도 점수 없음).
- 엔진: `shoppingIntelligence.ts` `purchaseFacts()`(PRODUCT), `shopping-intelligence-check.mjs`에 확인/미확인 단언 추가.
- AI 한계 표시 점검: 모델이 없거나 실패하면 답변에 "제한된 규칙 모드 · AI 미연결" 표시, 실패 시 "응답에 실패해서 규칙으로 답했어요" 문구가 이미 있음. AI 부분 교체는 "규칙 기반 · …" 표시. 유료 API 사용 없음. 변경 없음.

## 2026-12-08 · Autonomous Agent & LLM Intelligence (+ 날짜 제목 수정)
- 목적: 단순 LLM 연결이 아니라 BELLO 전용 에이전트 실행 체계 보강. 상세 `docs/ai/agent-runtime.md`.
- 날짜 제목: 요일 괄호 제거("12월 10일 목요일", 여행 칩 "12월 15일 화"). 날짜 이동 시 제목은 고정된 채 글자만 굴러 바뀌고(위치 변화 0px 측정), 본문은 빈 화면 없이 바뀜.
- 추가(CORE): `core/agent/taskState.ts`, `executor.ts`, `retrieval.ts`. (PRODUCT): `agent/knowledge.ts`, `verifyRun.ts`, `agentTasks.ts`.
- 도구: `plan_trip`, `get_packing_list`, `recommend_outfit.exclude_recent_days`, 하이브리드 `search_wardrobe`, `profile` 블록. 같은 도구 호출은 한 번만 실행. 실행 결과는 `verifyRun`으로 결정적 검증.
- UI: 실제 도구 단계만 보여주는 작업 흐름(TaskTrail), 재시작 후 "중단된 작업 · 다시 시도", 여행 초안 블록(날짜별 코디 + 준비물 + "N일에 적용"), 취향 블록(명시/기록/추정 분리 + 고치기).
- 버그 수정: 여행 화면에서 공용 채팅의 일반 '여행' 컨텍스트가 여행 날짜 컨텍스트를 덮던 문제(`currentWorkContext`가 `page:` 발행을 후순위로). "최근 입은 옷 빼고" 요청이 제외를 모르는 옛 규칙 답변으로 가던 문제.
- 검증: 시나리오 36/36(표본 내), 홀드아웃 12개 6/12(미조정, 안전 규칙 위반 0), 기존 50/50·54/54, 기존 홀드아웃 10/20(변경 전과 동일). 브라우저(390×844, 샘플)에서 A 여행 초안→적용→여행 화면 준비물 9벌 일치, C 구매 분석, D 최근 14일 8벌 제외, E 취향 분리, 중단 작업 복원 확인. **실제 LLM·iPhone 미검증.**

## 2026-12-08 · MCP · Product Intelligence · Semantic Shopping (+ 요일 표시 복원)
- 요일: 괄호만 없애고 요일은 유지. 제목 너비 고정 때문에 요일이 잘릴 수 있던 문제 수정(375·390·430에서 잘림 0 측정), 여행 기간·날씨 제목·준비물에 요일 추가.
- 상세: `docs/ai/product-intelligence.md`. 외부 정보원 조사(무신사 MCP는 파트너 전용, 네이버 쇼핑 검색 API 2026-07-31 종료), 실제 링크 22개(29CM 6/6, Taylor Stitch 5/5, 무신사 0/6, W컨셉 0/5 — 우회 안 함).
- CORE: `core/product/{entity,price,match,query}.ts`, `core/mcp/{schema,server,client}.ts`. PRODUCT: `agent/{mcpTools,priceLog,shoppingQuery}.ts`, `scripts/bello-mcp.mjs`.
- 에이전트 도구: find_products / check_owned_similar / compare_prices / add_purchase_to_wardrobe(승인). UI: 상품 스트립·가격 행·옷장 추가 블록, 구매 판단 화면 에디토리얼 재구성.
- 수정: 추천이 위시리스트 상품을 보유 옷처럼 쓰던 문제, 위시리스트 선택이 대화에서 사라지던 문제, 링크 수집 소재 누락.
- 검증: 테스트 체인에 core-agent / agent-scenarios(44/44) / product-core / product-links-eval / mcp-check 추가, 공식 MCP SDK 클라이언트 호환 확인, 모바일 쇼핑 흐름 A·C·D·E 촬영. **실제 LLM·iPhone·외부 AI 앱 등록 미검증.**

## 2026-12-09 — Native iOS 실기 빌드 (b9b2729)

- Mac `~/Developer/bello-device-ios/ios` 에 b9b2729 웹 번들 + 기존 Xcode 프로젝트 조립 (bello-ios 워크트리는 손대지 않음).
- Xcode 26: SPM 해석 성공(capacitor-swift-pm 8.6.3), **iPhone 18 Pro 시뮬레이터 빌드·실행 성공**, 콘솔 `WebView loaded`.
- 경고 2건(BelloNativePlugin.swift: Sendable self 캡처, weak 캡처 불일치) — 오류 아님, 미수정.
- 시뮬레이터 화면 육안 검수: 미검증(Simulator 앱이 원격 제어 대상에서 조회되지 않음).
- 실제 iPhone: 미검증. 필요한 사용자 조작 — Signing & Capabilities에서 Personal Team(Apple ID) 선택, iPhone 연결 후 대상 선택, 기기에서 개발자 모드 켜기·개발자 인증서 신뢰.
- 미구현: Share Extension·App Groups·딥링크, Widget/App Intents, 네이티브 Dock 실험, SQLite/Keychain 이전, 실기 성능 측정.
- Mac 정리 대상: `~/Developer/_to_delete/bello-device-failed-clone`, `~/Developer/_bello-device-transfer` (삭제 권한 없어서 남겨 둠).

## 2026-12-09 — Linux·컨테이너 실행 환경 + UI 정리

**목적**: Production(Vercel)과 분리된 Engineering Lab. 실제 Linux·컨테이너로 백엔드·워커·DB·프록시를 돌리고 장애를 재현한다. 동시에 "UI가 요상해졌다"는 피드백 대응.

**UI(ff54cc3)**: 홈 입력창을 헤더로(콘텐츠 위 이중 플로팅 제거), 선택 표시의 청록 외곽선 제거(그림자·점 표시), MY 색 라벨을 옷 위에서 아래 범례로, 칩 숫자 기준선 정렬, 코디 이름 조사(`드레스과`→`드레스와`), 입력창 펼침 시 불투명도 상향. 전후: 390폭 8화면.

**인프라(이번 커밋)**
- 변경: `server/runtime/{main,db,jobs,kinds}.ts`, `infra/docker/*`, `compose.yaml`, `.dockerignore`, `scripts/{build-server,infra-lab}.mjs`, `living/Me.tsx`(서버 상태 줄), `docs/infra/linux-container-lab.md`
- 구조: proxy(nginx) → api(Node, sync·jobs·기존 api/*) → db(Postgres) / worker(같은 이미지). 공개 포트는 proxy 127.0.0.1:8088 하나. data 네트워크 internal.
- 기존 코드 재사용: 동기화 Lambda 핸들러, api/*.js, outfitAgent를 그대로 실행. 새로 쓴 것은 Postgres 어댑터와 작업 큐뿐.
- 검증 🐳(클라우드 Ubuntu VM): `npm run infra:lab -- --drills` 28/28. 장애 10종 재현, 구축 중 실제 결함 6건 수정(pg 유휴 오류로 api 종료, OOM poison job 무한 재시도, secret 권한, 속도 제한 오적용 등). 작업 지연 1029→61ms(LISTEN/NOTIFY).
- 미검증: Mac Docker Desktop·arm64 빌드, 실제 systemd 호스트, AWS(리소스 0개), Mac 로컬 LLM 추론 측정, 이미지 취약점 스캔, pg_dump 복원 리허설.
- 다음: Mac에서 `npm run infra:build && npm run infra:up` → arm64 확인, 그다음 승인 시 EC2 Lab 4시간 실습.

## 2026-12-09 — 디자인 방향 3안 · Liquid Glass 통일 · Terraform/CI

**디자인 3안** (`living/lab/`, `#/living/lab/fluid|gallery|editorial`, 제품 화면 미적용)
- 공통 상태 훅 `useWorkbench`: 탐색·선택·제자리 상세·고정·코디 추가/빼기·교체(rankReplacements)·되돌리기를 실제 저장 상태(living.look/pins)로 처리. 3안 모두 시나리오 검증 통과(추가→교체→되돌리기 상태값 확인).
- A Fluid Optical: 얇은 유리(굴절·반사광·무지갯빛 테두리, 손가락 따라 이동), SDF 도크가 도구로 분리/결합, 교체 후보가 물방울로 솟음, 상세에서 옷을 좌우로 끌면 3D 회전.
- B Spatial Gallery: 원근 곡선 옷걸이, 관성 회전 + 옷마다 진자 흔들림, 옷을 꺼내면 조명 아래 무대로, 도구는 끈에 달린 태그, 코디 선반.
- C Experimental Editorial: 거대 키네틱 단어, 내용 기반 비대칭 구도, 선택 = 잉크 필드 위 특집 지면, 도구 = 하나의 선에서 나오는 단어, 교체 = 타이포 목록, 코디 = 콜라주.
- 수정: MorphBar가 레이어 변경(light→ink) 시 다시 그리지 않던 버그.

**Liquid Glass 통일** (제품 화면): living.css 끝 "Liquid Glass system" — 흰 카드 전부 유리로, 진주빛 배경 필드, 손가락 반사광, 활성 탭 물방울. 홈 최근/저장 코디 판 빈 하단 제거. 도크 도구가 화면 밖으로 나가던 문제(layTools) 수정.

**Terraform/CI** (01d6a14): envs/bootstrap(S3 state + use_lockfile, GitHub OIDC plan/deploy 역할), modules/ecr, modules/github-oidc, prod/lab에 partial S3 backend. 워크플로 4종(경로별 실행). **이 VM에서는 terraform/tflint 실행이 정책상 막혀 fmt/validate 미실행** → GitHub Actions `terraform` 워크플로에서 첫 검증.
- 미검증: terraform validate/plan, Actions 첫 실행 결과, AWS(리소스 0개).

## 2026-12-10 — 물리적 행거 옷장 (velvetica.studio 레퍼런스)

- 옷장 '크게 보기'의 Drum을 `living/Rail.tsx`로 교체. 범용 기하·물리는 `core/interaction/rail.ts`(링 좌표, 원근 투영, 레일 경로, 감쇠 진자).
- 금속 링 레일(투영 계산으로 그려 고리가 레일 위에 정확히 걸림), 앞 옷은 정면·옆 옷은 옆으로 돌아감, 끝없는 회전, 관성·스냅, 레일 가속도에 따라 옷마다 흔들림. 상의·아우터·원피스는 나무 옷걸이, 하의는 집게 옷걸이, 원피스는 더 길게.
- 분류별 진열: 가방 = 유리 선반, 신발 = 계단식 받침, 기타 = 검은 트레이, 전체 = 레일 + 아래 작은 선반. 모아 보기(그리드) 유지.
- 앞 옷을 누르면 제자리에서 확대(공유 layoutId) → 위에서 매달린 상세, 고정·AI 코디(홈 요청으로 전달), 도크에 코디 담기(검정)·오늘 입음·이름 수정. 닫으면 원래 고리로 복귀.
- 검증: 375/390/430 에뮬레이션, 오류 없음. 실제 iPhone·120벌 성능 미측정(창 ±4개만 마운트).
- 이미지 준비: 옷 사진은 실루엣 기준 상단 정렬(Weighted hang). 사진 속 기존 옷걸이 감지는 미구현.

## 2026-12-10 — 가상공간 Liquid Glass 통일
- living.css 끝 "Virtual space": 모든 화면을 한 방(진주빛 벽·수평선·반사 바닥·위 조명)으로. 코디는 유리 받침 위, 달력·통계·캡션·여행 날짜는 유리 판, MY는 유리 구, 남은 흰 버튼 전부 유리. 검정은 주요 동작·선택 상태만.
- 옷걸이: 은색 고리(가는 선)·옅은 어깨·작은 집게로 축소.
- 검증: 8화면 390 에뮬레이션 오류 없음, npm test 통과. 실제 iPhone 미검증.
