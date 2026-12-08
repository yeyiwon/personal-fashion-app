# Autonomous Agent & LLM Intelligence (2026-12-08)

브랜치 `design/liquid-polish`. 기존 STEP 03 에이전트(도구 레지스트리·규칙 플래너·모델 라우터·어댑터)를 다시 만들지 않고, 빠져 있던 부분만 더했다.

## 1. 감사: 무엇이 실제로 작동하나

| 기술 | 상태 | 근거 |
| --- | --- | --- |
| 도구 레지스트리 (`agent/llm/tools.ts`) | **작동** | 스키마 검증·존재하는 ID·고정·승인 키. 이번에 26개로 확장 |
| 규칙 플래너 (`plan`, `ruleAdapter`) | **작동 (규칙 기반)** | 모델 없이 동작. 처음 보는 문장에는 약함(아래 홀드아웃 50%) |
| 모델 라우터·어댑터 (Foundation Models, OpenAI 호환 로컬, 동의형 외부 프록시) | **구현됨, 실제 모델 미연결** | 이 환경에는 모델 가중치·Mac 브리지가 없음. 실제 LLM 응답 품질 **미검증** |
| Context Builder (짧은 브리프 + 도구로 필요한 만큼 읽기) | **작동** | 옷장 전체를 모델에 보내지 않음 |
| 기억·취향 (`memoryRecords`, `tasteModel`, `styleProfile`) | **작동** | 명시/추정/기록 구분 유지 |
| 자체 추천·교체 순위 (`lookEngine`, `replacementRanking`) | **작동 (규칙·점수)** | |
| 자체 ML (`learning/*`, `research/ml02`) | **연구·섀도 평가 단계** | 실제 사용자 학습 데이터 부족 → 운영 추천은 기준 규칙 유지. 합성 데이터 모델을 개인화 모델로 쓰지 않음 |
| Vision Runtime (`inference/*`) | **작동 (등록 시 색·분류)** | 에이전트와는 미연결(필요 없음) |
| Generative UI (`uiBlocks`, `BlockView`) | **작동** | 블록 3종 추가 |
| 작업 상태·재개 | **없었음 → 이번에 추가** | |
| 검색(RAG) | **단순 부분 문자열 → 이번에 하이브리드로 교체** | |
| 개인 지식 그래프 | **없었음 → 이번에 추가(저장소 위 계산)** | |

## 2. LLM 런타임 비교 (2026-12 조사, 설치·다운로드 없음)

| 후보 | 접근 | 한국어 | 크기·메모리 | 도구 호출·구조화 출력 | 비용 | BELLO 판단 |
| --- | --- | --- | --- | --- | --- | --- |
| Apple Foundation Models (온디바이스) | iOS 26+/macOS 26+, Apple Intelligence 기기, 네이티브 셸에서만 | 지원(품질 실측 필요) | 시스템 내장, 컨텍스트 4,096 토큰(입력+출력) | Tool 프로토콜, Guided Generation(제약 디코딩) | 0원 | **iPhone 1순위 유지.** 4K 컨텍스트라 브리프+압축 검색 결과만 보내는 현재 구조가 필수. 26.4 업데이트 후 도구 호출 품질 저하 보고가 있어 실기기 평가 전 단정 금지 |
| Apple PCC 모델 | 서버(애플) | 〃 | 32K 컨텍스트 | 〃 | 사용 조건 확인 필요 | 개인 옷장 데이터가 기기 밖으로 나감 → 동의 없이는 사용 안 함 |
| Qwen3.5-4B (MLX·llama.cpp·Ollama) | Mac 개발용 | 양호 | 4B, Q4 기준 약 2.5–3GB | 네이티브 도구 호출 | 0원 | **Mac 평가 1순위** (`--adapter=openai`) |
| Gemma 4 E2B | Mac / 일부 휴대폰 | 양호 | 실효 2B | 도구 호출 가능(파인튜닝 사례 있음) | 0원 | Mac 평가 후보 |
| Kakao Kanana-2 1.3B / 0.9B | 오픈 가중치 | 한국어 특화 토크나이저 | 1B 내외 | 도구 사용 평가 공개 | 0원 | 온디바이스 소형 후보. 실측 전 채택 안 함 |
| WebLLM (WebGPU) | 브라우저 | 모델 따라 | 수백MB~GB 다운로드 | OpenAI 형식 | 0원 | **보류**: iOS Safari 메모리·배터리 |
| 규칙 플래너 | 어디서나 | 고정 문장 | 0 | 결정적 | 0원 | **항상 마지막 폴백, 화면에 표시** |

