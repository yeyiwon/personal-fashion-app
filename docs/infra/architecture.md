# BELLO 클라우드 아키텍처 (Local-first, Cloud-assisted)

작성 2026-12-09. **상태 구분**: ✅ 로컬 구현·테스트 완료 · 📐 설계 완료(코드 있음, AWS 미적용) · ⬜ 설계만 · ❌ 하지 않음.
AWS 리소스는 하나도 만들지 않았다. `terraform apply`는 실행하지 않았고 실행할 수도 없었다(이 환경에서 terraform·registry 접근 불가).

## 1. 현재 아키텍처 감사 (코드 기준)

| 영역 | 지금 어디서 처리되는가 | 근거 |
| --- | --- | --- |
| UI | React 19 + Vite, Vercel 정적 배포(Preview는 Vercel 접근 보호) | `vercel.json`, `main.tsx` |
| 옷·사진·코디 | **기기 IndexedDB** `personal-fashion-wardrobe`(garments, images, outfits, profile) | `storage.ts` |
| 취향·기억·착장·여행·위시·에이전트 작업 | **기기 localStorage**, `wardrobePrefix + mode + '.' + key` | `personalBackup.ts`, `studio.tsx`, `agent/agentTasks.ts` |
| 학습 기록·모델 레지스트리 | **기기 IndexedDB** `bello-learning-*`(sessions, events, models, meta) | `learning/store.ts` |
| 개인 추천 순서 모델 학습·추론 | **기기**(TypeScript, 10–30ms) | `learning/personalRanker.ts` |
| 비전(색·분류) | **기기**(WASM/WebGPU, iOS는 Vision) | `native/GarmentVision.swift`, vision runtime |
| LLM | 기기 로컬 모델(loopback) 또는 규칙 폴백. 클라우드 LLM 호출 없음 | `agent/llm/*`, `server/local-agent.mjs` |
| MCP | 로컬 stdio 서버(읽기 전용 9개 도구) | `scripts/bello-mcp.mjs` |
| 서버 함수 | Vercel Functions: 상품 조회·쇼핑·날씨(Open-Meteo) | `api/product.js`, `api/shopping.js`, `api/weather.js` |
| 백업 | **수동 JSON 파일 내보내기/가져오기**(사진 포함, 신체 치수 제외, 병합 시 기존 편집 우선) | `storage.ts exportData/mergeBackup` |
| 동기화 | **없음**(기기 간 공유 불가) | — |
| 네이티브 | Capacitor iOS + Swift 플러그인 | `ios/`, `native/` |

**결론**: 핵심 기능은 이미 오프라인으로 동작한다. 클라우드가 실제로 필요한 것은 ① 기기 간 동기화 ② 자동 백업·복구 ③ 사진 원본 보관 ④ 장시간 작업(상품 정보 수집·주기 학습) 정도다. 추천·비전·채팅을 클라우드로 옮길 이유는 없다.

## 2. 기능별 위치 결정

| 기능 | 위치 | 이유 |
| --- | --- | --- |
| 옷장 보기·코디·캘린더·추천·비전 | 기기 | 오프라인 필수, 개인 사진을 보내지 않음 |
| 개인 랭킹 모델 학습 | 기기(이미 구현) | 37차원·수십 ms, 서버 불필요 |
| 동기화·백업 | 클라우드(사람이 켤 때만) | 기기 분실·교체 대비 |
| 사진 원본 | 클라우드 객체 저장소(선택) | 용량이 커서 IndexedDB 백업 파일로는 불편 |
| 상품 정보 수집 | 지금처럼 Vercel Function, 장시간이면 클라우드 큐 | 외부 사이트 접근은 서버에서 |
| 모델 파일 배포 | 정적 호스팅(Vercel/CloudFront) + 해시 검증 | 기기에서 추론 |
| 대형 LLM | Mac 로컬(사용자 기기). 클라우드 GPU ❌ | 비용·개인정보 |

## 3. Production 목표 아키텍처 (📐)

