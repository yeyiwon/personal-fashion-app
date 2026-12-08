# MCP · Product Intelligence · Semantic Shopping (2026-12-08)

브랜치 `design/liquid-polish`. 기존 상품 링크 수집(`server/product-catalog.mjs`: JSON-LD·Open Graph·Shopify storefront, 판매처 허용 목록, 이미지 출처 검증, 실측표)과 구매 판단(`shoppingIntelligence.ts`)을 다시 만들지 않고 보강했다.

## 1. 외부 정보 접근성 조사 (2026-12)

| 정보원 | 접근 방법 | 실제 상태 | BELLO 판단 |
| --- | --- | --- | --- |
| 무신사 | 자체 MCP(ChatGPT·카카오 파트너용), 상품 페이지 | 무신사 MCP는 ChatGPT 앱·ChatGPT for Kakao에 적용된 **파트너 전용**. 공개 API·공개 MCP 없음. Vercel 서버에서 상품 페이지 조회 **6/6 실패(502)** | 같은 MCP 접근을 가정하지 않음. 우회(헤더 위장·프록시·CAPTCHA)는 하지 않음. 사용자가 붙여 넣은 정보·사진·스크린샷으로 처리 |
| 29CM | 상품 페이지 JSON-LD | **6/6 성공** (상품명·브랜드·분류·가격·이미지·설명) | 링크 수집 지원 |
| W컨셉 | 상품 페이지 | Vercel 서버에서 **5/5 실패(502)** | 미지원으로 표시, 수동 입력 |
| Shopify 기반 해외 브랜드(Taylor Stitch 등) | `/products/<handle>.js` | **5/5 성공** (옵션별 SKU·가격·통화·플랫레이 사진) | 링크 수집 지원 |
| 네이버 쇼핑 검색 API | — | 2026-07-31 **종료**(기존 키 포함 차단). 쇼핑 인사이트(트렌드)만 API 허브로 이관 | 상품 검색 정보원으로 사용 불가 |
| 지그재그·에이블리 | 공개 API 없음, 앱 중심 | 공개 상품 API 확인 안 됨, 실제 조회 **미검증** | 시도하지 않음 |
| 제휴 상품 검색(애드픽) | `api/shopping.js` | 코드는 있으나 키·활성화 플래그 없음 → "연동 전" 표시 | 유료/제휴 계약 필요 — 승인 없이 켜지 않음 |
| 이미지 검색·멀티모달 임베딩 | — | 외부 이미지 검색 미사용(비용·개인 사진 전송). 자체 판별기 사용 | 아래 5 |

## 2. 구현

| 모듈 | 위치 | 등급 | 내용 |
| --- | --- | --- | --- |
| Product Entity · Evidence | `core/product/entity.ts` | CORE | 필드마다 값·출처·확인 시각·상태(확인/추정/미확인). 모르는 값은 `null`. 품번·브랜드·URL 정규화, 동일성 키, 가격 문자열 해석, 할인가는 확인된 정가보다 낮을 때만, 사이즈 접미사를 뺀 스타일 코드, 설명문 소재 추출, 사용자 수정 우선 |
| Price Intelligence | `core/product/price.ts` | CORE | 같은 상품 키의 관찰만 비교(유사 상품 가격 혼합 금지), 판매처별 최신값, 배송비 미확인·품절·7일 지난 가격 제외 사유 표시, 쿠폰은 가격에 합치지 않음, 판매처별 가격 이력 |
| Product Matching | `core/product/match.ts` | CORE | 정확 해시 + dHash + 색 히스토그램 + 점유 마스크 + 색과 무관한 에지 해시 + 종횡비, 품번·상품 페이지·브랜드+이름(색 표기 제거) → 같은 상품 / 같은 상품 다른 색 / 유사 / 같은 분류 / 무관 |
| Semantic Query | `core/product/query.ts` + `agent/shoppingQuery.ts`(어휘, PRODUCT) | CORE/PRODUCT | 분류·색·가격 범위(이하/이상/~/만원대)·소재·스타일·상황·브랜드·보유 옷과의 관계(어울리는/겹치지 않는)·제외 조건. 못 읽은 단어는 `unparsed` |
| MCP Server | `core/mcp/server.ts`, `core/mcp/schema.ts` | CORE | JSON-RPC 2.0, MCP `2025-06-18`: initialize/tools/list/tools/call/ping. 인증·권한 범위(read/write)·입력·출력 검증·감사 로그(인자 값은 남기지 않고 키만) |
| MCP Client | `core/mcp/client.ts` | CORE | 서버 등록·도구 발견(허용 목록만)·입력/출력 검증·시간 제한·호출 횟수 제한·호출 기록·연결 해제. 결과는 `untrusted`, 지시문 패턴 감지(`flagged`) — 권한을 바꾸지 않음 |
| BELLO MCP Server | `agent/mcpTools.ts`, `scripts/bello-mcp.mjs` | PRODUCT | stdio, 로컬, 읽기 전용 9개 도구(search_wardrobe, get_garment_details, search_saved_outfits, get_wear_history, get_style_preferences, search_wishlist, compare_products, analyze_compatibility, recommend_outfits). 백업 JSON에서 사진·data URL 제거 |
| Shopping agent tools | `agent/llm/tools.ts` | PRODUCT | `find_products`(검증된 상품만, 외부 검색 미연결 명시), `check_owned_similar`, `compare_prices`, `add_purchase_to_wardrobe`(쓰기, 화면 승인) |
| Price log | `agent/priceLog.ts` | PRODUCT | `/api/product` 응답의 옵션 가격을 판매처 페이지 확인 시각과 함께 기기에 기록 |
| UI | `agent/BlockView.tsx`, `agent/ShoppingReview.tsx` | PRODUCT | 상품 에디토리얼 스트립, 같은 상품 가격 행(오래된 가격 흐리게), 옷장 추가 블록, 구매 판단 화면 재구성(대형 상품 사진·코디 배색·판단 인용·이미 가진 옷 관계 카드·코디 나란히 비교·확인한 가격) |

