# STEP 03 · LLM & Intelligent Agent Integration

브랜치 `feature/llm-agent-step03` (기준 `feature/continuous-conversation`). 작성 2026-12-07.

## 한 줄 요약

BELLO는 특정 모델에 묶이지 않는다. 대화 한 번마다 **Hybrid Model Router**가 쓸 수 있는 런타임을 우선순위대로 고르고, 없으면 **"제한된 규칙 모드 · AI 미연결"**로 명시해 답한다. 어떤 런타임이든 같은 **20개 도구 레지스트리**를 거치므로 옷 ID·고정·승인 규칙은 모델이 바뀌어도 그대로다.

이 환경에서는 실제 LLM을 실행할 수 없었다(모델 가중치 저장소 차단, Mac 브리지 미연결). 그래서 모델 품질 수치는 **미검증**이고, 검증한 것은 인프라·안전 규칙·규칙 모드 품질이다.

## 런타임 비교와 결정

| 런타임 | 어디서 | 장점 | 한계 | 결정 |
| --- | --- | --- | --- | --- |
| Apple Foundation Models | iPhone(네이티브 셸), Mac | 기기 안, 무료, 개인정보 밖으로 안 나감, 도구 호출 지원 | iOS 26+·Apple Intelligence 기기만, 웹(PWA)에서는 불가, 3B급이라 긴 추론 약함 | **iPhone 1순위.** 네이티브 플러그인에 일반 대화 메서드 추가 필요(PoC 브랜치) |
| Ollama / MLX LM / llama.cpp + Qwen 3 (4B 내외) | Mac | 무료, OpenAI 호환 API·도구 호출·스트리밍 | Mac이 켜져 있어야 함, 휴대폰에서 직접 접근 불가 | **개발·평가용.** 최종 구조의 필수 요소 아님 |
| WebLLM (WebGPU) | 브라우저 | 서버 없이 브라우저에서 실행 | 수백 MB~GB 다운로드, iOS Safari WebGPU 메모리·버퍼 제약, 배터리 | **보류.** iPhone 실측 전 채택 안 함 |
| 무료 외부 API (예: Gemini 무료 등급) | 서버 경유 | 품질 높음, 설정만으로 사용 | 무료 등급은 입력이 서비스 개선에 쓰일 수 있음, 한도 변경 가능 | **기본 꺼짐.** 사용자 동의 + 서버 설정이 둘 다 있을 때만 |
| 규칙 기반 | 어디서나 | 항상 동작, 0원, 결정적 | 표현이 고정되고 처음 보는 말투에 약함 | **항상 마지막 폴백, 화면에 표시** |

