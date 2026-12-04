# BELLO 제품 화면 검수 · 2026-12-04

기능 브랜치 `sprint01/product-first`의 `598d205`에서 디자인 브랜치를 분리했다. 기존 옷장 저장소와 상품 이미지 분석·배경 제거 경로를 사용한다.

| 검수 | 관찰 결과 |
| --- | --- |
| App Shell · 시트 | Chromium에서 홈, 내 옷장, 기록, 직접 코디, MY, 링크 등록을 375·390·430·640·820·1240px와 844×390 가로 화면에서 열었다. 문서 가로 넘침이 없었다. 모바일 시트는 모션 종료 후 x=0, 너비 375·390·430, 하단 y=812·844·932였다. 데스크톱은 520px 시트가 가운데 놓였다. |
| 재질 · 카테고리 | 38% 반사와 기존 굴절 이동 범위의 60%를 적용했다. Chromium은 기존 굴절 맵을 사용한다. 카테고리를 눌러 개별 의류로 이동한 뒤 실제 상품에서 AI·직접 코디 도구를 열었다. |
| 선택 · 고정 | 샘플 의류를 복수 선택 모드에서 고른 뒤 위시리스트와 내 옷을 왕복했다. 같은 ID와 선택 표시가 남았고 직접 코디 캔버스에 1벌이 열렸다. 직접 코디에서 고정 버튼의 상태 전환을 확인했다. |
| Focus Chat | 선택한 의류 이름을 입력창에서 확인했다. 추천 질문을 눌러 초안을 수정한 후 전송하자 초기 질문이 사라졌다. 저장 코디 안의 개별 의류에서도 채팅이 열렸다. |
| 실제 상품 링크 | Wikimedia Store의 Globe royal 티셔츠를 조회해 공개 사진, Small 옵션과 26 USD를 확인했다. 임시 코디와 위시리스트를 각각 독립 브라우저에서 저장했다. 임시 의류는 직접 코디에 열렸고, 위시리스트의 AI 코디는 같은 의류 ID를 선택·고정하고 보유 상태를 표시했다. |
| MY · 날씨 | 프로필에서 닉네임을 바꿔도 기존 소개 저장값이 유지됐다. 홈의 날씨 지역 버튼에서 기존 지역 선택 목록을 열었다. |
| 모션 | 아래 영상은 390×844 브라우저의 실제 프레임을 녹화했다. 카테고리 진입, 선택 도구, 내 옷 → BELLO → 기록 → 내 옷 순서다. |
| 코드 | npm test 9개 PASS 출력, npm run build:alpha 성공. 캘린더 테스트의 개발용 HMR 소켓은 로컬 포트 제한으로 경고를 남겼다. |

[카테고리 옷장](category-wardrobe.png) · [의류 도구](wardrobe-tools.png) · [채팅](focus-chat.png) · [직접 코디](direct-tools.png) · [데스크톱 820px](desktop-820.png) · [상품 링크](product-link.png) · [상품 확인](product-confirm.png) · [화면 이동 영상](dock.mp4)

