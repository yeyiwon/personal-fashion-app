# 외부 AI 실행 구조 비교 (v1.0 결정용)

확인일 2026-12-24. 가격과 조건은 각 회사 공식 문서에서 읽었다. **어느 것도 활성화하지 않았다.** 환경변수, 카드, 계정, 예산 설정 모두 그대로다.

## 전제

- 질문 한 번에 토큰 중앙값 3,970개(이 앱의 시험 질문으로 측정). 비용은 Gemini 2.5 Flash-Lite 단가(입력 $0.10, 출력 $0.40 / 100만)로 약 $0.0009.
- 외부로 가는 것: 질문, 필요한 옷의 이름·종류·색·소재, 코디, 착용·여행·취향 기록 중 답에 필요한 부분. **사진은 보내지 않는다.** 앱에서 동의를 켜야만 보낸다.
- 외부 AI가 꺼져 있으면 규칙 모드로 답한다. iPhone에서도 지금 동작하고 0원이다. 처음 보는 문장 32개 중 16개를 바르게 처리했다(Mac의 로컬 모델까지 쓰면 22개).

## 비교

| | A. 규칙 모드만 | B. Vercel AI Gateway | C. Cloudflare Workers AI | D. Groq 무료 | E. Gemini API 무료 |
|---|---|---|---|---|---|
| 비용 | 0원 | 무료 등급 월 $5 크레딧(약 5,000회). 이후 질문당 약 $0.0009, 하루 100회면 월 약 $2.7 | 하루 10,000 Neurons 무료(Gemma 4 26B 기준 계산상 하루 약 150~270회). 유료 전환 시 1,000 Neurons당 $0.011 | 0원 | 0원 |
| 카드 | 불필요 | 무료 크레딧도 결제 수단 확인 필요 | 문서에 요구 조건이 없는 모델 기준. 가입 화면은 미확인 | 미확인 | 미확인 |
| 한도를 넘으면 | 해당 없음 | 크레딧 소진 시 중단. 자동 충전은 기본 꺼짐 | 무료 플랜은 유료 전환 전까지 중단 | 429 오류. 분당 8,000토큰이라 질문 약 2회/분, 하루 20만 토큰이라 약 50회/일 | 429 오류 |
| 서버 인증 | 없음 | 배포가 가진 단기 토큰(OIDC). 저장할 키가 없음 | API 토큰을 Vercel 비밀 환경변수에 저장 | API 키 저장 | API 키 저장 |
| 학습 사용 | 해당 없음 | 요청마다 금지 설정(이미 코드에 있음) | 하지 않음 | 문서상 추론 입력은 기본 보관하지 않음 | **제품 개선에 사용, 사람이 읽을 수 있음. 개인정보를 넣지 말라고 명시** |
| 보관 | 해당 없음 | Gateway는 본문을 기록하지 않음. 모델 회사까지 보관 금지(ZDR)하려면 **크레딧을 구매한 계정**이어야 함 | 요청 처리 후 보관하지 않음 | 장애·남용 조사 시 최대 30일. ZDR 설정 가능 | 위와 같음 |
| BELLO 코드 | 완료 | 완료. `LLM_MODEL`만 설정 | 주소·키 설정으로 연결 가능하나 실제 호출은 미검증 | 같음 | 제외 |
| 답변 품질 | 측정함 | **미검증** | **미검증** | **미검증** | - |

Mac의 로컬 모델은 0원이고 데이터가 나가지 않지만 Mac에서 앱을 열 때만 쓸 수 있다. Apple 기기 내장 모델은 네이티브 앱에서만 부를 수 있어 지금의 웹앱에서는 불가능하다.

## 사용량 제한과 접근 제어

- 지금 있는 것: 서버 인스턴스별 분당 30회, 답변 최대 1,200토큰, 요청 64KB, 동의 헤더, 같은 출처 확인. Preview는 Vercel 로그인으로 보호된다.
- 부족한 것: **운영 주소의 `/api/llm`에는 로그인 확인이 없다.** 동의 헤더와 출처 확인은 브라우저 밖에서 흉내 낼 수 있다. 운영에서 외부 AI를 켜려면 본인 확인과, 인스턴스끼리 공유하는 하루 한도가 먼저 필요하다. 이 작업 전에는 운영 환경에 `LLM_MODEL`을 넣지 않는다.
- B는 프로젝트 예산을 일·주·월 단위로 걸 수 있다. 한도에 닿으면 402로 막지만, 막 넘긴 요청 하나는 끝까지 처리돼 약간 초과할 수 있다.

## 추천

1. **v1.0은 A로 출시한다.** 비용, 키, 개인정보 전송이 모두 없고 운영 주소의 인증 문제도 생기지 않는다. 화면에는 규칙 모드로 답했다고 표시된다.
2. 출시 뒤 Preview에서 **C를 먼저 시험한다.** 무료 범위에서 학습에 쓰지 않고 보관하지도 않는다고 명시한 유일한 후보다. 같은 32문장으로 품질을 재고, 규칙 모드보다 뚜렷이 낫지 않으면 켜지 않는다.
3. 키 관리를 하지 않는 쪽이 더 중요하면 B를 고른다. 이 경우 ZDR까지 원하면 크레딧 구매가 필요하다.

앞서 여쭌 "B를 무료 크레딧 안에서 Preview에만 켜기"보다 C를 앞에 둔 이유는, 무료 등급에서는 ZDR을 쓸 수 없고 카드 확인이 필요하다는 점을 이번에 확인했기 때문이다.

## 결정 뒤 필요한 일

- A: 없음.
- B: 사용자가 카드 등록 → 프로젝트 예산 설정 → Preview에만 `LLM_MODEL` 설정 → 재배포 → 32문장 시험.
- C: 사용자가 Cloudflare 가입과 Workers AI 전용 토큰 발급 → Preview에만 `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` 입력 → 호출 호환성 확인(`reasoning_effort`, 도구 호출, 스트리밍) → 32문장 시험.
- 되돌리기: `LLM_MODEL`을 지우고 재배포하면 규칙 모드로 돌아간다.

## 출처

- Vercel: [가격](https://vercel.com/docs/ai-gateway/pricing), [FAQ(결제 수단·기록)](https://vercel.com/docs/ai-gateway/faq), [예산](https://vercel.com/docs/ai-gateway/observability-and-spend/budgets), [속도 제한](https://vercel.com/docs/ai-gateway/rate-limits), [ZDR](https://vercel.com/docs/ai-gateway/security-and-compliance/zdr), [학습 금지](https://vercel.com/docs/ai-gateway/security-and-compliance/disallow-prompt-training), [OIDC](https://vercel.com/docs/ai-gateway/authentication-and-byok/oidc)
- Cloudflare: [가격](https://developers.cloudflare.com/workers-ai/platform/pricing/), [데이터 사용](https://developers.cloudflare.com/workers-ai/platform/data-usage/)
- Groq: [속도 제한](https://console.groq.com/docs/rate-limits), [데이터](https://console.groq.com/docs/your-data)
- Google: [약관의 무료 서비스 항목](https://ai.google.dev/gemini-api/terms), [가격](https://ai.google.dev/gemini-api/docs/pricing)

확인하지 못한 것: Gemini 2.5 Flash-Lite가 Vercel 무료 등급 대상 모델인지, 무료 등급의 모델별 정확한 속도 한도, Cloudflare·Groq 가입 과정의 카드 요구 여부.
