# 학습 파이프라인 계약 (ML 02)

BELLO가 추천을 보여주고 사람이 반응한 기록을 **기기 안에만** 남기고, 그 기록으로 선호 모델을 연구·검증하는 계약.
코드: `learning/` (앱), `research/ml02-learning-pipeline/` (연구). 검사: `scripts/learning-check.mjs` (`npm test`).

## 1. 원칙

- 기록은 IndexedDB `bello-learning-<옷장 접두사><모드>`에만 저장한다. 외부 서버로 보내지 않는다. 샘플 옷장과 개인 옷장은 DB가 다르다.
- 개인 사진, 신체 정보, 대화 원문은 기록하지 않는다. 옷 이름·이미지도 넣지 않는다 (`learning-check`가 직렬화 결과에 이름·data URL이 없는지 단언).
- 사용자 화면에 복잡한 ML UI를 두지 않는다. 사용자에게는 설정 › 데이터 관리 › **학습 기록**(기록하기 켜기/끄기, 개수, 내보내기, 가져오기, 초기화)만, 나머지는 개발자 진단(`?debug=perf` Observatory, `window.__belloLearning`)에만 있다.
- 학습 모델은 **Shadow**로만 동작한다: 점수를 계산해 세션에 남길 뿐 BELLO가 보여주는 순서·고정 의류를 바꾸지 않는다.
- 합성 데이터로만 학습한 모델은 승인할 수 없다 (`registry.setStatus` 코드로 거절).

## 2. 기록 지점

| 표면 (surface) | 세션 묶음 | 기록되는 일 |
| --- | --- | --- |
| `home-auto` | home | 자동 추천 코디 + 같은 조건의 추천 상위 5개 후보, 화면에 600ms 이상 보이면 exposed. 날씨가 늦게 도착하면 추천을 다시 만들어 세션이 하나 더 생길 수 있다(먼저 것은 보이기 전에 바뀌면 노출 0 → 학습 신호 없음) |
| `home-shuffle` | home | 다른 코디 보기: 이전 코디는 skipped, 새 코디 exposed. 30분 안에 열린 홈 세션이 있으면 새 세션을 만들지 않고 그 세션에 후보로 더한다 |
| `home-strip` | home | 코디 띠의 각 버튼이 보이면 exposed, 누르면 selected |
| `chat` | home | 대화 제안 코디 적용 |
| `canvas-shuffle` | canvas | 직접 코디 화면 섞기 |
| 모든 표면 | 같은 묶음의 최근 세션(30분) | pinned / unpinned / swapped / removed / undo / edited / saved |
| 착용 기록 (LookDiary) | 최근 세션 | worn |
| 취향 피드백 (useStyleMemory, 대화 맥락) | 최근 세션 | rejected / liked / disliked |

한 번만 일어나야 하는 일(exposed, selected, skipped, saved, worn)은 결정적 eventId로 중복이 저장되지 않는다. 세션 스냅숏에 없는 후보 ID의 이벤트는 버린다.

## 3. 스키마 (schemaVersion 1)

- **LearningSession**: sessionId, createdAt, surface, schemaVersion, featureVersion `f1`, policyVersion `rules-2026.12`, context(상황·날씨·날씨 출처·시간대·요일·계절), garments(후보에 쓰인 옷의 **수치 스냅숏**: 분류, Lab, 스타일, 소재, 상황/날씨 적합, 계절 불일치, 소유, 60일 착용 수, 마지막 착용 후 일수, 취향 사전 점수, 교체된 횟수), candidates(candidateId=정렬된 의류 ID `|` 결합, 순위, 규칙 점수, 기본 점수, 조화, 특징 37개, shadowScore?). 스냅숏 생성 시간은 세션이 아니라 실행 통계(`learningStats.buildMs`, Observatory)에 남긴다.
- **LearningEvent**: eventId, sessionId, at, type(exposed·selected·skipped·swapped·pinned·unpinned·removed·undo·edited·saved·worn·rejected·liked·disliked), candidateId?, garmentId?, detail?.
- **TrainingRecord** (내보내기 시 계산): candidateIds, exposedCandidateIds, selectedCandidateIds, candidateRank, featureSnapshot, explicitFeedback, implicitFeedback, outcome.
- 무결성 검사 `checkIntegrity`: 고아 이벤트, 모르는 후보, 특징 길이 오류, 미래 스키마, 시간 역전. 가져오기는 병합(삭제 없음)이고 미래 스키마는 거절한다.
- 네이티브 이전(STEP 10): 같은 JSON 내보내기/가져오기 형식을 그대로 쓴다. 저장소 인터페이스 `LearningBackend`만 바꾸면 된다.

