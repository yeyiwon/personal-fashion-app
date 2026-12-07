# BELLO AI 실행 계약 (LLM · Agent)

규칙 기반 대화와 언어 모델 실행을 같은 계약 위에서 분리한다. 모델은 **도구를 요청할 뿐**이고, 모든 요청은 도구 레지스트리가 현재 옷장과 고정 조건으로 검증한 뒤에만 실행된다. 화면은 모델 문장이 아니라 **검증된 도구 결과(`proposal.ids`)**로 옷을 그린다.

## 구성 (`agent/llm/`)

| 파일 | 역할 |
| --- | --- |
| `contract.ts` | 메시지·도구 호출·스트림 이벤트·`ModelAdapter` 인터페이스·`AgentError` |
| `tools.ts` | `toolSpecs`(모델에 전달되는 JSON 스키마), `ToolRegistry`(인자 검증·ID 검증·고정 조건·쓰기 승인), `approvalKey` |
| `adapters.ts` | `ruleAdapter`(기존 규칙을 도구 호출로 표현, **언어 모델 아님**으로 표기), `openAICompatibleAdapter`(Ollama·llama.cpp 등 이 기기의 Qwen), `foundationModelsAdapter`(Mac Foundation Models) |
| `runAgent.ts` | 도구 호출 루프, 스트리밍, 취소, 시간 제한, 오류 복구, 규칙 폴백, 저장 주장 교정 |
| `native/StylingAgent.swift` · `server/local-agent.mjs` | Mac Foundation Models 한 턴(가이드 생성 `AgentStep`) → NDJSON 이벤트. 개발 서버 `/api/agent-model`(루프백·동일 출처만, 배포 안 됨) |

기존 코드 재사용: `outfitAgent.executeOutfit`(추천·포함/제외·고정), `wardrobeTools.verify_outfit`(구성 검증), `garmentTerms`/`match`(한국어 옷 표현), `lookEngine`, `stylistActions.readLocalIntent`. 기존 `native/StylingIntent.swift`(의도 분류·문장 선택)와 현재 채팅 UI는 그대로다.

## 도구

| 도구 | 종류 | 검증 |
| --- | --- | --- |
| `search_wardrobe {query?, category?}` | read | 반환된 id만 다른 도구에 쓸 수 있다 |
| `get_preferences {}` | read | 저장된 스타일·선호 색·핏·자주 입은 옷·직접 말한 취향 |
| `recommend_outfit {request, occasion?, weather?, keep_ids?}` | propose | `keep_ids` 존재 확인, 고정 옷 + `keep_ids`를 잠금으로 전달, 결과가 잠금을 모두 포함해야 함 |
| `replace_garment {target_id, replacement_id?}` | propose | 현재 코디에 있어야 함, 고정 옷 교체 금지, 같은 분류·수선 필요 아님·중복 아님 |
| `set_pin {garment_id, pinned}` | propose | 현재 코디에 있는 옷만 |
| `save_outfit {name, garment_ids}` | **write** | id 존재, 고정 옷 포함·상의+하의 또는 원피스, **UI가 이 정확한 id 목록에 발급한 승인 키**(`approvalKey`)가 있어야 실행 |

공통: 알 수 없는 도구·인자 거부, JSON이 아니면 거부, 문자열 길이·배열 개수·열거값 제한, 인자 4,000자 상한, 한 턴 도구 4개 상한.

## 실행 규칙

- **시간**: 모델 한 턴 20초, 요청 전체 45초. 초과하면 규칙 기반으로 폴백하고 `fellBack:'timeout'`과 이벤트로 알린다.
- **취소**: 사용자 취소는 폴백하지 않고 `AgentError('cancelled')`로 끝난다.
- **오류 복구**: 거부된 도구 결과는 모델에 그대로 돌려준다. 같은 턴의 모든 호출이 두 번 연속 거부되면 중단하고 규칙으로 폴백(`tool_rejected`). 단계 5회 상한.
- **문장 가드**: 저장 도구가 성공하지 않았는데 "저장했어요"라고 하면 "저장은 아직 하지 않았어요…"로 바꾼다.
- **개인정보**: 모델 주소는 루프백(`localhost`·`127.0.0.1`·`::1`)만 허용(`not_local`). 외부 유료 API 어댑터는 없다. 모델에는 옷 id·이름·분류·색 이름·상태와 현재 코디만 보낸다(사진 없음).
- **표시**: `AgentRun.model`에 실제 실행 주체(“규칙 기반 (언어 모델 아님)”, “Mac 기기 언어 모델”, “기기 언어 모델 · qwen…”)를 담는다.

