# STEP 02 · Continuous Conversation & Contextual Intelligence

브랜치 `feature/continuous-conversation` (STEP 01 `ux/wardrobe-workspace` 위, `feature/llm-agent-contract` 병합). 운영 미반영.

## 무엇이 바뀌었나

- 옷장 · 작업 공간 · 위시리스트 · 저장한 코디 · 기록 · 여행에서 같은 대화를 쓴다. 홈과 직접 코디는 기존 `AgentBrief`를 유지한다. 모든 화면이 대화 기록 `agent.conversation`과 입력 초안(`useComposerDraft`)을 공유한다.
- 새 채팅 시스템은 만들지 않았다. `ContextChat`은 기존 `Composer` · `FocusChat` · `Conversation`을 조합한다.
- 실제 LLM은 연결하지 않았다. 답은 규칙과 기존 엔진(`lookEngine`, `paletteHarmony`)으로 만들고 모든 답에 **규칙 응답 · AI 미연결**을 표시한다.

## 대화 표면 (agent/ContextChat.tsx)

| 상태 | 모양 | 동작 |
| --- | --- | --- |
| 평상시 | 내비게이션 위 오른쪽 작은 bello 렌즈 하나. 작업 공간이 열려 있으면 그 머리의 bello 버튼 | 큰 입력창을 상시 노출하지 않음 |
| 짧은 질문 | 화면은 그대로 두고 아래에 얇은 카드(맥락 칩 · 최근 답 · 답 블록 1개) + 기존 Composer | 화면 조작 가능(비모달) |
| 긴 대화 | 기존 Frosted Focus Chat 전체 스레드 | 이번 세션에서 세 번째 답이 오면 자동 확장, 확장 버튼으로도 |
| 작업 요청 | 답 블록의 적용 버튼 → 해당 화면의 작업 공간에 실제 반영 후 대화가 접힘 | 되돌리기 가능 |
| 대화 종료 | 닫기 → 렌즈로 복귀 | 화면 상태, 초안, 기록 유지 |

- 시트를 겹치지 않는다. 표면은 하나이고, 대화 카드와 Composer가 함께 움직인다.
- 여행 날짜 편집 중에는 여행의 기존 대화가 열려 있으므로 렌즈를 숨긴다(`ownsChat`).

## Context Contract (agent/workContext.ts)

화면이 `useWorkContext(owner, context, element)`로 지금 작업을 게시한다. 숨겨진 route layer의 게시는 무시하고, 가장 최근에 보이는 게시가 현재 맥락이다(작업 공간이 옷장보다 우선).

| 필드 | 내용 | 게시하는 곳 |
| --- | --- | --- |
| `kind`, `label` | 작업 공간 종류와 칩 문구 | 모든 화면 |
| `selection` | 선택한 의류 | 작업 공간, 위시리스트 |
| `outfit` | 현재 코디 ID, 고정 ID, 출처(초안/저장/여행/기록) | 작업 공간, 저장한 코디, 기록, 여행 |
| `trip` | 여행 ID·목적지·날짜·낮/밤·날씨 분류·잠금 | 여행 날짜 |
| `wishlist` | 위시리스트 ID | 위시리스트 |
| `revision` | 코디와 고정의 지문. 제안에 실려 가고 바뀌면 적용 거절 | 모든 화면 |
| `actions.applyOutfit` | 화면이 직접 검증하고 반영하는 함수 | 작업 공간(초안 교체·고정 유지), 여행(`changeDayLook`), 저장 코디(새 초안), 기록(오늘 코디), 옷장(작업 공간 열기), 위시리스트(직접 코디) |

- **작업 맥락과 일반 대화 분리**: `classifyTurn`이 `task`/`general`을 정한다. 일반 대화(인사, 감사, 기분, 잡담)는 맥락 없이 답하고 블록을 만들지 않는다.
- **명시적 전달**: 칩을 누르면 "화면 정보 없이" 대화할 수 있다.
- **모델용 직렬화**: `snapshotForModel`은 ID와 옷 이름만 보낸다. 취향은 과업 대화에서만 보내고, 직접 쓴 메모 원문은 보내지 않는다.
- 이전 대화는 최근 3턴(질문·답)만 맥락에 넣는다.

## Generative UI (agent/uiBlocks.ts · agent/BlockView.tsx)

자체 typed registry다. A2UI·AG-UI의 "선언적 카탈로그" 방식만 참고했고 프로토콜은 도입하지 않았다.

