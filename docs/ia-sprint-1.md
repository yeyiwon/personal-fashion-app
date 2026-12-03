# BELLO · 공통 탐색과 기능 정리

## 2026년 12월 1일 · 현재 실행본

전역 탭은 옷장·홈·기록이다. MY는 상단 프로필에서 연다. 직접 편집과 팔레트는 홈의 현재 코디를 이어받으며 옛 기능 찾기 주소는 홈으로 연결된다. 개인 옷장과 명시적인 체험 옷장은 별도로 보관한다.

| 확인한 동작 | 결과 |
| --- | --- |
| 상황 선택과 자연어 요청 | 출근을 누르면 니트·트라우저 조합으로 바뀌고, 내일 데이트를 요청하면 같은 화면의 선택과 실제 의류가 함께 바뀌었다. 체험 옷장 21벌로 검색·추천·ID 검증을 실행했다. |
| 팔레트와 옷 교체 | 네이비 니트를 고정한 테스트에서 8개 배색이 서로 다른 색 조합을 만들고, 보유 의류로는 4개 코디가 나왔다. 브라우저에서 배색 적용, 서랍의 개별 교체, 저장 피드백을 확인했다. |
| 위치와 날씨 | 서울을 직접 선택해 현재 기온과 날씨 아이콘을 확인했다. 위치 허용·거부와 오래된 기상 응답 처리는 테스트 입력으로 확인했다. |
| 레이아웃과 검색 | 375×812, 390×844, 430×932에서 가로 넘침이 없었다. 저장 버튼과 하단바의 간격은 각각 13px였고 세 탭의 높이는 46px였다. 옷장에서 네이비 검색, 지우기와 취소를 확인했다. |
| 모션 측정 | 데스크톱 인앱 브라우저 390×844에서 녹화 없이 동작당 약 1.25초를 측정했다. 출근 전환과 서랍 열기 모두 76개의 프레임 간격을 수집했다. 중앙값은 각각 16.7ms, 95백분위는 16.7ms와 17.2ms였다. |

홈은 `SpaceHome`·`HomeWeather`·`agent/AgentBrief`, 공통 탐색과 여백은 `NavigationRail`·`mobileSystem.css`, 배색은 `ColorWorkbench`·`paletteHarmony`에서 관리한다. [홈 캡처](review/ux-home-390.jpg) · [서랍](review/ux-drawer-390.jpg) · [팔레트](review/ux-palette-390.jpg) · [실행 영상](review/bello-mobile-interactions.mp4)

추천 검수에는 기기의 규칙 기반 도구 경로를 사용했다. 실물 스마트폰의 GPS 승인·가상 키보드·카메라·GPU 성능과 사용자 사용성 검증은 남아 있다.

## 이전 5탭 시점의 기록

**당시 Sprint 1의 검토 대상은 다섯 공간 사이의 이동이었다.** 홈은 오늘 입을 옷, 옷장은 보유 의류, 스타일링은 조합 편집, 기록은 저장한 조합과 실제 착장 날짜, MY는 이 기기에 보관한 내 정보가 기준이다.