### 버그·공백 수정
- `recommend_outfit`이 위시리스트 상품을 보유 옷처럼 코디에 넣을 수 있던 문제 → 보유 옷만. (결과 검증기 `verifyRun`이 잡아냄)
- 위시리스트에서 상품을 누른 뒤 대화를 열면 선택이 사라지던 문제 → 마지막으로 누른 상품을 대화 대상으로 유지(헤더에 이름 표시, 화면 이동 시 해제).
- 링크 수집 시 소재가 설명에만 있을 때 비어 있던 문제 → 설명에서 판매처가 쓴 소재를 추출.
- 서버 응답에 확인 시각(`checkedAt`), 재고 상태, Open Graph 가격 대체값 추가.

## 3. 검증

| 항목 | 결과 | 환경 |
| --- | --- | --- |
| 실제 상품 링크 22개 | 29CM 6/6 · Taylor Stitch 5/5 성공, 무신사 0/6 · W컨셉 0/5 실패(서버 502, 우회 안 함) | Preview `api/product`(Vercel iad1), 2026-12-08 |
| 성공 11개 정규화 정확도 | 상품명 6/6, 브랜드 2/2, 정가 2/2, 소재 11/11(없는 1건은 미확인 유지), 스타일 코드 5/5, 첫 사진이 상품 단독(flatlay) 5/5 | `scripts/product-links-eval.mjs`, 정답은 공개 검색 스니펫 |
| 같은 상품·다른 색 판별(실제 페이지) | 29CM 같은 코트 파랑/보라 → 다른 색, 다른 코트 → 같은 분류, 같은 Shopify 상품 → 같은 상품, 다른 재킷 → 같은 분류 (4/4) | 위 |
| 사진 판별(실제 상품 사진 21장) | 축소·여백·JPEG 압축·색 변경 84/84, 밝기 반전 17/21, 다른 분류 183/183, 같은 분류 27/27, **오판 '같은 상품' 0건**, 사진당 18ms | `scripts/product-match-eval.mjs`, Chrome canvas |
| 의도·조건 해석 | 명세 예시 4문장 + 제외·가격 범위 | `scripts/product-core-check.mjs` |
| 에이전트 시나리오 | 쇼핑 8개 포함 44/44(표본 내), 기존 50/50 · 54/54, 홀드아웃 6/12(미조정) | `scripts/agent-scenarios.mjs` 규칙 플래너 |
| MCP | 실제 stdio 프로세스: 잘못된 토큰 거부, 허용 목록 밖 도구 사용 불가, 입력·출력 검증, 사진 미노출, 감사 로그에 값 미기록, 쓰기 도구는 권한 없으면 목록에도 없음, 지시문 주입 표시, 시간 초과, 연결 해제 | `scripts/mcp-check.mjs` |
| 공식 MCP SDK 호환 | `@modelcontextprotocol/sdk` 1.32.2 클라이언트로 연결·도구 9개 발견·호출·입력 오류 확인 | 임시 폴더 설치(저장소 의존성 추가 없음) |
| 모바일 화면(390×844, 샘플) | A 가방 찾기(외부 검색 미연결 명시) · C 이미 가진 옷 · D 같은 상품 최저가(배송비 포함 97,000원, 9일 지난 79,000원 제외) · E 옷장 추가(21→22벌) | Playwright, 브라우저 에뮬레이션 |

**미검증:** 실제 LLM으로 쇼핑 의도 해석, iPhone 실기기, Claude Desktop 등 외부 AI 앱에 BELLO MCP를 실제 등록해 사용(SDK 호환까지만 확인), 지그재그·에이블리·해외 대형 플랫폼, 학습형 Metric Learning(실제 쌍 데이터 없음 — 규칙 결합 유지).

## 4. BELLO MCP 사용법 (로컬)
```sh
# MY > 데이터 관리 > 백업 내보내기로 받은 JSON
BELLO_DATA=~/Downloads/bello-backup.json BELLO_MCP_TOKEN=$(openssl rand -hex 16) BELLO_MCP_STDIO=trusted node scripts/bello-mcp.mjs
```
- 데스크톱 AI 앱 설정에 위 명령을 등록하면 그 앱이 프로세스를 직접 띄운다(프로세스 경계가 인증). 네트워크 포트는 열지 않는다.
- 읽기 전용. 쓰기 도구는 만들지 않았다(정책: 승인 UI가 있는 BELLO 화면에서만).
- 감사 로그 `bello-mcp-audit.jsonl`: 시각·도구·성공 여부·인자 키.