| 블록 | 기존 컴포넌트 | 동작 |
| --- | --- | --- |
| `outfit` | `LookThumbnail` | 작업 공간에 적용 |
| `candidates` | `GarmentPhoto` | 하나 골라 교체(같은 분류만, 고정은 거절) |
| `compare` | `GarmentPhoto` + 사실 한 줄 | 보기 |
| `palette` | 색 띠 + 가까운 내 옷 | 보기 |
| `trip-day` | `LookThumbnail` | 이 날짜에 적용 |
| `purchase-fit` | `LookThumbnail` ×3 | 입어 보기(직접 코디) |

- `validateBlock`: 알 수 없는 타입, 없는 ID, 코디 밖 고정, 같은 분류 중복, 잘못된 색, 위시리스트 아닌 구매 판단을 버린다.
- HTML·코드·자유 레이아웃은 받지 않는다.
- 적용은 화면의 `applyOutfit`이 revision·고정·존재를 다시 검증한 뒤에만 일어난다. 결과 메시지는 실제 반영 후에만 보여 준다.

## STEP 03 준비

- `feature/llm-agent-contract`를 병합했다: Model Adapter(규칙 · OpenAI 호환 로컬 · Foundation Models), Tool Registry, 50개 한국어 평가.
- `respond(…, {adapter})`: 연결된 모델은 **문장만** 다듬는다. 블록과 옷 ID는 항상 엔진이 만든다. 모델이 없거나 실패하면 규칙 문장으로 돌아간다. 스트리밍 이벤트와 취소(AbortSignal)는 같은 경로다.
- STEP 03에서 할 일: `ContextChat`에 adapter를 주입하고, 실제 모델 라벨(예: "Mac 기기 언어 모델")을 보여 주고, 과업 대화에 Tool Registry를 연결한다.

## 검증

- `scripts/conversation-check.mjs` (npm test 등록):
  - 일반 대화 4종에 맥락·블록 없음
  - 고정 유지 코디, 한 벌 교체, 고정 교체 거절
  - 팔레트·비교·정보·저장 거절·구매 판단
  - 여행 날짜 다른 코디, 취소
  - 모델 문장 + 규칙 폴백, 블록 검증, 맥락 계약
- 브라우저(로컬 Chromium, 390, 샘플):
  - 옷장: 렌즈 → 인사 → 코디 추천 → 적용 → 작업 공간 코디.
  - 작업 공간(니트 고정): 대화 → 신발 교체 적용 → 고정 유지. 니트 교체 요청은 거절.
  - 일상 대화, 정보, 팔레트. 세 번째 답에서 자동 확장, 닫으면 다시 열리지 않음.
  - 초안을 쓴 채 기록 탭 → 옷장 복귀: 초안·스레드 유지.
  - 여행: 12/17 선택 → 렌즈 → "이날 뭐 입을까" → 이 날짜에 적용 → 같은 날짜 코디 교체. 편집 중 렌즈 숨김.
  - 저장한 코디 → 새 초안으로 열기. 기록 → 착장 없음 안내. 홈 대화에 같은 스레드 표시.
  - 한국어 IME 조합 중 Enter로 전송되지 않음(CDP 조합 이벤트).
  - 대화 카드를 연 채 스크롤 12회 + 칩 연타 10회: 프레임 간격 p95 16.7ms, 50ms 초과 0.
- 회귀: 여행 저장·날짜별 코디, 코디 결과 저장, STEP 01 작업 공간 흐름(검색어·스크롤·쓸기·상세 왕복), 홈. npm test 23개, lint, typecheck, build:alpha 통과.

## 미해결

- 실제 iPhone Safari(키보드가 올라올 때 대화 카드 위치, safe-area, 스와이프), VoiceOver 미검증.
- 탭을 옮기면 옷장 레이어가 교체돼 STEP 01 작업 공간은 닫힌다. 대화와 초안은 유지된다.
- 기록 화면은 저장소의 선택 날짜만 맥락으로 읽는다. 날짜를 바꾸는 즉시 반영되는지는 실사용 검수가 필요하다.
- 위시리스트의 구매 판단은 샘플 위시리스트가 비어 있어 화면에서는 확인하지 못했다(테스트로만 확인).
- 일반 대화는 규칙 문장이라 짧다. 자연스러운 일상 대화는 STEP 03 모델 연결 후에 가능하다.
- 실시간 스트리밍은 구조만 있고, 규칙 응답은 한 번에 표시한다(가짜 타이핑 없음).
