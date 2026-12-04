# BELLO · 인수인계 기록

새 세션은 이 파일부터 읽는다. 작업이 끝날 때마다 **현재 상태** 표를 갱신하고 **작업 기록** 맨 위에 항목을 추가한다.

## 현재 상태 · 2026-12-05 01:10 KST

| 항목 | 값 |
| --- | --- |
| 저장소 | [yeyiwon/personal-fashion-app](https://github.com/yeyiwon/personal-fashion-app) (public) |
| 운영 | [personal-fashion-app.vercel.app](https://personal-fashion-app.vercel.app) · Vercel 프로젝트 `personal-fashion-app` (team `yeyiwons-projects`) · Vercel Authentication 켜짐(all) |
| 운영 배포 | `dpl_3dGa7imj4BNWvrfiy9hVs37KBzK8` → `main` `6507bf1` (READY) |
| 롤백 지점 | `dpl_HiCSj4vdy7MWW8kURwAD8ojapXn3` → `7fd5cce` · 그 이전 `dpl_2R1vWDPqzmvf5N9nLbzrTfvwbsit` → `50e0c87` |
| main | `6507bf1` (로컬 = GitHub = 운영). 이 문서 커밋은 작업 브랜치에만 있다 |
| 작업 브랜치 | `polish/alpha-horizontal-looks` · worktree `~/Developer/bello-spatial-product` |
| 기타 브랜치 | `sprint01/product-first` `598d205` (main 계보에 포함, 메인 체크아웃 `~/Developer/bello-smart-capture-s01`), `design/spatial-product`·`release/core-14a-rc1` `50e0c87`, `design/claude-rebuild` `a088362` (별도 계보, 병합하지 않음) |
| 미커밋 | `docs/qa/spatial-product/step06/destination.jpg`: 커밋 직후 다시 찍은 동일 화면(글자 안티앨리어싱 차이뿐). 사용자 결정 전까지 포함·삭제하지 않음 |
| Issue / PR | Issue #2 (사진 상품 식별 성능) open · 열린 PR 없음 |

## 미해결과 미검증

- **미검증**: 실제 iPhone Safari와 한국어 키보드(IME는 브라우저 이벤트 시뮬레이션으로만 확인), 원격 AI·LLM 연결(미연결), 개인 옷장 실데이터, 실기기 카메라·권한.
- 여행 채팅은 규칙 기반이다. 옷장이 비면 "먼저 옷장에 옷을 추가해 주세요"로 답한다 (정상 동작).
- `destination.jpg`의 처리 방향(커밋 또는 `git restore`)을 사용자가 결정해야 한다.
- Vercel 프로젝트 설정 Node 26.x, `package.json` engines 22.x. 현재 빌드는 정상이며 변경하지 않았다.

## 다음 작업

1. 사용자가 다음 범위를 지정한다. 후보: **Signature Splash Experience** ([roadmap.md](product/roadmap.md)), 실기기 iPhone 검수, 12-A 계정·AI 연결 설계.
2. 이 문서 커밋을 `main`에 반영할지 결정한다. 문서만 바뀌어도 `main` push는 운영 재배포를 일으킨다. 다음 기능 작업과 함께 반영해도 된다.

## 작업 기록

### 2026-12-05 · 문서 통합과 인수인계 (docs)

- 목적: 장기 개발 지침을 기존 문서와 통합하고, 새 세션이 최소 컨텍스트로 이어갈 수 있게 한다.
- 변경: `CLAUDE.md`·`AGENTS.md`·`docs/HANDOFF.md`·`docs/product/brand-and-design.md`·`docs/product/roadmap.md` 신규, `README.md`의 낡은 디자인 기준(Aqua)과 Notion 링크 수정. 코드 변경 없음.
- 테스트: 문서 안 파일 경로 존재 확인. 앱 테스트는 코드 변경이 없어 다시 돌리지 않음.
- 미해결: 위 표 참조. 커밋: 작업 브랜치의 이 문서 커밋.

### 2026-12-05 · GitHub 동기화와 여행 채팅 날짜 질문 수정 (`6507bf1`)

- 목적: 운영 배포 뒤 GitHub `main`과 운영 버전을 맞추고, 여행 채팅이 이미 고른 날짜를 다시 묻는 문제를 수정.
- 원인: 날짜 컨텍스트는 정상 전달되었다. "이날 뭐 입을까?"가 어떤 의도 정규식에도 맞지 않아 "어느 날…"을 묻는 기본 답변으로 빠졌다.
- 변경: `TripWorkspace.tsx` 두 줄. "뭐/무엇을/어떻게 입…"을 기존 코디 추천으로 연결하고, 기본 답변에 선택 날짜를 넣었다.
- 테스트: npm test 12개 스위트, lint 0, build:alpha 통과. Preview와 운영의 샘플 옷장에서 "12월 17일 낮에 입을 조합을 내 옷에서 골랐어요"와 제안을 확인.
- 배포: 작업 브랜치 → `main` fast-forward(`50e0c87..6507bf1`, 강제 push 없음) → 운영 자동 배포. QA 기록 커밋 `20d965b` 포함.

### 2026-12-05 · ChatGPT Alpha 작업 인수와 운영 배포 (`7fd5cce`)

- ChatGPT Work의 여행 IME 검색·날짜별 예보·채팅 바인딩(`572b9f3`·`9c2a186`·`7fd5cce`)을 회귀 검사한 뒤 운영에 배포.
- 확인: 제주·제주도·부산·도쿄·Tokyo·오사카 조합 중 검색, 제주 12/15–18 저장·좌표·시간대·새로고침 유지, 4일치 날씨 잘림 없음, 예보 범위 밖 "미제공", 375/390/430/1240 가로 넘침 없음, 옷장·직접 코디·저장 코디·가상 피팅·MY·바텀시트 회귀 없음.