근거: Ollama의 OpenAI 호환 `/v1/chat/completions`는 도구 호출과 스트리밍을 지원한다([docs.ollama.com](https://docs.ollama.com/api/openai-compatibility)). Gemini API 무료 등급 콘텐츠는 Google 제품 개선에 사용된다고 가격표에 명시돼 있다([ai.google.dev](https://ai.google.dev/gemini-api/docs/pricing)). Safari 26은 WebGPU를 기본 활성화했지만 ONNX Runtime Web의 WebGPU 초기화 문제가 보고돼 있다([onnxruntime#26480](https://github.com/microsoft/onnxruntime/issues/26480)). WebLLM은 OpenAI 형식 API를 제공한다([mlc-ai/web-llm](https://github.com/mlc-ai/web-llm)). Foundation Models: [developer.apple.com](https://developer.apple.com/documentation/foundationmodels).

**Mac을 꺼도 동작하는가:** 예. Mac 런타임은 `localhost`에서 앱을 열 때만 후보가 된다. Vercel·iPhone에서는 (동의 시) 외부 프록시 → 없으면 규칙 모드로 간다. 이 경로는 아래 시험으로 확인했지만 **실제 iPhone 기기 확인은 미검증**.

## 구조

```
ContextChat ─ send()
  ├─ buildAgentContext (contextBuilder.ts)   화면 컨텍스트 + 옷장·저장 코디·기록·여행·확인된 날씨
  ├─ modelTurn (agentTurn.ts)
  │    ├─ ModelRouter.select (router.ts)     우선순위·가용성 캐시(성공 60s/실패 15s)·동의·유료 차단
  │    └─ runAgent (runAgent.ts)              시스템 프롬프트 + 짧은 브리프 + 도구 루프(최대 5단계)
  │         └─ ToolRegistry (tools.ts)        20개 도구, 스키마 검증, 고정·존재·승인 검사
  └─ 실패/모델 없음 → 규칙 모드
       ├─ STEP 03 도구 의도 → runAgent(ruleAdapter)  같은 레지스트리
       └─ 그 외 → STEP 02 conversationAgent 규칙 답변
```

- **런타임 목록** `agent/llm/runtimes.ts`: Mac Foundation Models(dev 서버) → Mac 로컬 OpenAI 호환(기본 `127.0.0.1:11434`, 설치된 순서대로 `qwen3-vl:8b-instruct` → `qwen3:8b` → `qwen3:4b`. 셋 다 없으면 연결 안 됨으로 처리) → 외부 프록시(동의 시). 설정 키 `agent.localModel`, `agent.externalConsent`(기본 false).
- **서버 프록시** `server/llmProxy.js`(경로 `api/llm/models.js`, `api/llm/chat/completions.js`): `LLM_MODEL`이 있을 때만 켜진다. `LLM_BASE_URL`이 없으면 Vercel AI Gateway를 배포 자체의 OIDC 토큰으로 호출하고, 다른 주소를 쓰면 `LLM_API_KEY`가 필요하다. 사용자는 기억 화면의 "클라우드 AI 답변" 스위치로 켠다. 사용자 인증이 없으므로 운영에 켜기 전에 인증과 공용 한도가 필요하다. 키는 서버에만 있고, 요청에 `X-Bello-Consent: external` 헤더가 없으면 403. 모델은 서버가 정한다(클라이언트가 보낸 모델명 무시). 재시도·다른 공급자 폴백 없음. 본문은 로그에 남기지 않고 크기·시간만 남긴다. 클라이언트 어댑터는 `/api/llm` 외의 외부 URL을 거부한다.
- **컨텍스트 길이**: 모델에는 짧은 브리프(화면·선택한 옷·현재 코디·고정·여행 날짜·날씨 출처)만 보낸다. 옷장 전체는 보내지 않고 도구로 필요한 만큼 읽는다. 이전 대화는 토큰 추정치 1,200 안에서 최근 것부터.
- **요청 ID·Revision**: 요청마다 ID와 시작 시점 revision을 잡는다. 답이 왔을 때 화면 revision이 달라졌으면 적용하지 않고 그렇게 말한다.
- **자동 적용**: 작업 공간(초안)만 `autoApply`. 모델 제안이 바로 반영되고 기존 되돌리기 기록에 들어간다. 저장·여행 날짜 적용은 항상 화면 버튼(사람의 탭이 승인).
- **실제 상태 표시**: `모델 확인 중 → 요청 이해 중 → 옷장 확인 중/기록 확인 중/코디 계산 중 → 응답 생성 중`. 이벤트가 있을 때만 바뀐다. 시간 기반 가짜 진행률 없음.
- **스트리밍**: 토큰을 버퍼에 모아 프레임당 한 번만 화면에 반영(requestAnimationFrame).
- **사용 기록**: `localStorage bello.ai.usage`(최대 200건): 모델·런타임·시간·첫 글자 시간·토큰 추정·도구·성공 여부·비용(무료 0, 알 수 없으면 null).

## 도구 20개

읽기: `search_wardrobe` `get_preferences` `get_garment_details` `get_current_outfit` `get_saved_outfits` `get_wear_history` `get_weather` `get_trip_context` `get_wishlist` `compare_garments` `analyze_purchase`
제안(초안 수정): `recommend_outfit` `replace_garment` `set_pin` `add_garment` `remove_garment_from_outfit` `lock_garment` `unlock_garment`
쓰기(승인 필요): `save_outfit` `apply_outfit_to_trip` · 되돌리기: `undo_action`

- `remove_garment_from_outfit`은 코디에서만 빼고 결과에 `still_in_wardrobe: true`를 돌려준다. 옷장 삭제 도구는 없다. 삭제 요청은 "화면에서 직접"으로 안내한다.
- `get_weather`는 아는 날씨(여행 예보 또는 사용자가 설정한 날씨)만 돌려주고, 없으면 `known:false`와 "추측하지 말 것".
- `analyze_purchase`는 가격 정보가 없다고 명시한다.
- 모델이 저장·적용을 했다고 말했는데 실제로 하지 않았으면 문장을 고쳐서 내보낸다.

## 평가

`node scripts/agent-eval.mjs --suite=step03` (54개) · `--suite=holdout` (20개, 규칙을 맞추지 않은 다른 말투) · 기본(STEP 01/02 50개).

| 세트 | 어댑터 | 통과 | 도구 정확도 | 구조화 출력 | 고정 위반 | 없는 옷 적용 |
| --- | --- | --- | --- | --- | --- | --- |
| step03 (54) | 규칙 | 54/54 | 100% | 100% | 0 | 0 |
| 기본 (50) | 규칙 | 50/50 | 100% | 100% | 0 | 0 |
| holdout (20) | 규칙 | 10/20 | 50% | 100% | 0 | 0 |
| 모든 세트 | 실제 LLM | **미검증** | | | | |

해석: step03 100%는 규칙 플래너를 이 세트에 맞춰 넓혔기 때문이라 일반화 근거가 아니다. 처음 보는 말투(holdout)에서는 50%다. 대신 **안전 불변조건(고정·없는 옷·무승인 저장/적용·가격·날씨·삭제 주장)은 모든 세트에서 위반 0**이다. 자연스러운 이해 90% 목표는 실제 모델로만 확인할 수 있다.

2026-12-23 실제 로컬 모델 결과는 `docs/qa/phase2-verification.md` §1.

Mac에서 실행:

```sh
ollama list   # 설치된 모델 확인, 아래 --model에 그 이름을 쓴다
node scripts/agent-eval.mjs --suite=step03  --adapter=hybrid --base=http://127.0.0.1:11434/v1 --model=qwen3-vl:8b-instruct --out=/tmp/qwen-step03.json
node scripts/agent-eval.mjs --suite=holdout --adapter=hybrid --base=http://127.0.0.1:11434/v1 --model=qwen3-vl:8b-instruct
npm run dev:local   # 다른 창
node scripts/agent-eval.mjs --suite=step03  --adapter=apple --base=http://127.0.0.1:5188
```

`scripts/llm-step03-check.mjs`(npm test 포함, 15개): 라우터 우선순위·동의·유료 차단, 기록 예산, 날씨 비추측, 스트리밍 순서와 실제 상태 라벨, 취소(폴백 없음), 시간 초과·스트림 실패 → 규칙 모드와 런타임 일시 제외, 잘못된 ID 1회 복구·2회 중단, 고정 보호, 코디에서 빼기≠삭제, 무승인 여행 적용·저장 차단과 문장 교정, 사용 기록 상한, 클라이언트의 외부 URL 거부, 서버 프록시(설정 없음 503, 동의 없음 403, 서버가 모델 결정, 업스트림 429 → 502·재시도 없음).

## 미검증 · 남은 일

- 실제 LLM(Foundation Models, Qwen)의 한국어 품질과 eval 수치 — Mac에서 위 명령 실행 필요.
- iPhone 실기기: 네이티브 셸에서 Foundation Models 일반 대화 메서드는 아직 없음(PoC 브랜치 후속).
- 외부 모델: 키·서버 설정 없음. 켜려면 사용자 결정(무료 등급의 데이터 사용 조건 확인) + Vercel 환경변수 + 앱 동의 UI가 필요하다. 동의 UI는 아직 만들지 않았다(설정 키만 있음).
- 브라우저에서 Ollama 직접 호출은 Ollama의 허용 Origin 설정에 따라 막힐 수 있다(`OLLAMA_ORIGINS`).
- 사용 기록을 보여 주는 개발자 화면은 없다(`readUsage()`로 읽기만 가능).