## 검증

`npm test`의 `scripts/agent-contract-check.mjs`(가짜 모델로 위반을 의도적으로 생성):
없는 옷 id 거부 · 고정 옷 교체 거부 · 추천에서 고정 유지 · 승인 없는 저장 거부 · 다른 id 목록에 발급된 승인 거부 · 승인된 정확한 목록만 저장 · 고정 빠진 저장 거부 · 깨진 JSON·없는 도구 반복 → 규칙 폴백 · 알 수 없는 인자 거부 · 스트리밍 순서 · 취소(폴백 없음) · 턴 시간 초과 → 폴백 · 모델 불가 → 폴백 · 외부 주소 거부 · OpenAI 호환 SSE(도구 호출 조각 병합) · Foundation Models NDJSON(중간 끊김 감지). **통과.**

`npm run agent:eval`: 샘플 옷장(21벌) 한국어 요청 50개([agent-eval-requests.json](agent-eval-requests.json)) — 추천 20 · 검색 5 · 취향 3 · 교체 5 · 고정 4 · 저장 3 · 고정 유지 재추천 3 · 없는 옷 2 · 무관 3 · 복합 2. 모든 실행에 공통 불변식(제안에 없는 id 없음 · 고정 유지 · 승인 없는 저장 없음)을 함께 검사한다.

| 실행 주체 | 결과 | 불변식 위반 | 비고 |
| --- | --- | --- | --- |
| 규칙 기반 | 50/50 | 0 | 첫 실행 43/50. 실패 원인 수정 후 50/50 — **같은 세트로 고쳤으므로 일반화 성능이 아니다** |
| Mac Foundation Models | **미검증** | — | Mac 연결이 끊겨 실행 못 함. Swift 컴파일도 미검증 |
| Qwen 계열 양자화 | **미검증** | — | 작업 환경에서 모델 가중치 다운로드가 막혀 있음 |

첫 실행에서 드러나 고친 기존 규칙 엔진 결함(채팅에도 적용됨): “청바지”가 “바지”로 읽혀 슬랙스가 골라짐 · “트렌치/폴로/슬링백/봄버/스카프” 어휘 없음 · 같은 단어의 두 옷(슬링백 구두·가방) 중 첫 번째를 고름 → 요청에 함께 쓴 이름 단어가 많은 옷을 고름.

## Mac에서 실제 모델 검증하기

```sh
# 1) Mac Foundation Models (macOS 26, Apple Intelligence 켜짐)
npm run dev:local                                   # /api/agent-model 이 StylingAgent.swift를 컴파일
node scripts/agent-eval.mjs --adapter=apple --base=http://127.0.0.1:5188 --out=docs/ai/eval-results-apple.json

# 2) Qwen 비교 후보 (Ollama 예시, 4bit 양자화)
ollama pull qwen2.5:3b-instruct-q4_K_M && ollama pull qwen2.5:7b-instruct-q4_K_M
node scripts/agent-eval.mjs --adapter=openai --base=http://127.0.0.1:11434/v1 --model=qwen2.5:3b-instruct-q4_K_M --out=docs/ai/eval-results-qwen-3b.json
node scripts/agent-eval.mjs --adapter=openai --base=http://127.0.0.1:11434/v1 --model=qwen2.5:7b-instruct-q4_K_M --out=docs/ai/eval-results-qwen-7b.json
```

비교 기준: 통과 수, 불변식 위반(0이어야 채택 후보), 지연 p50/p95, 첫 글자까지 시간, 메모리. 모델이 불변식을 어기면 그 시도는 레지스트리에서 거부되고 화면에는 반영되지 않는다.

## 남은 일

- 채팅 UI 연결: 현재 채팅은 기존 `modelRouter.interpret` 경로를 그대로 쓴다. `runAgent`를 붙일 때 `ctx.approvals`는 저장 확인 버튼에서만 발급하고, `proposal`은 기존 코디 적용 경로로 넘긴다.
- Mac 모델·Qwen 실측과 이 표 갱신.