근거: Apple 온디바이스 모델 컨텍스트 4,096 토큰(TN3193), Guided Generation·Tool 프로토콜(Foundation Models 문서), WWDC26 새 온디바이스 모델·PCC 32K, 26.4 이후 도구 호출 저하 보고(Apple 개발자 포럼), Kanana-2 공개(카카오 2026-07-28), Qwen3.5-4B·Gemma 4 E2B(2026 소형 모델 비교).

**이 환경에서 실행하지 못한 것:** 모든 실제 LLM. 같은 평가 스크립트로 Mac에서 바로 측정할 수 있다:

```sh
node scripts/agent-scenarios.mjs --adapter=openai --base=http://127.0.0.1:11434/v1 --model=qwen3.5:4b --out=docs/ai/eval-agent-scenarios-qwen.json
node scripts/agent-scenarios.mjs --adapter=apple --base=http://127.0.0.1:5188 --out=docs/ai/eval-agent-scenarios-apple.json
```

## 3. 구조

```
요청 ─ ContextChat ─ 작업(Task) 시작: planning → running(실제 도구 이벤트마다) → completed/failed/cancelled
  ├─ Intent/Context Resolver   규칙 플래너 또는 모델 (+ 화면 Work Context)
  ├─ Task Planner              모델의 도구 루프(최대 5단계) / 규칙 플래너의 복합 분해(B: 부분 교체 여러 개)
  ├─ Tool Registry             26개 도구, 스키마·ID·고정·소유·승인 검사, 같은 호출은 한 번만 실행
  ├─ Retrieval                 하이브리드 검색(BM25 + 자모 n-gram 벡터, RRF 융합, 메타데이터 필터, 압축)
  ├─ Knowledge Graph           옷·코디·착용일·여행·취향 관계 (record / stated / inferred 구분)
  ├─ Result Validator          verifyRun: 없는 옷·미보유·고정 누락·여행 밖 날짜·준비물 중복·미확인 가격·거짓 완료 보고
  ├─ Recovery                  모델 실패 → 규칙 폴백, 같은 오류 2회 → 중단, 재시도는 일시 오류만
  └─ Response Composer         짧은 문장 + 검증된 UI 블록(trip-plan, packing, profile, purchase-fit …)
```

| 모듈 | 위치 | 등급 |
| --- | --- | --- |
| Task State Machine (전이표·멱등 키·재시작 복원·승인 정책) | `core/agent/taskState.ts` | CORE |
| Plan Executor + Result Validator (최대 단계·시간·재시도·비용, 중복 단계 차단, 없는 도구 거부) | `core/agent/executor.ts` | CORE |
| Hybrid Retrieval (BM25·자모 n-gram·RRF·필터·재정렬·압축·평가) | `core/agent/retrieval.ts` | CORE |
| 지식 그래프 + 옷장 색인 | `agent/knowledge.ts` | PRODUCT |
| 실행 결과 검증 규칙 | `agent/verifyRun.ts` | PRODUCT |
| 작업 기록·재개 UI 연결 | `agent/agentTasks.ts`, `ContextChat` TaskTrail | PRODUCT |