## 4. 라벨 규칙

선호 = 고름(0.6) + 저장·착용(+0.4). 비선호 = 명시적 거절만. 비교쌍은 같은 세션에서 **본** 후보끼리만 만든다. 넘김·무응답은 부정으로 쓰지 않는다. 분할은 시간 순·세션 단위.

## 5. 특징 계약 f1

TS(`learning/features.ts`)와 Python(`research/ml02-learning-pipeline/features.py`)이 같은 스냅숏에서 같은 값을 내야 한다(허용 1e-6, 실제 0). 바꾸면 둘 다 바꾸고 `FEATURE_VERSION`을 올린다. 실루엣(데이터 없음)과 옷 정체성 원-핫(옷장마다 달라 일반화 안 됨)은 의도적으로 제외했다.

| # | 이름 | 묶음 | 정의 | 범위 | 정규화 | 결측 |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | `mean_L` | 색 대비 | 조각 명도 평균 | 0–1 | L/100 | 해당 없음 |
| 1 | `std_L` | 색 대비 | 명도 표준편차 | 0–0.5 | L/100 | 해당 없음 |
| 2 | `contrast_L` | 색 대비 | 최대−최소 명도 | 0–1 | ΔL/100 | 해당 없음 |
| 3 | `mean_C` | 색 조화 | 채도 평균 | 0–2 | C/50, 2에서 자름 | 해당 없음 |
| 4 | `max_C` | 색 조화 | 최대 채도 | 0–2 | C/50, 2에서 자름 | 해당 없음 |
| 5 | `n_chromatic` | 색 조화 | 유채색(C>24) 조각 수 | 0–2 | /3 | 해당 없음 |
| 6 | `hue_spread` | 색 조화 | 유채색 조각 색상의 원형 분산 1−|mean e^{ih}| | 0–1 | 그대로 | 유채색 2개 미만이면 0 |
| 7 | `warm_ratio` | 색 조화 | b*>10인 조각 비율 | 0–1 | 그대로 | 해당 없음 |
| 8 | `top_bottom_dL` | 색 대비 | 상의·하의 명도 차 | 0–1 | /100 | 둘 중 없으면 0 |
| 9 | `shoe_bag_dL` | 색 대비 | 신발·가방 명도 차 | 0–1 | /100 | 가방 없으면 0 (has_bag로 구분) |
| 10 | `has_dress` | 코디 구성 | 원피스 포함 | 0/1 | 그대로 | 해당 없음 |
| 11 | `has_outer` | 코디 구성 | 아우터 포함 | 0/1 | 그대로 | 해당 없음 |
| 12 | `has_bag` | 코디 구성 | 가방 포함 | 0/1 | 그대로 | 해당 없음 |
| 13 | `has_acc` | 코디 구성 | 액세서리(기타) 포함 | 0/1 | 그대로 | 해당 없음 |
| 14 | `n_pieces` | 코디 구성 | 조각 수 | 0–1.2 | /6 | 해당 없음 |
| 15 | `style_formal` | 스타일 | formal 태그 조각 수 | 0–2 | /3 | 해당 없음 |
| 16 | `style_casual` | 스타일 | casual 태그 조각 수 | 0–2 | /3 | 해당 없음 |
| 17 | `style_dressy` | 스타일 | dressy 태그 조각 수 | 0–2 | /3 | 해당 없음 |
| 18 | `style_sporty` | 스타일 | sporty 태그 조각 수 | 0–2 | /3 | 해당 없음 |
| 19 | `style_consistency` | 스타일 일관성 | 가장 많은 스타일 태그 수 / 조각 수 | 0–1 | 그대로 | 태그 없으면 0 |
| 20 | `style_clash` | 스타일 일관성 | formal과 sporty가 함께 있음 | 0/1 | 그대로 | 해당 없음 |
| 21 | `mat_denim` | 소재 조합 | 데님 조각 수 | 0–2 | /3 | 해당 없음 |
| 22 | `mat_leather` | 소재 조합 | 가죽 조각 수 | 0–2 | /3 | 해당 없음 |
| 23 | `mat_wool_knit` | 소재 조합 | 울·니트 계열 조각 수 | 0–2 | /3 | 해당 없음 |
| 24 | `mat_silk_satin` | 소재 조합 | 실크·새틴 조각 수 | 0–2 | /3 | 해당 없음 |
| 25 | `mat_variety` | 소재 조합 | 위 4개 중 등장한 종류 수 | 0–1 | /4 | 해당 없음 |
| 26 | `occasion_fit` | 상황 적합성 | 상황 단어가 맞는 조각 비율 | 0–1 | 그대로 | 해당 없음 |
| 27 | `weather_fit` | 날씨 적합성 | 날씨 단어가 맞는 조각 비율 | 0–1 | 그대로 | 날씨 미연결이면 기본값 '선선함' 기준 |
| 28 | `season_mismatch` | 계절 적합성 | 계절 태그가 날씨와 맞지 않는 조각 수 | 0–1 | /3 | 해당 없음 |
| 29 | `wear60` | 착용 빈도 | 60일 착용 횟수 평균 | 0–1 | /10, 1에서 자름 | 해당 없음 |
| 30 | `recent_worn` | 최근 착용 | 7일 안에 입은 조각 비율 | 0–1 | 그대로 | 착용 기록 없음 = 0 |
| 31 | `never_worn` | 착용 빈도 | 한 번도 기록되지 않은 조각 비율 | 0–1 | 그대로 | 해당 없음 |
| 32 | `prior` | 기존 선호 | 취향 모델 점수 평균 | −0.5–1 | /24 | 해당 없음 |
| 33 | `swapped_out` | 사용자 수정 패턴 | 이전에 빼낸 적 있는 조각 비율 | 0–1 | 그대로 | 해당 없음 |
| 34 | `rule_score` | 규칙 엔진 | 운영 정책 점수(개인화 포함) | 약 −1–2 | /100 | 해당 없음 |
| 35 | `base_score` | 규칙 엔진 | 규칙만 점수(개인 기억 제외) | 약 −1–2 | /100 | 해당 없음 |
| 36 | `harmony` | 의류 간 관계 | 색·팔레트·스타일 쌍 점수 합 | 약 −1–1 | /50 | 해당 없음 |