[기본 제품](http://127.0.0.1:5188/#/home) · [샘플 21벌로 검토](http://127.0.0.1:5188/?agent-preview=sample#/home) · [홈 시안과 실제 화면](review/home-reference-comparison.jpg) · [홈 변경 전후](review/home-before-after.jpg)

## 달라진 사용 흐름

| 하려는 일 | 이전 | 이번 적용 |
| --- | --- | --- |
| 코디를 수정해 저장하기 | 기본 하단바와 실험 홈의 탭 구성이 달랐다 | 동일한 옷장·스타일링·홈·기록·MY로 이동한다. 추천에 포함된 옷을 교체하고 기록에서 저장 결과를 연다. |
| 특정 기능 찾기 | 프로필, 주요 행동, 네 그룹의 링크, 접힌 추가 메뉴를 훑었다 | 전역 기능 검색을 제거했다. 옛 메뉴 주소는 홈으로 연결된다. 보유 의류는 옷장과 열린 서랍에서 검색한다. |
| 배색·사진으로 시작하기 | 색상별 코디와 팔레트가 사실상 같은 편집기를 연달아 열었다 | 이전 색상 주소도 팔레트 편집기로 연결된다. 추천·직접 코디·팔레트·사진 검색에서 같은 도구 탭을 쓴다. |
| 첫 등록과 개인 설정 | 빈 옷장의 등록 버튼이 중복됐고 구매 내역에 샘플 주문 진입이 있었다 | 첫 등록 행동은 하나다. 샘플 주문·도구 실행 내역은 검토 환경에 둔다. MY는 실제 기기 프로필을 읽고 이름 편집은 펼칠 때만 보인다. |

피팅은 의류 또는 코디 결과, 쇼핑은 부족한 품목, 여행 짐 목록은 여행 추천에서 연다. 스프린트 3의 한 캔버스 안에서 도구 간 편집을 이어가는 작업과 스프린트 4의 기록·MY 상세 재설계는 별도다.

## 라우트와 기능 점검

60개 주소를 기본 공간, 하위 작업, 이전 주소, 실험 화면까지 포함해 확인했다. 아래의 ‘통합’은 기본 제품에서 목적지가 실제로 합쳐진 경우다. ‘컨텍스트’는 필요할 때 기존 기능으로 진입하는 경우다.

| 분류 | 라우트 ID | 기본 제품의 처리 |
| --- | --- | --- |
| 유지 | home, closet, direct, wear, account | 다섯 탭의 진입점. 기본 주소는 실제 개인 저장소, 명시적인 연습 주소는 격리된 저장소를 사용한다. |
| 통합 | tools | 기본 제품에서는 홈으로 연결한다. 메뉴에 있던 옷 수와 프로필은 MY에서 확인한다. |
| 통합 | colors, palette | palette에 배색 선택·고정·결과 보기가 모두 있다. 동일한 배색 상태 키를 사용한다. |
| 통합 | recognition, onboarding, space, analytics, calendar, connections | 순서대로 register, home, closet, wear, wear, privacy로 연결한다. 연결 제공처 목록은 개발 검토용이다. |
| 컨텍스트 | register, camera, garment, purchases, purchase-link, color-analysis | 등록 과정의 촬영·검토, 의류 상세 편집, 구매 기록, 실제 옷장 색상 분석. |
| 컨텍스트 | ai, result, image-search, image-result, stylist | 스타일링 도구, 선택한 코디, 참고 사진과 색상 매칭, 여러 도구를 쓰는 기존 상담. 상담의 실제 도구 선택 기능을 유지한다. |
| 컨텍스트 | saved, wear-add, lookbook | 기록의 두 보기, 입은 날 추가, 저장 조합의 룩북 내보내기. |
| 컨텍스트 | fitting, model, travel, weather | 선택한 의류로 피팅 보드 만들기, 체형·핏 정보, 여행 코디와 짐, 지역 예보와 일정. |
| 컨텍스트 | shop, wishlist, product, analysis, compare, alternatives, price-alerts | 일반 쇼핑 진입은 판매처 검색이다. 이전에 보관한 후보·목표가와 해당 상세·비교 링크도 유지한다. 샘플 가격 비교와 실제 판매처 결과를 구분한다. |
| 유지 | preferences, memory, data, privacy | 기기 프로필의 취향·기억과 데이터 백업·복원·개인정보. 계정 로그인·기기 간 동기화는 미연결이다. |
| 개발 전용으로 이동 | closet-empty, review, recognition-pending, analysis-error, offline, camera-denied, duplicate | 강제로 연출한 상태 화면이다. 예전 제품 주소는 실제 옷장 또는 등록으로 연결한다. 실제 촬영 권한 거부·오프라인·중복 검사는 등록 경로에 남아 있다. |
| 개발 전용으로 이동 | fitting-wait, fitting-error, fitting-result, price-unavailable, product-unavailable | 고정 비교 사진과 상태 시나리오. 일반 주소는 현재 피팅 보드 또는 상품 검색으로 연결한다. |
| 개발 전용 | home-classic, home-reel, design-studio, home-interactions, menu-study | 옛 홈, 디자인 편집기와 비교 시안. 옛 홈 주소는 기본 제품에서 현재 홈을 연다. 개발 빌드의 편집기와 명시적 검토 경로에서 원본에 접근한다. |
| 제거 후보 | Space.tsx, DockLens.tsx | 현재 앱 진입점의 정적 import 연결이 없는 옛 컴포넌트다. 옛 임베드·외부 사용처까지 확인되지 않아 보존했다. |

### 실제 기능과 미연결 부분

- **사진** — 파일·카메라 등록, 기기 대표색, 중복 검사, 수동 보정이 있다. 로컬 또는 네이티브 분석 가능 여부는 실행 환경에 따라 달라진다. 개인 신체 사진으로 새 착장 생성과 참고 사진의 소재·실루엣 추론은 이번에 검증하지 않았다.
- **구매** — 캡처·링크와 선택한 이메일 파일 가져오기는 기존 기능이다. 계정 단위 자동 구매 이력 동기화는 미연결이다. 판매처 검색에는 기존 제휴 API 설정이 필요하며 실시간 가격 수집·푸시는 검증되지 않았다.
- **추천과 저장** — 한국어 요청 해석, 옷장 검색·추천·ID 검증, 코디 캔버스, 기억과 착장 저장소를 재사용한다. 이름·의류 수·코디 수는 저장소에서 읽는다. 샘플 인물이나 가상의 로그인 계정은 표시하지 않는다.

<details>
<summary>컴포넌트와 메뉴의 검토 범위</summary>

| 역할과 분류 | 구현 단위 |
| --- | --- |
| 유지 · 앱 셸, 상태, 공통 표시 | main, NavigationRail, studio, presentation. 라우팅과 활성 탭은 routes에서 공유한다. |
| 통합 · 모드 전환 | agent/FlowLinks. 옛 Directory는 명시적 검토용으로 보관한다. |
| 유지 · 홈의 실제 옷과 조작 | SpaceHome, HomeWeather, HomeCommandsView, agent/AgentBrief. spaceEngine·spaceHud·spaceLiquid, homeCommands, glassMaterial·glassRaster·glassSurfaces의 배치·광학·모핑을 재사용한다. |
| 유지 · 옷장과 등록 | Closet의 Shelf·GarmentDetail·Registration, WardrobeGrid, GarmentForm, Capture, PurchaseIntake, ReceiptImport. Recognition 시나리오와 DemoPurchaseRows는 검토용이다. |
| 컨텍스트 · 추천과 스타일링 | Looks의 OutfitComposer·ColorAnalysis·Weather·Stylist, StylingGallery, OutfitCanvas와 SavedOutfits. lookEngine, outfitLayout, agent/modelRouter·outfitAgent·homeSelection을 계속 사용한다. |
| 컨텍스트 · 기록과 프로필 | LookDiary의 Calendar·Wear·Travel, Lookbook, Settings의 Account·Preferences·Privacy·DataSettings, FlowLinks의 기억 관리. |
| 컨텍스트 · 전문 도구 | Atelier의 ModelRoom·FitRoom·ImageSearch·Shopping·RetailSearch, FigurePreview, FittingMirror, ShopConditions. 제휴 검색과 기기 저장, 예시 가격 계산, 외부 생성 미연결 상태를 구분한다. |
| 개발 전용 · 기존 시안과 편집기 | Home, Stage, design/DesignStudio·Preview·MaterialProof·HomeInteractionReview, design/menu/MenuStudy·MenuInspector·FabricLens. 제품 데이터 모델과 분리된 검토 진입점을 유지한다. |

공통 내비게이션에는 Lucide의 단일 선형 아이콘을 적용했다. Phosphor의 다중 굵기, Iconoir의 선형 세트, Lucide의 24단위 그리드를 비교해 기존 24단위 SVG와 CSS 크기 규칙에 맞는 Lucide를 택했다. 이 범위에서는 활성 렌즈, 텍스트 라벨과 접근성 이름을 유지하고 모션 라이브러리를 추가하지 않았다.

[Lucide](https://lucide.dev/contribute/icons/design-principles) · [Phosphor](https://phosphoricons.com/) · [Iconoir](https://iconoir.com/)
</details>

## 홈과 공통 UI 검수 · 2026년 12월 1일

홈의 상황 선택과 사진 색상 매칭은 기존 요청 해석기·추천 엔진에 기준을 전달한다. 추천 이유, 실제 의류 교체, 저장은 같은 홈에서 진행한다. 홈의 상황 선택은 현재 코디 요청에 반영하고 MY의 기본 취향과 따로 관리한다. 공통 헤더의 검색 진입점을 걷어내고 하단 다섯 탭의 터치 영역과 라벨을 통일했다.

- 375×812, 390×844, 430×932에서 각각 격리된 모바일 브라우저로 첫 사진 등록, 자연어 추천, 서랍에서 셔츠로 교체, 저장, 저장 코디 다시 열기, 팔레트 색·배색 변경 후 결과 확인, 착장 기록 추가, MY 취향 변경 후 새로고침, 옷장 검색, 이전 메뉴 주소의 홈 연결을 확인했다.
- 첫 등록 버튼이 하단바 아래에 가려지는 문제를 수정한 뒤 세 크기에서 다시 등록했다. 별도 브라우저에서 사진의 대표색과 매칭한 보유 의류가 실제 추천에 포함되는 것도 확인했다.
- 비교 이미지는 첨부 원본에서 기기 상태바 아래 앱 영역을 잘라 390×940 실행 화면 옆에 같은 비율로 배치했다. 비교용 체험 옷장에서 시안과 같은 네 품목을 골랐다. 서울을 선택해 Open-Meteo의 현재 날씨 응답을 표시했다. 기기 위치 권한을 부여하거나 음성을 녹음하는 검사는 수행하지 않았다.
- 실제 알림 또는 트렌드 피드가 없는 자리는 현재 코디의 빠른 행동과 추천 이유에 사용했다. 광학 조작부의 형태와 빛은 기존 렌더러가 계산한다. 사용자 인터뷰와 실기기 검증은 별도다.

## 이전 IA 시안에서 수행한 검사

- 브라우저에서 일반 경로 36개가 각 화면과 5개 탭을 표시했다. 기본 주소에서 ‘색상별 코디’ 검색 → 팔레트 → 뒤로 가기와 검색어 복원, 빠른 옷장 → 스타일링 → 홈 전환을 확인했다.
- 샘플 21벌로 출근 코디를 요청해 5개 ID를 받았다. 셔츠를 니트로 교체했을 때 다른 네 ID는 유지됐다. 저장 후 기록에서 트렌치·니트가 포함된 5벌짜리 코디를 확인했다. 개인 옷장에는 테스트 의류를 넣지 않았다.
- 390×844에서 기본 제품 다섯 탭의 터치 높이는 46px이고 가로 넘침이 없었다. MY는 375px·430px에서도 확인했다. 다섯 화면 비교 이미지는 격리된 샘플 옷장, 메뉴 전후 이미지는 기본 제품 주소다.
- 프로덕션·디자인 스튜디오 빌드, 60개 주소의 소속·호환 규칙, 의류 배치 24가지 검사를 통과했다. 기존 전체 서비스 자동화는 이 환경에서 별도 Chrome 프로세스가 시작되지 않아 결과를 얻지 못했다. 위 브라우저 확인은 개발자 기능 검수이며 최종 사용자 테스트는 아직 진행하지 않았다.

[제품 개발 기준](https://app.notion.com/p/428aaf785efc81b2b7d3d4f34ede9e49) · [AI 에이전트 기준](https://app.notion.com/p/429aaf785efc815b8dcdca1464988b85)
