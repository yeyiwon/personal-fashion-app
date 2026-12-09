# YEIWON CORE — 범용 기술과 BELLO 전용 기술 구분 (감사 1차, 2026-12-08)

목적: 앞으로 만드는 자체 기술을 BELLO 화면·데이터에 묶지 않고 다른 프로젝트에서도 쓸 수 있게 한다.
원칙: 지금은 **분리하지 않고 기록하고 경계를 지킨다.** 두 개 이상의 프로젝트에서 실제로 쓰일 때 독립 패키지로 옮긴다.
전면 리팩터링, 새 프레임워크, 저장소 통합은 하지 않는다. BELLO 제품 완성이 우선이다.

## 분류 기준

| 등급 | 뜻 | 규칙 |
| --- | --- | --- |
| **CORE** | 도메인 지식 없이 동작하는 기술 | 순수 함수·타입 계약·독립 테스트. 패션 타입(`Garment`, `Category`)·BELLO 문구·색을 import하지 않는다. 스타일은 호출 측 class/토큰으로. |
| **HYBRID** | 범용 알고리즘에 패션 파라미터가 섞인 것 | 다음 수정 때 알고리즘과 파라미터(앵커·가중치·카테고리 표)를 분리한다. |
| **PRODUCT** | BELLO 도메인·아트 디렉션 | 그대로 둔다. 다른 제품은 같은 CORE 위에 자기 디자인 시스템을 만든다. |

## 감사 결과

