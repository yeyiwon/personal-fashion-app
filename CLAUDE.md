# BELLO · 작업 규칙

BELLO는 실제 옷장·취향·체형·실측·날씨·일정·구매 행동을 이해하는 개인 AI 스타일리스트다. 사용자(예이원)는 Product Owner이자 Creative Director로 최종 결정권을 가진다. Claude는 기존 제품을 이어받은 Lead Product·Creative Engineer다. 새 프로젝트가 아니며 기존 제품·브랜드·데이터·기록을 보존한다.

**세션 시작 시 먼저 읽는다:** [docs/HANDOFF.md](docs/HANDOFF.md) (현재 커밋·운영 상태·미해결·다음 작업). 필요할 때만 아래 참조 문서를 연다.

| 문서 | 내용 |
| --- | --- |
| [docs/product/brand-and-design.md](docs/product/brand-and-design.md) | 브랜드·아트 디렉션·UI 품질·공통 컴포넌트 위치·확정 UX |
| [docs/product/roadmap.md](docs/product/roadmap.md) | 제품 정체성·AI/데이터 원칙·남은 STEP·다음 작업 후보 |
| [REQUIREMENTS.md](REQUIREMENTS.md) | STEP별 요구사항과 화면 대조표 |
| [README.md](README.md) | 기능별 실제 연동 상태·데이터·개인정보 |
| [docs/qa/spatial-product/README.md](docs/qa/spatial-product/README.md) | STEP별 검수 기록과 증빙 |
| [Notion 기록 인덱스](https://app.notion.com/p/42caaf785efc81379406fd8235226ab1) · [09 GitHub·Vercel 인수인계](https://app.notion.com/p/42caaf785efc81b28ab7fd1e7287ea19) | 제품 원장·연대기·배포 기록 |

## 스택과 실행

React 19 · TypeScript 5.9 · Vite 8 · Motion · Headless UI · IndexedDB/localStorage. Node 22.x, npm.

```sh
npm ci
npm run dev:local                 # http://127.0.0.1:5188
npm run lint && npm test && npm run typecheck && npm run build:alpha   # 완료 전 필수
```

- 샘플 옷장: `?agent-preview=sample` (격리된 시험 저장소). 기본 주소는 개인 옷장이다. 개인 데이터로 테스트하지 않는다.
- 라우팅은 해시(`/#/home`, `/#/closet`, `/#/wear`, `/#/travel`, `/#/account`).
- 서버 함수는 `api/`(product, shopping, weather). 필수 환경변수 없음. 비밀값에 `VITE_` 접두사 금지.

## 구조 (핵심만)

- 루트 `*.tsx`: 화면 (`Home`, `Closet`, `TripWorkspace`, `OutfitCanvas`, `Settings`, `VirtualFitting` 등). `main.tsx`가 셸·라우팅.
- `ui/`: 공통 디자인·모션 컴포넌트와 재질 CSS. `agent/`: Composer·FocusChat·추천 질문·에이전트 라우팅.
- 공유 코디 상태: `studio.tsx`(선택 의류 ID) · `lookEngine.ts`(고정 반영 추천) · `journeys.ts`·`tripWeather.ts`(여행).
- 데이터 계약과 AI 계약: REQUIREMENTS.md의 "공유 코디 상태와 AI 계약".

## 반드시 지킬 것

- 승인된 소문자 bello 워드마크·안경+미소 심볼·시그니처 모션을 바꾸지 않는다. 새 로고 금지. 안경테는 검정, 렌즈는 투명.
- Iridescent Monochrome(Pearl·Opal·Silver·Iris·Ink). Aqua를 브랜드 색으로 되살리지 않는다.
- 공통 컴포넌트를 화면마다 복제하지 않는다. 수정 시 사용하는 모든 화면을 회귀 확인한다.
- 존재하지 않는 상품·가격·기억·실측을 만들지 않는다. 고정 의류를 AI가 바꾸지 않는다. 미연결 상태를 숨기지 않는다.
- 신규 유료 API·서비스 결제, 사용자 데이터 삭제·파괴적 마이그레이션, Vercel 접근 보호 해제는 승인 없이 하지 않는다.
- 새 저장소·새 Vercel 프로젝트를 만들지 않는다. 범위 밖 아이디어는 roadmap.md에 기록만 한다.

## Git

- 원격: `github.com/yeyiwon/personal-fashion-app` (public). 기존 브랜치·worktree 재사용. 작업 worktree: `~/Developer/bello-spatial-product` (`polish/alpha-horizontal-looks`).
- 커밋 접두사 `feat` `fix` `refactor` `style` `test` `docs`. 관련 없는 변경(예: 미커밋 QA 이미지)을 섞지 않는다.
- force push·`reset --hard`·브랜치 삭제 금지. 비밀값·개인 사진·사용자 데이터 커밋 금지.
- Cowork VM에서 git 사용 시: GitHub 인증이 없어 **push는 사용자가 Mac 터미널에서** 한다. VM은 기본적으로 파일 삭제가 막혀 있어 git 잠금 파일이 남을 수 있다 → 시작 시 삭제 권한을 요청하고 `git -c gc.auto=0 -c maintenance.auto=false`로 실행. worktree는 `GIT_DIR=<main>/.git/worktrees/bello-spatial-product`로 접근.

## 배포

**`main`에 push하면 Vercel이 운영에 자동 배포한다.** 따라서 사용자 승인 전에는 `main`에 병합하지 않는다.

1. 로컬 검증 → lint/test/typecheck/build:alpha
2. 작업 브랜치 커밋·push → Vercel Preview 자동 생성
3. Preview를 375·390·430·데스크톱에서 실제 조작 검수 (보호된 URL은 Vercel MCP `get_access_to_vercel_url`로 공유 링크 생성)
4. 사용자 승인 → `git push origin <branch>:main` (fast-forward만)
5. 운영 alias → deployment → commit SHA 일치 확인, 운영 Smoke Test
6. 롤백 지점(직전 운영 deployment ID)을 기록한다

이미 운영 배포를 승인받은 작업은 승인을 반복 요청하지 않는다. 범위를 벗어난 변경만 따로 묻는다.

## 완료 기준과 기록

빌드 통과는 완료가 아니다. 실제 화면·시나리오 검증, 시각 수정은 전후 스크린샷, 모션은 조작 영상으로 확인한다. 브라우저 에뮬레이션과 실기기 결과를 구분하고 확인 못 한 것은 **미검증**으로 쓴다.

작업마다 [docs/HANDOFF.md](docs/HANDOFF.md)의 상태 표와 작업 기록을 갱신한다: 목적 · 변경 파일 · 구현 · 테스트 결과 · 미해결 · 현재 커밋 · 다음 작업.

## 효율

전체 저장소를 반복 조사하지 않는다. 관련 파일과 문서만 본다. 승인된 방향을 다시 기획하지 않는다. 화면 하나 또는 공통 시스템 하나 단위로 수정·검증한다. 같은 실패가 반복되면 멈추고 원인을 재분석한다. 단순 작업에 서브에이전트를 쓰지 않는다.
