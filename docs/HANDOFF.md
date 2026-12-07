# BELLO · 인수인계 기록

새 세션은 이 파일부터 읽는다. 작업이 끝날 때마다 **현재 상태** 표를 갱신하고 **작업 기록** 맨 위에 항목을 추가한다.

## 현재 상태 · 2026-12-07 KST

| 항목 | 값 |
| --- | --- |
| 저장소 | [yeyiwon/personal-fashion-app](https://github.com/yeyiwon/personal-fashion-app) (public) |
| 운영 | [personal-fashion-app.vercel.app](https://personal-fashion-app.vercel.app) · Vercel 프로젝트 `personal-fashion-app` (team `yeyiwons-projects`) · Vercel Authentication 켜짐(all) |
| main | `f62d389` (Alpha Polish 1단계, 운영 반영) |
| 운영 미반영 브랜치 | `polish/touch-interaction` `67f511d` 2단계 제스처·성능(Preview 검수 완료, 배포 승인 대기) · `fix/smart-capture-links` 상품 링크 범용 조회·실패 원인·같은 상품 알림·윤곽 분류(Mac에 커밋, **push 대기**) · `stabilize/mobile-baseline` 모바일 기준선과 홈 유리 텍스처 부분 갱신 · `polish/trip-garment-tools` `861a068` 의류 조작 UI(**사용자 반려**, 병합 금지) |
| 디자인 시안 | 의류 조작 A·B·C 시안 아티팩트(승인 대기) |
| 미커밋 | `docs/qa/spatial-product/step06/destination.jpg`: 사용자 결정 전까지 포함·삭제하지 않음 |
| Issue / PR | Issue #2 (사진 상품 식별 성능) open · 열린 PR 없음 |

## 미해결과 미검증

- **미검증**: 실제 iPhone Safari와 한국어 키보드(IME는 브라우저 이벤트 시뮬레이션으로만 확인), 원격 AI·LLM 연결(미연결), 개인 옷장 실데이터, 실기기 카메라·권한.
- 여행 채팅은 규칙 기반이다. 옷장이 비면 "먼저 옷장에 옷을 추가해 주세요"로 답한다 (정상 동작).
- `destination.jpg`의 처리 방향(커밋 또는 `git restore`)을 사용자가 결정해야 한다.
- Vercel 프로젝트 설정 Node 26.x, `package.json` engines 22.x. 현재 빌드는 정상이며 변경하지 않았다.

## 다음 작업

1. `polish/optical-coherence` Preview 사용자 검수 → 승인 시 `main` fast-forward로 운영 반영.
2. Alpha Polish **2단계**: 시트·채팅 드래그 추종과 스크롤 충돌, Dock 연속 탭, 저장 코디 캐러셀 관성, 수정 전후 Performance Trace. (지시서 `Optical Coherence & Mobile Interaction Refinement` 6·8·9절)
3. 이후 후보: Signature Splash Experience ([roadmap.md](product/roadmap.md)), 실기기 iPhone 검수, 12-A.

## 작업 기록

### 2026-12-07 · 모바일 기준선과 홈 드래그 성능 (`stabilize/mobile-baseline`)

- 목적: 진행 중 작업을 보존한 채 운영 `main`의 모바일 기준선을 확보한다. 디자인·레이아웃 변경 없음.
- 결과: [docs/qa/mobile-baseline-2026-12-07.md](qa/mobile-baseline-2026-12-07.md). 가로 넘침 0, 한국어 조합·전송, 시트 스크롤, 사진 등록·새로고침, 백업→비우기→복원, 홈 의류 선택·고정·제거·선반 드래그 확인.
- 수정: `spaceLiquid.ts` 홈 유리 장면 텍스처를 매 프레임 전체 업로드 → 다시 그린 영역만 업로드. 4배 감속 드래그 20ms 초과 프레임 59%→34%, 최대 프레임 183–583ms→100–150ms, 화면 차이 0.
- 테스트: npm test·lint·typecheck·build:alpha 통과.
- 미검증: 실제 iPhone Safari·설치형·실제 키보드·카메라(WebKit 설치 불가, Mac 연결 끊김). 조합 중 Enter 처리.
- 남은 문제: Dock 전환 긴 작업(`:has()` 구조, 승인 필요), 홈 제거 뒤 되돌리기 없음, 여행 의류 도구 글자 넘침(시안 승인 대기), 사진만 등록 시 분류 직접 선택(`fix/smart-capture-links`에서 해결).

### 2026-12-05 · Alpha Polish 1단계 (`polish/optical-coherence`)

- 목적: 사용자 검수 지시서 3건(Alpha UI Polish, UX Regression & Travel, Optical Coherence)의 시각 정리 범위. 제스처·성능은 2단계로 분리(사용자 결정).
- 사용자 결정: 배경은 시안 A·B·C 비교 후 **A Key Light** 채택. 주요 저장 버튼(치수 저장·여행 저장)은 Ink 유지, 빈 상태·보조 버튼만 Optical.
- 변경: 입력 포커스를 `ui/fieldMaterial.css` 하나로 통합(터치·포인터는 은은한 광학 반응, 키보드 Tab만 2px 링). 화면별 링 규칙 6곳 제거. MY 카드 외곽선·열림 상태를 광학 경계로. 상품 링크 우측 아이콘 하나만(빈 값=붙여넣기, 값=지우기). 채팅 `제안 적용` 칩 표면. 여행 달력 펼침 시 기간 적용이 Dock 위로 오도록 실측 스크롤. 여행 코디 툴바 한 줄(날짜 고정을 아이콘 토글로). `ui/PearlField.tsx` Key Light.
- 이미 해결돼 있어 손대지 않은 항목: 신체 치수-저장 버튼 간격(약 15px), MY 확장 모션(연속, 약 300ms), 홈 첫 옷 등록 Optical 버튼, 여행 IME 검색, 날씨 출처 표기 위치, 추천 질문 칩.
- 테스트: npm test 12개 스위트·lint·typecheck·build:alpha 통과. 375/390/430/1240 가로 넘침 없음. 로컬(클라우드 Chromium, Open-Meteo 응답 고정값)과 Preview(실제 날씨)에서 확인. 실기기 iPhone 미검증.
- 작업 환경 메모: Cowork VM은 브라우저 다운로드가 막혀 있어 클라우드 작업 공간에서 공개 저장소를 클론해 개발·Playwright 검수 후 변경 파일만 Mac worktree로 옮겨 커밋했다. 클라우드는 Open-Meteo가 막혀 있어 Playwright route로 응답을 고정했다.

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