```
iPhone / 브라우저 (IndexedDB · localStorage = 원본)
   │  ① 로그인: Cognito User Pool (SRP, 선택 TOTP)      → access token(1h) / refresh(30d)
   │  ② POST /sync/push, GET /sync/pull  (HTTPS, Authorization: Bearer)
   ▼
API Gateway HTTP API ── JWT authorizer(Cognito 발급자·audience 검증, 실패 시 Lambda 미호출)
   │  throttle 10 rps / burst 20
   ▼
Lambda bello-prod-sync (Node 22, arm64, 256MB, 동시 실행 상한 5)
   │  identity = 검증된 토큰의 sub 만 사용 (요청 본문은 신뢰하지 않음)
   ├─▶ DynamoDB bello-prod-sync (on-demand, PITR, 단일 테이블, pk=USER#sub)
   └─▶ (예정) S3 presigned URL → S3 bello-prod-media-<acct> (users/<sub>/…, 비공개, 버전 관리, TLS 강제)
CloudWatch Logs(14일, 개인 내용 없음) · 알람(Errors/Throttles → SNS 이메일) · AWS Budgets(월 $5 알림)
```

- **VPC·NAT 없음**: Lambda·DynamoDB·S3·Cognito는 모두 관리형 엔드포인트. VPC에 넣으면 NAT(시간당 과금)가 필요해지고 얻는 것이 없다.
- **KMS 고객 키 없음**: S3 SSE-S3, DynamoDB AWS 관리 키. 고객 관리 키는 월 고정비가 있고 1인 사용에 이점이 작다.
- **CloudFront 없음(지금)**: 앱은 Vercel이 서빙. 사진 다운로드량이 커지면 검토.

### 데이터 흐름 (동기화)
1. 사용자가 옷을 수정 → 기기 저장소에 즉시 반영(오프라인 가능) → 동기화 엔진이 레코드 `{kind,id,rev,base,body}`를 큐에 넣음.
2. 온라인이면 push. 서버는 `base == 저장된 rev`일 때만 쓰기(조건부 트랜잭션). 아니면 동시 편집으로 판단해 HLC 스탬프가 늦은 쪽을 남기고 **다른 쪽도 conflict로 보관**(90일 TTL).
3. pull은 사용자별 변경 로그 커서로 증분만 받는다. 기기 간 결과는 항상 같아진다(3대·400회 무작위 테스트).
4. 삭제는 tombstone으로 전파.

### 권한 구조 (최소 권한)
| 주체 | 할 수 있는 것 |
| --- | --- |
| 앱 사용자 | 자신의 토큰으로 API 호출만. AWS 자격 증명은 기기에 없음 |
| Lambda 역할 | 테이블 1개 Get/Put/Update/Query, 버킷의 `users/*` Get/Put, 자기 로그 그룹 쓰기 |
| 운영자(본인) | IAM Identity Center 또는 MFA 필수 IAM 사용자, 콘솔·CLI는 임시 자격 증명. 루트 계정은 MFA 후 사용 안 함 |
| Terraform 실행 | 별도 역할(배포 시에만 assume), Access Key를 저장소·프론트엔드·공개 환경 변수에 두지 않음 |

## 4. Engineering Lab (📐, 학습 전용)

**별도 AWS 계정**(Organizations) 권장. 최소한 별도 state·태그(`env=lab`)·예산.

```
VPC 10.20.0.0/16 (ap-northeast-2a)
├─ public 10.20.0.0/24  ─ route 0.0.0.0/0 → IGW
│    └─ proxy host (t4g.small, AL2023, Docker, Caddy/Nginx)  SG: 443 from 내 IP/32 만, SSH 없음(Session Manager)
└─ private 10.20.10.0/24 ─ 로컬 라우트만, S3 Gateway Endpoint
     └─ (실습 시) app/model host  SG: 8080 from proxy SG 만, NACL: stateless 규칙 실습
```

- NAT Gateway를 기본으로 두지 않는다(유휴 상태에서도 시간당 과금). 사설 서브넷의 인터넷 접근이 필요한 실습만 잠깐 추가하고 바로 삭제.
- 인스턴스는 `max_hours` 뒤 스스로 꺼지고, 세션 끝에는 `terraform destroy`.

## 5. 데이터 계약 (📐 + ✅ 프로토콜)

| 종류(kind) | 현재 저장 위치 | 동기화 단위 | 비고 |
| --- | --- | --- | --- |
| garment | IndexedDB garments | 레코드 1개 = 옷 1벌 | 사진은 별도 객체(S3 키만 레코드에) |
| image | IndexedDB images | 객체 저장소 | 해시로 중복·변조 확인 |
| outfit | IndexedDB outfits | 레코드 | |
| wear / calendar / trip | localStorage look.* | 날짜·여행 단위 레코드 | 계획/착용 구분 유지 |
| wishlist | localStorage shopping.candidates | 레코드 | |
| preference / memory | localStorage agent.*, look.preferences | 레코드 | **기본 동기화 제외**, 사람이 켤 때만 |
| learning event / model | IndexedDB bello-learning | 동기화 ❌(기기 로컬) | 학습 데이터는 커밋·업로드하지 않음 |
| agent task | localStorage agent.tasks | 동기화 ❌ | 기기 작업 상태 |
| 신체 치수 | profile | 동기화 ❌ | 백업 파일에도 제외(기존 정책) |