상품 확인 화면의 사진은 Daniel Furon / Wikimedia Foundation의 GlobeTeeRoyal이며 CC BY-SA 3.0으로 제공된다. [원본](https://commons.wikimedia.org/wiki/File:GlobeTeeRoyal.jpg) · [라이선스](https://creativecommons.org/licenses/by-sa/3.0/)

실기기 Safari의 키보드·노치 검수와 향후 Google 계정, Gmail, Calendar 및 능동적 알림은 후속 범위다. 이미지 후보 탐색은 판매처 허용 범위에 따른다.

## 보유 의류와 위시리스트를 함께 쓰는 흐름

- 격리한 개인 옷장에 셔츠와 위시리스트 바지를 각각 등록했다. 두 벌을 함께 직접 코디로 열고 바지를 고정했다. 홈을 거쳐 돌아온 뒤에도 두 의류의 ID와 고정 상태가 일치했다.
- 이전 형식의 구매 후보를 등록 화면으로 열어 직접 코디에 사용하고, 구매한 옷으로 전환했다. 코디에서 사용한 ID와 구매 후 ID가 일치했고 기존 메모와 가격이 유지됐다.
- [MY 검수 화면](account-followup.png)은 격리된 테스트 데이터로 확인했다. 숨긴 기억은 요약에서 제외됐고 착장 2건에 기록한 색이 2건으로 집계됐다. 저장된 목표 가격을 삭제한 뒤 새로고침해도 삭제 상태가 유지됐다. 모델·서비스 연결 상태와 저장한 선호를 구별해 표시한다.
- Chromium 390×844에서 입력에 포커스를 준 뒤 가시 영역을 (20, 38), 350×510으로 변경했다. 채팅 입력창은 x=32~358, 하단 y=540, 등록 시트는 x=20~370, 하단 y=548이었다. 복원 후 시트 하단은 y=844였다. 실기기 iOS 키보드와 홈 인디케이터는 미검수다.
- npm test에서 PASS 9건, 타입 검사, lint, 배포 빌드 성공. 별도 test:flow는 로컬 Chrome 실행 단계에서 종료되어 결과가 없다. 위 사용자 흐름은 별도의 Chromium 브라우저에서 실행했다.

## 통합 제품 검수 · Stage 1–6

| 단계 | 제품 변경 및 확인 | 주요 파일 · 커밋 |
| --- | --- | --- |
| 1. 재질과 셸 | 선택한 의류와 조작 위치에 빛이 반응한다. 390px에서 열린 Pocket의 좌우 끝은 154px와 372px였다. 기존 Dock의 렌즈 이동과 메뉴 열기·닫기를 녹화했다. | ui/AppAtmosphere.tsx, ui/appSurface.css · 5ea2c37 |
| 2. 등록과 채팅 | Wikimedia Store 실제 상품을 조회한 후 뒤로 갔다가 같은 링크를 다시 제출해 이미지와 선택 옵션을 유지했다. 추천 질문은 입력창에 들어가고 수정할 수 있다. 여행 대화의 초안은 여행별로 유지한다. | ProductCapture.tsx, agent/ChatSuggestions.tsx, TripWorkspace.tsx · 8b050b3 |
| 3. 옷장과 MY | 실제 착장 기록에서 스타일을 집계한다. 개인화를 끄고 새로운 취향을 입력해도 기존 기억만 보존됐다. 한 벌의 분석 결과와 조합을 구분한다. | Settings.tsx, WardrobeAnalysis.tsx, Looks.tsx · 58f4596, 69a1166 |
| 4. 코디 문맥 | 내 옷과 위시리스트 두 벌을 직접 코디하고 채팅을 열어 동일 의류 ID와 고정 조건을 확인했다. AI 결과에서 특정 의류를 선택하고 개별 교체 후보 네 벌을 열었다. 공개 상품 검색 결과 여섯 건은 판매처 링크와 연결됐다. | OutfitCanvas.tsx, agent/AgentBrief.tsx, agent/Conversation.tsx, ui/GarmentTools.tsx, ui/GarmentActions.tsx · c362a96, 5eaa53f |
| 5. 날씨와 아이콘 | 홈과 여행에서 같은 선형 아이콘 및 관측값 레이아웃을 사용한다. 390px에서 동일한 6°C 검수 데이터를 사용했을 때 홈 날씨 높이가 164px에서 123px로 줄었다. 별도로 실시간 서울 2°C, 체감 −1°C, 풍속 1.1m/s, 강수확률 0%를 확인했다. | ui/CompactWeather.tsx, ui/WeatherArt.tsx, HomeWeather.tsx, presentation.tsx · 0a0844a, 1341560 |
| 6. 회귀 검수 | 홈·옷장·위시리스트·등록·직접 코디·기록·여행·MY·옷장 분석·없는 경로를 375/390/430/640/820/1240px에서 열었다. 문서 넘침이나 처리되지 않은 페이지 오류가 없었다. 시작 화면→이름 입력→홈 등록 행동, 실제 여행지 검색·날짜별 예보와 채팅 초안도 확인했다. | service-check.mjs, 이 문서와 화면·영상 |

[홈 변경 전](home-before.png) · [홈 변경 후](home-compact.png) · [열린 Pocket](pocket-open.png) · [Pocket·Dock·채팅 전환 영상](pocket-chat.mp4)

최종 코드에서 npm test의 PASS 9건, lint, 타입 검사와 build:alpha가 통과했다. 기존 서비스 흐름 검사를 연결된 Chromium에서 실행해 여섯 화면 크기, 다중 사진 등록, 코디 저장·재열기, 구매 링크, 선택한 이메일 파일, 테스트 스토어 동의와 중복 제거, 샘플/개인 공간 격리를 확인했다. 테스트 스토어는 검수 빌드에서만 활성화했다. 개발 HMR 포트 접근 제한과 기존 readLabel 번들 경고가 있었다.

실기기 iOS 키보드·노치 및 저사양 기기 성능은 미검수다. 무신사 7121520의 실시간 DETAIL 자동 확보는 판매처 접근 제한으로 검증되지 않았다. 실제 모델 응답 스트리밍의 종단 검증은 모델 연결 환경이 필요하다. 배포 확인 시 디자인 브랜치의 최신 커밋과 Vercel Preview의 소스 SHA를 대조한다.

## 운영 화면과 승인 시안 대조 · 12월 4일

[Notion 제품 요구사항](https://app.notion.com/p/42baaf785efc81d78c27c85047c844e2) · [운영 도메인](https://personal-fashion-app.vercel.app)

사용자가 열어 둔 운영 도메인의 상품 시트에서 이전 등록 방법 버튼과 입력 양식을 확인했다. 같은 브라우저에서 이전 운영 홈의 청록 배경과 가로 날씨 수치, 디자인 Preview의 카테고리 옷장을 확인했다. 첨부된 이름 입력 화면에도 같은 청록 배경이 보였다. 디자인 브랜치는 기존 운영 및 안정 버전의 후속 커밋이다.

| 작업 시작 시점 | 실제 소스 |
| --- | --- |
| 로컬 및 GitHub design/spatial-product, 디자인 Preview | b60b0d9 |
| 로컬 및 GitHub sprint01/product-first | 598d205 |
| GitHub main, release/alpha-0.1.0 | c6da34d |
| personal-fashion-app.vercel.app | 26c57bd · sprint01/product-first 배포 dpl_55yTibEthBtq3wA9iqQ2B3XfbZHD |

| 항목 | 운영 수정 전 분류 | 구현 위치와 근거 |
| --- | --- | --- |
| 전체 재질·빛 | 부분 구현 / 운영에는 미배포 | 기존 Preview의 아이보리 바탕에는 굴절맵이 있으나 Dock의 높은 우선순위 규칙이 재질을 덮었다. ae39253에서 실제 Dock에 공통 표면을 적용했다. ui/PearlField.tsx에서 고정 저해상도 광택 지도를 공간의 비율에 맞춰 그리고 ui/AppAtmosphere.tsx에서 선택 반사를 독립 처리한다. Soft Aqua는 강조색, 차콜은 선택 렌즈, 기저색은 아이보리·실버·오팔이다. 38/60/40과 Contextual Light 35를 참조한다. |
| Dock·Pocket·의류 이동 | 디자인 구현, 운영 미배포 | 기존 스프링과 공유 요소를 유지한다. 실제 Pocket 열기·닫기 → 카테고리 진입 → BELLO → 내 옷 전환의 타임스탬프가 있는 브라우저 프레임 139장을 녹화했다. |
| 홈·날씨·채팅 | 디자인 구현, 운영 미배포 | HomeWeather.tsx, ui/CompactWeather.tsx, agent/ChatSuggestions.tsx, ui/appSurface.css. 컴팩트 날씨, 실제 코디 및 입력창 바로 위 추천 질문. 채팅 Focus는 24px 블러와 88% 표면을 사용한다. |
| MY·상품 링크 | 디자인 구현, 운영 미배포 | Settings.tsx와 ProductCapture.tsx. 프로필 수정은 직접 진입하고 취향 요약은 저장한 정보에서 생성한다. 상품 링크는 입력→확인→용도로 진행한다. 판매처 권한 및 기기 모델 실동작에는 별도 조건이 있다. |
| 옷장·코디·도구 | 부분 운영 / 새 조작부 미배포 | ui/LivingWardrobe.tsx, ui/GarmentTools.tsx, OutfitCanvas.tsx. 운영에도 카테고리가 있었고, 디자인 브랜치에는 아이콘 보기 전환, 복수 의류 고정·교체, 선택 의류 대화가 추가됐다. |
| 모바일 셸·시트 | 디자인 구현, 운영 미배포 | ui/appSurface.css와 기존 viewport·Portal 처리. 아래 네 너비의 로컬 제품 빌드에서 문서 폭이 viewport와 일치했다. 실기기 iOS 키보드·노치 성능은 미검증이다. |

두 열은 같은 샘플 데이터와 뷰포트로 실행한 실제 옷장이다. 왼쪽은 운영 커밋 26c57bd를 로컬에서 빌드한 화면, 오른쪽은 이번 디자인이다. 개인 옷장 사진은 기록에 포함하지 않았다.

[375px](production-wardrobe-375.jpg) · [390px](production-wardrobe-390.jpg) · [430px](production-wardrobe-430.jpg) · [1240px](production-wardrobe-1240.jpg) · [실제 조작 영상](production-motion.mp4)

인수 시에는 운영 도메인의 Vercel alias에서 deploymentId를 확인하고 해당 배포의 githubCommitSha를 대조한다. 인증된 브라우저에서 개인 모드와 샘플 모드를 각각 검수한다. 이후 운영 결과와 Preview 주소는 연결된 Notion 요구사항의 배포 기록에서 확인할 수 있다.

## STEP 03 · 홈과 옷장의 공간감 및 모션

디자인 브랜치의 a002bf8에서 이어갔다. 기존 Optical Hybrid의 광택 38, 굴절 60, 공통 탄성 40을 유지했다. 깊이 61은 의류 외곽과 조작부 아래의 그림자에, 시차 46은 배경의 반사광에, 탄성 59는 Dock 선택 렌즈에 적용했다.

| 실제 조작 | 제품 빌드에서 확인한 결과 | 관련 파일 |
| --- | --- | --- |
| 홈에서 포인터 이동 → 채팅 열고 닫기 | 반사광은 가로 3.02px, 세로 1.55px 움직였다. 대기 중 입력창의 이동은 0px였다. 채팅 전환의 첫 프레임과 복귀 후 입력창의 상단 좌표가 모두 722px였다. | ui/AppAtmosphere.tsx, ui/appSurface.css |
| Dock 연속 선택 → 동작 줄이기 전환 | 동일한 렌즈가 이동하고 최종 선택 탭과의 위치 차이는 네 너비에서 0~1px였다. 동작 줄이기를 켜면 선택이 즉시 반영됐다. | NavigationRail.tsx, ui/MorphingSegmentedControl.tsx, ui/livingMaterial.ts |
| 옷장 도구 열기 → 닫는 도중 다시 열기 → 의류 선택과 상세 이동 | 하나의 표면이 46×46px에서 218×228px로 확장됐다. 터치 5회 후에도 열린 상태와 너비가 일치했다. 의류 상세 전환에는 상품 이미지 자체가 이어진다. | ui/WardrobeTools.tsx, ui/adaptive.css, ui/appSurface.css, ui/garmentTransition.ts |

[홈 · 채팅 및 탭 이동 영상](step03-home.mp4) · [옷장 · Pocket 반전 및 의류 상세 영상](step03-closet.mp4)

두 영상은 로컬 제품 빌드를 격리된 Chromium에서 기존 샘플 옷장으로 조작해 녹화했다. 375·390·430·1240px에서 문서 가로 넘침이 없었다. npm test 9건, lint, build:alpha가 통과했다. 실제 iPhone 키보드와 센서, 저사양 기기 프레임률은 미검수다. 이번 변경의 배포 대상은 Preview이며 커밋 및 배포 검수 기록은 [기존 PR #4](https://github.com/yeyiwon/personal-fashion-app/pull/4)에 남긴다.

## STEP 03.5 · 정적 브랜드와 공통 대화 경험

작업 기준은 디자인 브랜치 `cc5729f`다. 시작 시 GitHub와 기존 Preview는 이 커밋, 운영은 `a002bf8`, 기능 브랜치는 `598d205`였다. 최종 시그니처 모션 및 운영 승인은 남아 있다.

| 변경 | 구현 및 검수 |
| --- | --- |
| 브랜드 | v28 배포물과 함께 제공된 두 정적 SVG의 벡터 데이터가 일치했다. 공개 원본은 [playful.svg](../../../public/brand/playful.svg)다. 좌표·획·기울기를 유지하고 동일한 소스로 Favicon과 설치 아이콘을 렌더링했다. 시작·이름 입력, Dock, 기본 프로필, 첫 대화 응답에 사용한다. 사용자 사진은 기존 방식으로 표시한다. 헤더는 소문자 텍스트이며 공식 벡터 워드마크와 대조할 필요가 있다. 관련 파일은 ui/BelloSymbol.tsx, ui/BrandWordmark.tsx, NavigationRail.tsx, Onboarding.tsx, agent/Conversation.tsx 및 index.html이다. |
| 재질 | ui/brand.css의 Pearl·Opal·Silver·Iris·Ink를 기준으로 배경, 등록, 채팅, 기록, MY와 여행의 조작 상태를 조정했다. Soft Opal 전송 상태에서 브라우저가 계산한 색은 rgba(167,151,177,.22), 입력 후 활성 색은 rgb(36,38,40)이다. 원은 28px, 터치 영역은 44px다. AppAtmosphere와 spaceGlass의 기존 셰이더는 반사와 굴절을 시각적으로 근사한다. 일반 컨트롤은 CSS 표면과 배경 블러를 쓴다. |
| 대화 | agent/AgentBrief.tsx와 TripWorkspace.tsx에서 추천 질문을 기존 전송 경로에 연결했다. agent/FocusChat.tsx와 ui/appSurface.css는 동일한 입력 DOM을 유지하며 하단에서 대화를 시작한다. 새 응답을 추가했을 때 이전 글을 읽던 스크롤 위치는 0px에 머물렀다. 검수 중 11개 대화 턴이 표시됐다. |
| 레이아웃과 기존 모션 | Chromium에서 높이 844px, 너비 375·390·430·1240px로 진입 화면 여덟 곳의 문서 폭을 확인했다. 네 너비 모두 입력창 상단은 열기 전후 735px였다. 옷장을 다녀온 뒤 초안이 유지됐다. 기존 Dock과 Optical Pocket의 실제 조작, 등록 시트 및 의류 도구를 아래 영상에 담았다. |
| 검사 | Node 22.23.2에서 npm test 9건, npm run lint, npm run build:alpha 통과. 실제 iOS 키보드·safe-area와 원격 LLM 스트리밍, 개인 계정의 실제 옷장은 미검증이다. |

390×844 Chromium의 실제 제품 빌드다. 왼쪽은 변경 전, 오른쪽은 변경 후다. 시작 화면은 첫 실행, 나머지는 기존 샘플 모드의 데이터다.

[시작](step035/onboarding.jpg) · [홈](step035/home.jpg) · [내 옷장](step035/closet.jpg) · [상품 등록](step035/register.jpg) · [직접 코디](step035/direct.jpg) · [채팅](step035/chat.jpg) · [MY](step035/account.jpg) · [기록](step035/wear.jpg) · [여행](step035/travel.jpg)

[Dock·Pocket·Floating Tools·등록·채팅 실제 조작](step035/interaction.mp4) · [추천 질문 전송 및 이전 메시지 읽기](step035/reading.mp4)

승인 설정은 spacing 1, mouthheight 9, lift 5, spread 52, duration 0.8이며 전체 2.4초다. 원본 ZIP을 확보하면 일곱 획 분해·재조합, 렌즈 내부 반사, 손과 입의 타이밍을 승인 프레임과 대조하고 워드마크, 코디 완성 모션 및 디자인 아카이브를 갱신한다. 이 커밋의 시작 화면은 정적이다. 기능 브랜치 병합과 운영 승격은 진행하지 않았다.

[기존 디자인 PR](https://github.com/yeyiwon/personal-fashion-app/pull/4) · [Notion 제품 요구사항](https://app.notion.com/p/42baaf785efc81d78c27c85047c844e2)

### 승인 원본 적용 후속 · 워드마크와 시그니처

사용자가 저장한 [v28 원본](brand/BELLO-brand-v28.zip)의 ZIP 무결성을 확인했다. 일곱 획의 좌표, 획 굵기, 회전, 열린 e 곡선, 렌즈 마스크를 가져왔다. [최종 브랜드 패키지](brand/BELLO-brand-step035.zip)에 제품 모션 소스, 최종 설정, 여덟 시점의 SVG·PNG, 스토리보드와 과거 승인 자료를 보존했다.

제품은 spacing 1, mouthheight 9, lift 5, spread 52, duration 0.8을 사용한다. 처음 320ms 동안 워드마크를 유지하고 다음 800ms 동안 동일한 일곱 요소를 분해·재조합한다. 손이 안경에 닿고 안경이 5단위 올라갔다 돌아온 뒤 미소가 완성된다. 전체 타임라인은 2400ms다. 렌즈 내부의 반사광만 마스크를 통과한다. 일반 화면 이동에는 시그니처를 재생하지 않는다. 홈에서 코디 저장이 성공하면 마지막 안경 동작만 재생한다.

| 검수 항목 | 결과 |
| --- | --- |
| 원본 대조 | frame(0)·frame(2400)의 SVG가 각각 승인 원본 wordmark.svg·symbol.svg와 일치한다. 분해 중간 프레임, 1780ms 렌즈 반사, 시작·종료 시 반사 소멸을 회귀 테스트에 추가했다. |
| 실제 온보딩 | 390×844에서 시작→이름 입력 및 홈의 코디 저장을 녹화했다. [시그니처 영상](step035/signature.mp4) · [재생 중 네 프레임](step035/signature-frames.jpg) · [저장 성공 영상](step035/save-gesture.mp4) |
| 접근성·폭 | 375·390·430·1240px에서 Reduced Motion은 정적 최종 심볼을 표시했다. 가로 넘침이 없었고, 높이를 544px로 줄여도 이름 입력 포커스가 유지됐으며 홈에 진입했다. iOS Safari 실물 키보드와 노치는 미검증이다. |
| 변경 위치 | ui/brand/motion.js, ui/BelloMotion.tsx, ui/BrandWordmark.tsx, public/brand/wordmark.svg, Onboarding.tsx, SpaceHome.tsx, ui/brand.css, ui/welcome.css, scripts/brand-motion-check.mjs 및 package.json |

### STEP 03.5 회귀 수정 · 탭, 등록, 채팅, 타이포그래피

기준 커밋은 `fa2d854`다. 홈 Dock의 컬러 도구가 차지하는 폭을 애니메이션하고, 내 옷과 위시리스트가 한 옷장 컴포넌트를 공유하도록 수정했다. 위시리스트의 상위 탭 뒤로가기와 중복 빈 영역을 정리했다. 사진을 선택하면 기존 등록 시트 안에서 카메라와 앨범이 펼쳐진다. 사진 자동 분석 옵션은 접어 두었다. 관련 경로는 main.tsx, NavigationRail.tsx, Closet.tsx, PurchaseCandidates.tsx, RegistrationSheet.tsx다.

홈과 여행의 추천 질문은 입력창을 채운다. 사용자가 직접 전송하면 첫 메시지가 상단에 표시된다. 실제 응답 렌더러와 기존 Composer를 재사용했다. 공통 글자 크기와 굵기, 첫 화면과 이름 입력의 간격, 추천 질문과 응답 행동의 표면을 정리했다. 주요 경로는 agent/FocusChat.tsx, agent/Conversation.tsx, agent/AgentBrief.tsx, TripWorkspace.tsx, Onboarding.tsx, ui/brand.css, ui/appSurface.css, ui/wardrobeSpace.css다.

- Chromium 375·390·430·1180 × 844에서 가로 넘침 0px, 등록 시트 하단 844px. 사진 선택에서 상품 링크로 이동해도 동일한 대화상자 DOM을 유지했다. 앨범 파일 선택 이벤트와 카메라 진입을 확인했다.
- 390px 샘플 옷장 21벌에서 Dock 렌즈의 같은 DOM이 15개 중간 위치를 거쳤다. 동작 줄이기에서 기록 탭과 렌즈 왼쪽 좌표 차이는 0px였다.
- 첫 메시지 상단 여백은 18px였다. 10턴 입력 후 과거 메시지를 읽던 위치는 0px였고, 최신 메시지를 따라갈 때 하단 차이는 0.5px였다. 추천을 선택한 직후 전송된 메시지는 0개였고, 옷장을 다녀온 뒤에도 동일한 Composer와 초안을 확인했다.
- npm test, lint, build:alpha 통과. 캘린더 검사 중 개발용 HMR 포트의 로컬 바인딩 경고가 있었다. 물리 iPhone의 한글 키보드·safe-area, 실제 카메라 촬영과 원격 LLM 스트리밍은 미검증이다.

390×844 비교 이미지의 위쪽은 수정 전, 아래쪽은 수정 후다. 영상은 첫 실행용 격리 데이터로 실제 브라우저를 조작해 녹화했다.

[온보딩·채팅 비교](step035/regression/chat.jpg) · [옷장·등록 비교](step035/regression/wardrobe.jpg) · [탭·등록·채팅 영상](step035/regression/interaction.mp4) · [연속 입력·스크롤 영상](step035/regression/reading.mp4)

### STEP 04 · Spatial Home & Daily Styling

빈 옷장은 날씨와 Composer 사이에 공식 심볼과 첫 옷 등록 행동을 배치한다. 한 벌은 독립된 피사체로 표시한다. 두 벌 이상이고 상·하의 또는 원피스를 갖춘 현재 조합에서 교체·저장 조작을 제공한다. Compact Weather는 실제 Open-Meteo 관측과 최고·최저 예보를 사용한다. 위치 권한이나 관측이 없으면 기존 미제공 상태를 표시한다.

데일리 조합은 기존 기기 내 arrange 엔진이 보유 의류, 사용자가 설정한 목적, 활성화된 취향·핏과 확인된 날씨를 사용한다. 고정된 선택 의류를 유지하며 전체 교체 후보는 내 옷으로 제한한다. 개별 옷에서 AI 수정을 열면 실제 ID와 현재 조합이 기존 대화로 전달된다. Color Fan은 선택한 의류의 등록색만 펼치고, 누른 색과 의류 ID를 기존 컬러 스타일링에 전달한다.

- 홈·추천·배치 변경 파일은 SpaceHome.tsx, agent/AgentBrief.tsx, outfitLayout.ts, spaceHome.css, ui/appSurface.css다. 색상 연결은 NavigationRail.tsx, main.tsx, ColorWorkbench.tsx에 있다.
- 격리된 개인 모드에서 새 사용자 시작, 빈 옷장, 사진 1벌 및 3벌 등록을 확인했다. 모바일 Chromium 375·390·430px와 데스크톱 1280→860px에서 15개 상태 조합 모두 가로 넘침 0px, 날씨·의류·Composer·Dock 간 세로 겹침 0건이었다. 날씨는 서울 좌표로 실시간 조회했다.
- 390px에서 티셔츠 고정 후 전체 교체로 하의 ID만 변경됨, 저장, 팔레트 열기·닫기 및 개별 색 선택, 선택한 티셔츠가 채팅에 첨부됨, 옷장 왕복을 확인했다. Reduced Motion에서 Color Fan 연속 네 번 조작 후 닫힘을 확인했다. npm test, lint, build:alpha 통과. 실제 iPhone의 키보드와 원격 LLM 응답은 미검증이다.
- 검수 사진은 개인 소장 데이터와 분리했다. 티셔츠는 ArtMechanic의 [Wikipedia-T-shirt, CC BY-SA 3.0 및 투명 파생 이미지](../smart-capture-images/README.md)다. 바지는 The Metropolitan Museum of Art의 공개 도메인 사진 [CI38.23.34](https://www.metmuseum.org/art/collection/search/103227)와 [1976.60.4](https://www.metmuseum.org/art/collection/search/103221)다. 검수용으로 배경에 알파 마스크를 적용한 후 기존 사진 처리·등록 함수를 사용했다. 티셔츠가 포함된 파생 검수 자료에도 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)을 적용한다.

390×844 전후 비교는 왼쪽이 이전 버전이다. [빈 옷장](step04/compare-empty.jpg) · [한 벌](step04/compare-one.jpg) · [코디](step04/compare-look.jpg) · [데스크톱](step04/desktop.png) · [실제 조작 영상](step04/home.mp4)

### STEP 05 · 내 옷장과 위시리스트 (2026-12-04)

기준 커밋은 `b7b90dd`다. Closet.tsx와 PurchaseCandidates.tsx가 같은 LivingWardrobe 탐색을 사용한다. ui/LivingWardrobe.tsx와 ui/wardrobeSpace.css에서 실제 이미지 최대 두 장을 겹치고 동일한 의류 ID로 카테고리 확대·복귀를 연결했다. fashionColors.ts는 분류색이 없는 과거 구매 후보도 검색한다. 기존 purchase.candidates의 메모와 편집 경로를 유지하며 연결된 상품은 기존 의류 ID를 사용한다. 상품 키와 연결되지 않은 과거 카탈로그 즐겨찾기는 자동으로 옮기지 않았다.

- 격리된 개인 모드에서 빈 옷장, 빈 위시리스트, 1벌, 보유 3벌과 위시리스트 1벌을 확인했다. STEP 04의 Wikipedia 티셔츠 및 Met 바지 사진과 [Met 103224](https://www.metmuseum.org/art/collection/search/103224) 사진을 사용했다. 사용자의 개인 옷장과 독립된 검수 데이터이며 브랜드·소재 검색에 입력한 검수 문자열은 실제 상품 속성이 아니다. 티셔츠가 포함된 파생 검수 자료의 저작자와 라이선스는 위 STEP 04와 같다.
- 카테고리 확대 중 같은 의류의 좌표가 30프레임에서 21개 위치를 지났다. 컬렉션 복귀, 보기 전환 후 검색어 유지, 이름·브랜드·색·소재·카테고리 검색, 색상과 카테고리 교차 필터, 미적용 변경 취소, 초기화, 결과 없음, 탭 전환과 수량 분리를 확인했다.
- 기존 등록 시트에서 촬영·앨범 선택을 열었다. 직접 등록으로 가방을 위시리스트에 저장하고 내 옷장이 계속 비어 있음을 확인했다. 과거 미분류 구매 후보의 메모와 편집 동작 진입점을 확인했다.
- Chromium 375·390·430·1200px에서 가로 넘침 0px. Reduced Motion에서 확대·복귀 확인. npm test, lint, build:alpha 통과. 테스트의 Vite HMR 포트 바인딩은 로컬 제한 경고가 발생했다. 실기기 iOS Safari와 카메라 촬영은 미검증이다.

390×844 비교는 왼쪽이 이전 버전이다. [빈 옷장](step05/empty.jpg) · [한 벌](step05/one.jpg) · [여러 벌](step05/collection.jpg) · [갤러리·필터](step05/search-gallery.jpg) · [데스크톱](step05/desktop.jpg) · [조작 영상](step05/wardrobe.mp4)

### STEP 06 · Smart Capture 및 주문서 등록 (2026-12-04)

기준 커밋 `d009fad`. RegistrationSheet, ProductCapture, PurchaseIntake, GarmentForm, OrderCapture, purchaseReview, ui/LinkInput 및 ui/registration.css를 수정했다. 사진·상품 링크·구매 내역의 등록 표면을 공유한다. 주문서는 기존 한글·영문 OCR로 읽고 상품마다 검색·확인·저장한다. 판매처에서 확인한 가격과 주문서에 표시된 구매가는 별도로 유지한다. 동일 상품을 확인할 수 없으면 촬영 사진이나 사용자가 확인한 주문 정보로 저장한다.

| 검수 | 확인한 결과 |
| --- | --- |
| 실제 사진 2장 앨범 등록 | 녹색 배경 Wikipedia 티셔츠를 보유 의류로 저장했다. PNG에 투명 픽셀 313,713개(α < 12), 의류 대표색 화이트 #e9eaf4를 확인했다. 토트백은 투명 픽셀 45,914개인 임시 의류로 저장했고 직접 코디로 이동했다. 새로고침 후에도 ID와 소유 상태를 유지했다. |
| 실제 상품 링크 | Wikimedia Store 상품을 기존 Vercel API로 조회했다. 이미지 2개 및 판매 옵션을 받았다. Small의 표시 가격은 USD 26이었다. 클립보드에 쓴 실제 URL을 붙여넣어 상품 확인과 등록 목적 선택까지 진행했다. |
| 주문서 OCR 및 상품별 저장 | 테스트 주문 이미지에서 로컬 OCR로 두 상품을 읽었다. 사용자가 선택한 티셔츠는 위시리스트, 검색 실패 후 직접 확인한 토트백은 내 옷장에 저장했다. 각각의 주문 항목 키, 구매가 12,000원·8,000원, 서로 다른 ID와 소유 상태를 새로고침 후 확인했다. 주문서는 개인 거래 내역이 아닌 검수용 이미지다. |
| 네트워크 및 권한 실패 | 브라우저 시나리오는 실제 상품 API의 저장된 응답을 재생했고 실패 분기는 HTTP 503으로 재현했다. 카메라 권한 거절 시 재연결과 앨범 선택을 제공했다. 무신사 7121520의 실제 판매처 조회는 502로 실패해 DETAIL 사진·색상·사용 권한은 확인할 수 없었다. |
| 레이아웃 | Chromium 375·390·430·1200px에서 가로 넘침 0px, 시트 하단과 뷰포트 하단 일치. 390×455로 줄인 뷰포트에서 링크 입력을 확인했다. iOS 실기기 키보드·카메라 촬영은 미검증이다. |

npm test, lint, build:alpha 통과. 주문 총액의 상품별 복사 방지, 통화가 없는 단가, 여러 상품의 경계, 라벨 없는 의류 행 인식은 scripts/product-catalog-check.mjs에서 확인한다. 이메일 계정 조회는 연결하지 않았다.

[등록 표면](step06/photo.jpg) · [두 상품 OCR](step06/order.jpg) · [상품·옵션](step06/product.jpg) · [등록 목적](step06/destination.jpg) · [실제 사진 분리](step06/cutout.jpg) · [모바일 조작 영상](step06/capture.mp4)

티셔츠 원본과 파생 이미지의 저작자는 각각 ArtMechanic(촬영 사진), Daniel Furon(Globe royal 상품 사진)이다. 위 사진을 포함한 캡처와 영상의 상품 이미지 부분은 CC BY-SA 3.0을 따른다. [원본 출처 및 라이선스](../smart-capture-images/README.md)

### STEP 07 · 의류에 연결되는 조작 도구 (2026-12-04)

기준 커밋 `9ada576`. 홈과 직접 코디는 같은 고정·교체·제거·AI 도구를 사용한다. 옷장과 위시리스트는 소유 상태에 맞는 메뉴를 제공한다. 위치는 선택한 의류, 주변 의류, 화면 경계와 하단 조작부를 기준으로 계산한다. 변경은 ui/GarmentTools, ui/OutfitTools, ui/GarmentActions, 옷장·구매 후보·홈·직접 코디 화면 및 기존 코디 상태와 채팅 편집 경로에 적용했다.

격리된 Chromium 옷장에 실제 사진 4장을 등록했다. 보유 티셔츠와 바지 두 벌, 위시리스트 바지 한 벌을 사용했다. 티셔츠는 ArtMechanic의 Wikimedia 사진(CC BY-SA 3.0), 바지는 STEP 04·05에서 사용한 Met 공개 소장품 사진이다. [티셔츠 출처](../smart-capture-images/README.md)

- 홈에서 티셔츠를 고정한 채 전체 코디를 변경했다. 바지만 교체한 뒤 채팅에서 선택 의류를 확인하고 “이 옷만 교체해 줘”로 실제 보유 바지를 다시 바꿨다. 원격 AI 요청은 연결하지 않은 환경에서 기존 로컬 엔진을 검증했다.
- 옷장에서는 다른 의류를 눌러도 같은 도구 표면이 유지됐다. 재선택·빈 영역·Escape로 닫기, 키보드 진입과 포커스 복귀를 확인했다. 위시리스트 비교는 실제 같은 분류 보유량을 표시한다. 구매 판단 AI는 미연결이다. 구매 확정 후 후보 ID 유지와 새로고침, 기존 후보 메모 열기를 확인했다.
- 직접 코디에서 방향키로 옮긴 뒤 같은 분류로 교체해 배치 좌표 보존을 확인했다. 코디에서 제거, 현재 조합과 선택한 의류의 채팅 첨부를 검증했다.
- 375·390·430·1200px 및 높이 500px에서 도구의 화면 경계와 가로 넘침 0px를 확인했다. Reduced Motion에서 키보드 선택·닫기를 확인했다. 실기기 iOS 및 원격 LLM 응답은 미검증이다.
- npm test, lint, build:alpha 통과. 기존 캘린더 테스트에서 HMR 포트 바인딩 경고가 있었으며 테스트 종료 코드는 0이었다.

[홈](step07/home.jpg) · [옷장](step07/wardrobe.jpg) · [위시리스트](step07/wish.jpg) · [직접 코디](step07/direct.jpg) · [채팅 첨부](step07/chat.jpg) · [390px 조작 영상](step07/capture.mp4)

### STEP 08 · 직접 코디와 AI 공동 편집 (2026-12-04)

STEP 06 `9ada576`, STEP 07 `0318574` 위에 적용했다. 코디 편집에는 기존 스튜디오의 의류 ID, 소유 구분, 고정, 배치, 상황 키를 사용한다. AI와 수동 편집은 같은 초안을 갱신한다. 저장한 코디의 위치와 고정은 저장 시점에 복사한다. 실제 착장은 별도로 기록한다. 이력은 옷장별로 최대 40개이며 교체 미리보기와 드래그 중간 프레임은 이력을 만들지 않는다.

- `OutfitCanvas.tsx`, `ui/StylingDock.tsx`, `ui/stylingDock.css`, `ui/OutfitTools.tsx`에서 의류 드래그, 카테고리·검색, 갤러리와 가로 스택, 교체 미리보기·취소·확정, 단일 저장 동작을 연결했다.
- `outfitHistory.ts`, 홈, GarmentActions, AgentBrief, Conversation, outfitAgent 및 기존 기기 모델 라우터에서 고정 조건, 사용자 배치와 AI 변경의 복원을 연결했다. 기기 모델은 의도를 분류하며 실제 조합과 부분 교체는 등록된 ID를 검증하는 기존 엔진이 처리한다.
- 격리된 Chromium 개인 모드에 실제 의류 사진 5장을 등록했다. 보유 티셔츠·바지 2벌, 위시리스트 재킷과 임시 바지를 사용했다. 상·하의 선택, 재킷 추가, 카테고리 전환, 드래그, 티셔츠 고정, 스택 취소·확정, 전체 변경, 채팅에서 재킷 고정과 바지만 교체, Undo/Redo, 저장 및 새로고침을 검증했다. IndexedDB의 코디 ID 목록과 원래의 소유 구분을 확인했다. 착장 기록은 생성되지 않았다.
- 375×812, 390×844, 430×932, 1280×850에서 스택과 검색을 조작했다. 문서 가로 넘침은 0px였다. 모바일 세 너비에서 교체 확정 버튼과 전역 Dock 사이에 각각 83px, 99px, 142px가 남았다. Reduced Motion에서 키보드 후보 전환과 원근 효과 해제를 확인했다.
- `npm test`, `npm run lint`, `npm run build:alpha` 통과. 기존 캘린더 테스트의 개발용 HMR 포트 경고가 있었고 테스트 종료 코드는 0이었다. 검수는 브라우저에서 실행했다. 실기기 iOS와 원격 LLM 응답은 미검증이다.

사진은 STEP 04·05에 기재한 Wikimedia 및 Met 원본과 [Met 재킷 155096](https://www.metmuseum.org/art/collection/search/155096)을 사용했다. 티셔츠를 포함한 파생 검수 자료는 [ArtMechanic, CC BY-SA 3.0](../smart-capture-images/README.md)을 따른다.

[조작 영상](step08/capture.mp4) · [빈 캔버스](step08/empty.jpg) · [옷장 선택](step08/wardrobe.jpg) · [교체 스택](step08/stack.jpg) · [채팅 첨부](step08/chat-attached.jpg) · [부분 교체 응답](step08/chat-result.jpg) · [저장 후 새로고침](step08/saved.jpg) · [데스크톱](step08/desktop.jpg)

### STEP 08.5 · 공통 조작부와 시트 (2026-12-04)

기준은 STEP 08 `14c1c41`, 검수 대상은 `design/spatial-product`의 Preview다. [제품 요구사항](https://app.notion.com/p/42baaf785efc81d78c27c85047c844e2)

- `ui/choices`, `ui/useSwipeDismiss`, `agent/FocusChat`은 스크롤을 시작한 위치와 방향을 구분한다. 등록 시트의 바깥 터치·본문 스와이프, 다시 열었을 때 링크 복원, 채팅에서 추천 질문 전송과 닫기 후 입력 및 대화 복원을 Chromium 터치 입력으로 확인했다. 긴 대화에서 이미 180px 내려간 상태에서 아래로 쓸면 대화가 열린 채로 유지됐다.
- `RegistrationSheet`와 `ProductCapture`의 일반 등록 진입점은 사진과 상품 링크다. 카메라·다중 앨범과 사진 등록 대안은 유지한다. 주문 데이터와 OCR 코드는 보존했다.
- `ui/wardrobeSpace.css`, `ui/appSurface.css`, `ui/PearlField`에서 바깥 검색 표면이 경계와 블러를 한 번만 그린다. 길이가 다른 내부 입력창과 필터에 중복 적용하던 굴절을 제거했다. 플로팅 표면의 깊이는 CSS 경계·확산 그림자와 기존 배경 렌더러로 표현한다.
- `ui/OutfitTools`, `ui/GarmentTools`, `ui/stylingDock.css`에서 선택 의류 옆 교체 후보를 실제 사진으로 확인했다. 상의와 하의 각각 교체 후 실제 선택이 변경됐다. `main`과 공통 탭에서 기록 패널과 선택 렌즈를 유지한다.
- `HomeWeather`, `homeWeatherData`, `ui/PlaceSearch`는 여행의 실제 지역 검색을 공유한다. 서울과 영문 일부 입력 Helsin으로 헬싱키를 선택하고 해당 지역의 실측 날씨 응답을 확인했다. 홈 코디와 관련된 날씨만 안내한다.
- `Settings`, `FitProfile`, `ui/identity.css`에서 이름 미등록 시 크림 니트, 편집 후 입력한 닉네임, 인라인 치수 필드 6개와 핏 선택을 확인했다.
- 375·390·430·1200px에서 홈·옷장·기록·저장·여행·MY 가로 넘침 0px. 필터 펼침에서도 레이아웃 너비와 visualViewport 너비가 일치했다. npm test, lint, build:alpha 통과. 캘린더 테스트는 HMR 포트 경고 후 통과했다. iPhone Safari 키보드·safe-area·실기기 성능과 원격 LLM 스트리밍은 미검증이다.
- QA는 분리된 브라우저에서 실제 의류 사진을 테스트용으로 등록했다. 날씨는 Open-Meteo 실응답, 채팅은 원격 미연결 시의 기존 로컬 추천이다. 티셔츠 이미지·영상은 [출처와 CC BY-SA 3.0](../smart-capture-images/README.md), 바지는 STEP 04·05와 같은 Met 공개 사진이다.

390px 왼쪽이 수정 전, 오른쪽이 수정 후다. [옷장](step085/closet-comparison.jpg) · [홈](step085/home-comparison.jpg) · [채팅](step085/chat-comparison.jpg) · [MY](step085/my-comparison.jpg) · [데스크톱](step085/desktop.jpg)

[검색·탭·시트 영상](step085/wardrobe-sheet.mp4) · [상하의 교체 영상](step085/replacement.mp4) · [지역 검색·채팅 영상](step085/chat-weather.mp4) · [닉네임·치수 영상](step085/profile.mp4)

### STEP 09.5 · 채팅 심볼과 개인화 제안

기준 브랜치는 design/spatial-product의 c7e364e이며 기능 브랜치의 확인 지점은 598d205이다. 기존 승인 SVG와 시작 모션은 그대로 사용했다. 채팅에서는 기존 플레이어의 안경 제스처 구간만 재생하고 같은 렌즈 마스크에서 반사광을 움직인다. 요청 대기, 입력, 완료를 구분하며 숨김·Reduced Motion에서는 모션을 정지한다.

홈은 선택한 의류 ID, 최근 등록 시점, 확인된 날씨·코디 일정, 위시리스트 및 개인화 허용 상태로 제안을 고른다. 첫 요청 뒤에는 대화별 후속 조작만 남긴다. 여행은 선택한 날짜의 예보·코디·가져갈 옷을 사용한다. MY와 채팅은 같은 착장 근거에서 반복 배색·소재 조합을 읽는다. 서로 다른 2일 이상과 식별 가능한 의류 2벌 이상을 요구한다. 직접 말한 취향은 파악한 의류 속성만 요청에 포함한다. 신규 저장 키나 외부 API 계약 변경은 없다.

- 채팅과 모션 파일은 ui/LivingSignature.tsx, ui/appSurface.css, agent/{FocusChat,Conversation,Composer,AgentBrief}.tsx, TripWorkspace.tsx다.
- 질문 생성·메모리·착장 근거는 agent/contextualSuggestions.ts, agent/declaredTaste.ts, styleEvidence.ts와 Settings.tsx에서 연결한다.
- npm test, npm run lint, npm run build:alpha 통과. scripts/personal-style-check.mjs에서 날짜 중복, 미래 기록 제외, 등록 시점·선택 ID·일정·사진별 라우팅, 허용된 기억 속성을 점검했다. 기존 캘린더 테스트의 개발용 WebSocket 포트 경고가 발생했고 검증문은 통과했다.
- Chromium에서 375·390·430·1280px 문서 폭과 추천 질문의 44px 터치 영역을 확인했다. 390px에서 한 번 눌러 등록 의류로 코디 생성, 첫 질문 제거, 링크 입력, 사진 선택 후 요청 전송, 새로고침 후 대화 유지, Reduced Motion 애니메이션 0개를 확인했다.
- 검수용 분리 저장소에 실물 사진을 등록하고 서로 다른 날짜의 착장 기록 2건을 넣었다. MY와 코디 답변에서 동일한 기록을 사용했다. 직접 입력한 클래식 선호는 실제 스타일링 요청에 포함됐고 개인화를 끄자 다음 요청에서 빠졌다. 원격 응답은 사용하지 않았다.
- 연결 한계. 현재 디자인·기능 브랜치에서 구매 사이즈별 검증 실측표, 만족 의류의 실측 기준 및 착용 기법 추천 엔진 계약을 확인하지 못했다. 기장·핏·실루엣 비례와 계절·상황 공식, 고급 참조 이미지 인식은 미연결이다. iPhone 실기기와 원격 LLM 스트리밍은 미검증이다.

[이전 채팅](step095/before.jpg) · [신규 사용자](step095/new-user.jpg) · [등록 후 질문](step095/questions.jpg) · [코디 응답](step095/conversation.jpg) · [MY](step095/formula.jpg) · [실제 조작 영상](step095/interaction.mp4)