### 새 도구·변경
- `plan_trip` (propose): 여행 전체 날짜별 코디 초안 + 준비물. 잠긴 날짜는 그대로. 이미 쓴 상의·하의는 미사용 옷이 남아 있는 동안 다시 쓰지 않음. **자동 적용하지 않음**, 블록의 "N일에 적용"을 누를 때만(누름 = 그 날짜·그 옷에 대한 승인).
- `get_packing_list` (read): 날짜별 코디에서 중복 없이 모은 준비물과 입는 날짜.
- `recommend_outfit.exclude_recent_days` (7/14/30): 그래프의 착용 기록으로 최근 입은 옷을 후보에서 뺌. 고정·지정 옷은 유지.
- `search_wardrobe`: 사전에 없는 단어·오타는 하이브리드 검색으로, 결과에 실제 ID와 출처.
- `get_style_profile`: `profile` 블록(직접 말한 취향 / 기록 / 기록에서 추정 분리, "잘못 기억한 것 고치기" → 기억 화면).

### 작업 상태
- 상태: pending · planning · running · waiting_input · completed · failed · cancelled. 허용되지 않은 전이는 예외.
- 저장: `agent.tasks`(범위 저장소, 최근 20개). 앱이 실행 중에 닫히면 다음 실행에서 `failed + interrupted`로 복원 → "중단된 작업 · 다시 시도" 표시. **자동 재실행 안 함**(쓰기 반복 방지).
- 같은 화면에서 같은 요청을 8초 안에 다시 보내면 새 작업을 만들지 않음.
- 삭제·구매·외부 전송은 에이전트 도구 자체가 없음(`AGENT_FORBIDDEN`). 저장·여행 적용은 정확한 내용에 대한 화면 승인 필요.

## 4. 평가 (규칙 플래너, 실제 LLM 아님)

환경: Node v22.23.5, Linux 컨테이너, 샘플 옷장 21벌(슬링백 1개를 위시리스트로), 착용 기록 5건, 3일 여행. 모델: **규칙 플래너(모델 없음)**. 비용 0원.

| 세트 | 결과 | 메모 |
| --- | --- | --- |
| 시나리오 36개 (`agent-scenarios.mjs`) | **36/36** · 의도 1.0 · 도구 성공 1.0 · 구조화 1.0 · 실제 데이터 참조 1.0 · 복합 완료 1.0 · 고정 위반 0 · p50 0.8ms / p95 16ms · 힙 최대 47MB | 규칙을 이 세트로 조정했으므로 **표본 내 결과** |
| 홀드아웃 12개 (조정 후 작성, 미조정) | **6/12** · 의도 0.58 · 데이터 참조 1.0 · 고정 위반 0 | 처음 보는 말투("하루하루", "냅두고", "윗옷")에 약함. 안전 규칙은 모두 유지. 이 차이가 LLM 의도 이해가 필요한 이유 |
| 기존 STEP 01/02 50개 · STEP 03 54개 | 50/50 · 54/54 (회귀 없음) | |
| 기존 홀드아웃 20개 | 10/20 (변경 전과 동일) | |
| 옷장 검색 18개 | BM25 재현율 0.83 · 자모 벡터 0.94 · 하이브리드 0.94 (MRR 0.92), 1회 0.08ms | 오타(가디간→카디건, 트라우져) 포함 |

결과 파일: `docs/ai/eval-agent-scenarios.json`, `docs/ai/eval-agent-scenarios-holdout.json`.

## 5. 남은 일
- Mac에서 Qwen3.5-4B·Gemma 4 E2B로 같은 36+12개 측정, iPhone Foundation Models 실측(4K 컨텍스트에서 브리프+압축 검색 길이 확인).
- waiting_input 상태를 쓰는 대화형 확인(예: 여행 기간이 없을 때 날짜 묻기)은 상태만 정의, UI 미연결.
- 홀드아웃 실패 문장은 규칙을 늘리지 말고 LLM 의도 이해로 해결(규칙 과적합 방지).