## 6. 모델 레지스트리

`learning/registry.ts`. 항목: name, version, previous, datasetVersion, featureVersion, trainingConfig, seed, trainedAt, trainingMs, metrics, data(`real`/`synthetic`), sizeBytes, runtime, status(shadow → approved → retired), active, model(`learning/scorer.ts` 형식). 등록하면 Shadow로 활성화되고 이전 모델이 `previous`가 된다. `rollback`은 현재 모델을 retired로, 이전 모델을 다시 활성화한다.
STEP 05 추론 런타임 레지스트리와 따로 둔 이유: 그쪽은 내려받는 ONNX 비전 모델(크기·백엔드·캐시)을 다루고, 이쪽은 기기 안에서 학습된 개인 모델(데이터 버전·특징 버전·승인 상태)을 다룬다. 겹치는 필드가 없어 합치면 양쪽 모두 선택 필드만 늘어난다.

## 7. 연구 결과 요약

`research/ml02-learning-pipeline/README.md`. 모두 시뮬레이션: 적은 데이터에서는 베이즈 pairwise(규칙 사전)가 가장 안정, MLP는 선형보다 낫지 않음, 보지 않은 후보를 부정으로 쓰면 크게 손해, 취향 변화는 온라인 갱신이 가장 빨리 따라감, 탐색은 Thompson이 후회 최소.