| 영역 | 모듈 | 등급 | 메모 |
| --- | --- | --- | --- |
| Data Visualization | `ui/viz/RingGauge.tsx` | CORE | 이번 스프린트에서 분리. 비율만 받고 색·문구 없음. |
| Color Science | `colorScience.ts` (CIELAB) | CORE | 이미 순수 함수. |
| Color Harmony | `paletteHarmony.ts`, `outfitHarmony.ts` | HYBRID | 색 관계 계산은 범용, 패션 규칙(카테고리 우선순위)이 섞임. |
| Fashion Color Naming | `fashionColors.ts`, `colorAnalysis.ts` | PRODUCT | 패션 색 이름 사전. |
| Adaptive Composition | `outfitLayout.ts` `composeLayout` | HYBRID | 충돌 비용 탐색·무게 중심 보정·묶음 맞춤(이번에 수직 중앙·작은 묶음 확대·마지막 줄 가운데 추가)은 범용. `anchors`/`homeAnchors`(카테고리별 자리)와 겹침 허용 규칙(아우터↔상의)은 패션 전용 → 다음 수정 때 `anchors`·`layered(a,b)`를 인자로 받게 분리. |
| Silhouette | `outfitLayout.ts` `silhouette` | CORE | 이미지 알파 경계 측정. 도메인 없음. |
| Thumbnail Geometry | `thumbnailGeometry.ts` | HYBRID | |
| Optical Material (CSS) | `ui/liquidGlass.css` 토큰(`--lg-*`), `ui/brand.css` 상태·모션 토큰 | HYBRID | 재질 레시피(베일·림·엣지·그림자)는 범용, 색 값은 BELLO. 다른 제품은 토큰 값만 바꿔 재사용 가능. |
| Shader / Liquid | `spaceLiquid.ts`, `spaceGlass.ts`, `glassRaster.ts`, `glassSurfaces.ts`, `glassMaterial.ts` | HYBRID | SDF 합성·굴절 셰이더는 범용, 장면(옷·바닥) 그리기가 섞임. |
| Interaction Physics | `ui/livingMaterial.ts` 스프링, `ui/useSwipeDismiss.ts`, `ui/haptics.ts` | CORE | 스프링 상수·제스처 훅. |
| Performance | `ui/adaptiveQuality.ts`, `inference/profiler.ts` | CORE | 품질 단계·프로파일러. |
| On-device Inference | `inference/*` (capabilities, registry, runtimeRouter, pixelWorker), `subjectMask.ts`, `alphaMatte.ts` | CORE | 기기 감지·모델 레지스트리·워커 스케줄. `vision.ts`의 의류 분류 라벨만 PRODUCT. |
| LLM Runtime | `agent/modelRouter.ts` | HYBRID | 로컬/원격 라우팅·타임아웃·규칙 모드 폴백은 범용, 의도 목록(`stylistActions`)은 PRODUCT. |
| Generative UI | `agent/uiBlocks.ts`(검증 계약), `agent/BlockView.tsx`(렌더) | HYBRID | "블록은 데이터만, 알 수 없는 타입은 버림, ID는 실제 데이터로 검증" 계약은 범용. 블록 종류는 PRODUCT. |
| Memory & Retrieval | `memoryRecords.ts`, `useStyleMemory.ts`, `tasteModel.ts` | HYBRID | 기록·감쇠·검색 구조는 범용, 취향 특징은 패션. |
| ML Pipeline | `learning/*` (contract, recorder, store, registry, snapshot), `research/ml02-*` | HYBRID | 로컬 우선 기록·스키마 버전·모델 레지스트리·롤백·섀도 평가는 범용, 특징(`features.ts`)은 패션. |
| Storage | `storage.ts`, `backup.ts` | CORE 후보 | IndexedDB/백업 유틸. |
| Ranking by relations | `replacementRanking.ts` `rankByRelations` | CORE | 후보를 유지 항목과의 관계 점수 합으로 정렬(근거 문자열·ID 동반, 동점은 입력 순서). 이번 스프린트 추가, `scripts/replacement-ranking-check.mjs`. |
| Replacement ranking | `replacementRanking.ts` `rankReplacements` | PRODUCT | 관계 함수(색·배색·분위기)와 저장/착용 기록은 패션. |
| Workspace state / Undo | `outfitHistory.ts` (`checkpoint`/`restore`, 라벨) | HYBRID | 스냅샷·라벨 기반 실행 취소는 범용, 스냅샷 내용(ids·layout·pins)은 패션. 다음 수정 때 제네릭 상태 타입으로. |
| Calendar view | `ui/Calendar.tsx` (월/주 전환, `thumbForDay` 주입, 계획 표시) | HYBRID | 달력 격자·주/월 전환·선택 날짜 유지는 범용. 무엇을 그릴지는 `thumbForDay(date)→{node,planned}`로 주입받음 → 다른 제품(일정·기록 앱)에서 재사용 가능. 한국어 요일 문구만 고정. |
| Packing aggregation | `journeys.ts` `packingIds` + `TripWorkspace` 준비물 | PRODUCT | 날짜별 코디 → 중복 제거 목록. 집계 로직 자체는 단순해 분리 이득이 작음(두 번째 프로젝트가 쓰면 분리). |
| Task State Machine | `core/agent/taskState.ts` | CORE | 상태 전이표·멱등 키·재시작 복원(중단 → failed+interrupted, 자동 재실행 없음)·승인 위험 등급. `scripts/core-agent-check.mjs`. |
| Plan Executor / Validator | `core/agent/executor.ts` | CORE | 최대 단계·시간·재시도·비용 한도, 같은 단계 1회 실행, 없는 도구 거부, 결정적 검사 러너·거짓 완료 문장 검출. |
| Hybrid Retrieval | `core/agent/retrieval.ts` | CORE | BM25 + 한글 자모 3-gram 벡터, RRF 융합, 메타데이터 필터, 재정렬 훅, 컨텍스트 압축, 재현율/MRR 평가. 임베딩 모델 다운로드 없음. |
| Knowledge Graph | `agent/knowledge.ts` | PRODUCT | 옷·코디·착용일·여행·취향 관계를 기존 저장소에서 계산(record/stated/inferred). 그래프 DB 없음. |
| Run verification | `agent/verifyRun.ts` | PRODUCT | CORE 검증기 위의 BELLO 규칙(소유·고정·여행 날짜·준비물·가격·거짓 보고). |
| Agent tasks UI | `agent/agentTasks.ts`, `ContextChat` TaskTrail | PRODUCT | |
| Product Entity / Evidence | `core/product/entity.ts` | CORE | 필드별 출처·확인 시각·상태, 정규화(품번·브랜드·URL·가격·스타일 코드·소재 문장). |
| Price Intelligence | `core/product/price.ts` | CORE | 같은 상품 키만 비교, 신선도·배송비·품절·이력. |
| Product Matching | `core/product/match.ts` | CORE | 이미지 해시·히스토그램·마스크·에지 + 텍스트 규칙 결합. 모델 다운로드 없음. |
| Shopping Query | `core/product/query.ts` (어휘는 `agent/shoppingQuery.ts` PRODUCT) | CORE | 가격 범위·제외·관계 표현 파서. |
| MCP Server / Client / Schema | `core/mcp/*` | CORE | 인증·권한·검증·감사·비신뢰 결과·주입 감지. |
| BELLO MCP tools | `agent/mcpTools.ts`, `scripts/bello-mcp.mjs` | PRODUCT | |
| Domain | `domain.ts`, `lookEngine.ts`, `shoppingIntelligence.ts`, `tripWeather.ts`, `journeys.ts`, `wardrobeIntelligence.ts` | PRODUCT | |