- **버전**: HLC 스탬프 `t:c:device`(벽시계가 뒤로 가도 단조 증가 — 테스트됨).
- **충돌**: 덮어쓰지 않고 보관. UI에서 "두 버전 중 선택"을 제공할 예정(⬜).
- **삭제**: tombstone, 모든 기기가 받은 뒤 정리(⬜).
- **백업**: 기존 JSON 내보내기 유지 + (예정) S3 버전 관리로 30일 이전 버전 복구.

## 6. AI 인프라 구분

| 실행 환경 | 하는 일 | 상태 |
| --- | --- | --- |
| iPhone on-device | 비전, 랭킹 추론, 규칙 엔진 | ✅(실기기 일부 미검증) |
| 브라우저 | 동일 + WASM/WebGPU | ✅ |
| Mac 로컬 학습 | 연구 파이프라인(NumPy/PyTorch), 실험 | ✅(연구) |
| Mac 로컬 LLM | loopback 모델 | ✅(연결 시) |
| 클라우드 배치 | 상품 정보 주기 수집, 모델 파일 검증 | ⬜ |
| 클라우드 Agent 장시간 작업 | SQS + Lambda(필요 시) | ⬜ |
| 클라우드 모델 서빙 / GPU | 하지 않음 | ❌ |

모델 파일 배포: 레지스트리 항목(버전·해시·지표·이전 버전) → 정적 호스팅 → 기기가 해시 확인 후 Shadow → 사람이 승인 → 적용, 롤백 가능(현재 개인 랭커가 기기 안에서 이 흐름을 따름).

## 7. 로컬 검증 (✅) 과 AWS와의 차이

| 항목 | 로컬 대체 | AWS와 다른 점 |
| --- | --- | --- |
| API Gateway + JWT authorizer | `scripts/sync-dev-server.mjs` (127.0.0.1, HS256 토큰) | Cognito는 RS256/JWKS, 토큰 갱신·폐기·MFA 없음 |
| Lambda | 같은 `handler.ts`를 프로세스 안에서 실행 | 콜드 스타트·동시성 상한·타임아웃 없음 |
| DynamoDB | `memoryStore` + 조건 의미를 흉내 낸 가짜 클라이언트로 `dynamoStore` 실행 | 실제 용량·트랜잭션 비용(2배 WRU)·일관성·지연 미검증 |
| S3 | 없음(사진 동기화 미구현) | — |
| Terraform | `scripts/infra-check.py`(HCL 파싱 + 배선·보안 규칙 검사) | `terraform validate/plan` 아님. provider 스키마 검증 안 됨 |
| Docker Compose / LocalStack / MinIO / DynamoDB Local | **사용하지 못함**: 이 환경의 Docker 데몬이 없고 이미지 저장소 접근 불가 | Mac에서 실행 권장(labs.md 실습 3) |

테스트: `node scripts/sync-check.mjs`, `python3 scripts/infra-check.py`(둘 다 `npm test`에 포함), `node scripts/build-lambda.mjs`(4.4KB 번들, SDK는 런타임 제공).

## 8. 앱 경험

- MY › 데이터 관리에 실제 상태만 표시: "이 기기에만 저장돼요 · 클라우드 동기화 꺼짐(· 오프라인)" / "마지막 백업 파일 N일 전". 진행률 없음.
- 동기화 엔진 상태값은 실제 사건만: `local-only / idle(마지막 동기화, 대기 n) / syncing / offline(재시도 시각) / error / signed-out`. 화면 연결은 ⬜.

## 9. 재사용 코어 (YEIWON CORE)

| 모듈 | 분류 |
| --- | --- |
| `core/sync/clock.ts` HLC | CORE |
| `core/sync/protocol.ts` 레코드·충돌 | CORE |
| `core/sync/server.ts` 서버 로직 + 저장소 어댑터 인터페이스 + 메모리 어댑터 | CORE |
| `core/sync/client.ts` 오프라인 큐·백오프·상태 | CORE |
| `infra/terraform/modules/*` | CORE 후보(이름·태그만 변수) |
| `infra/lambda/sync/*` | PRODUCT(BELLO 라우트) |