## Interaction Core (2026-12-08, `core/interaction/`)

| 모듈 | 분류 | 내용 | 테스트 |
| --- | --- | --- | --- |
| `physics.ts` | CORE | springStep/springKeyframes, rubberband, project/snapTo, arc | interaction-core-check |
| `dom.ts` | CORE | fly·pulse·settleFlights, sharedTransition·sharedGroup·groupName, flipChildren | Playwright 흐름 영상(수동) |

## Shape · Layout · ML Core (2026-12-09)

| 모듈 | 분류 | 내용 | 테스트 |
| --- | --- | --- | --- |
| `core/shape/sdf.ts` | CORE | sdRoundRect, sdCircle, smin, unionField | shape-engine-check |
| `core/shape/contour.ts` | CORE | marchingSquares, toPath, area | shape-engine-check |
| `core/shape/morph.ts` | CORE | createMorph, retarget, step, settle | shape-engine-check |
| `core/interaction/controlMachine.ts` | CORE | start, send, back | shape-engine-check |
| `core/layout/composition.ts` | CORE | scoreComposition, chooseComposition | composition-check |
| `core/ml/*` | CORE | linalg, bayesPairwise, rankMetrics | personal-ranker-check |
| `core/sync/*` | CORE | clock(HLC), protocol, server(+memory adapter), client | sync-check |
| `infra/terraform/modules/*` | CORE 후보 | data, storage, auth, api, observability, budget, lab-network, lab-host | infra-check(정적) |

## 재사용 후보 프로젝트 (확인 전)

다른 프로젝트에서 실제로 쓰기 전까지는 분리하지 않는다. 가능성만 기록한다.

- Data Visualization (RingGauge 등): DASH STUDIO 위젯, WINTERLIGHT CLOUD OPS 대시보드.
- Optical Material 토큰 레시피, Interaction Physics: DASH STUDIO, OUN HQ 웹.
- LLM Runtime 라우팅·폴백, Generative UI 계약: PROJECT AUTONOMY / RADAR의 결과 표현.
- On-device Inference 런타임: 이미지 처리가 필요한 다음 프로젝트.

## 이번 스프린트부터 지키는 규칙

1. 새 알고리즘·그래픽·학습 코드는 파일 머리 주석에 `CORE`/`HYBRID`/`PRODUCT` 중 하나를 적는다.
2. CORE 코드는 `domain.ts`·`studio.tsx`·BELLO 문구·브랜드 색을 import하지 않는다. 입력은 숫자·좌표·일반 타입.
3. HYBRID를 수정할 때는 파라미터(앵커·가중치·라벨)를 인자로 빼는 방향으로만 바꾼다. 동작 회귀가 없을 때만.
4. 두 번째 프로젝트가 실제로 쓰게 되면 그때 `core/` 패키지로 옮기고 테스트를 함께 옮긴다.
