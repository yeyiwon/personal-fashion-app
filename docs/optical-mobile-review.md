# BELLO 모바일 사용성 검수

작업 브랜치는 `design/restart-home`, 기준은 `a879f29`다. 앱은 `npm run dev:local`로 실행한다. 같은 주소에서 `#/home`은 제품, `#/design-studio`는 개발용 편집기를 연다. 검수용 단일 HTML은 `node scripts/portable-preview.mjs app BELLO-Optical.html` 또는 `node scripts/portable-preview.mjs studio BELLO-Design-Editor.html`로 만든다. 두 파일 모두 프로젝트의 실제 사진 48개와 글꼴을 포함한다.

![동일한 샘플 착장의 기존 홈과 현재 홈](review/optical-comparison.jpg)

## 변경 파일

| 영역 | 파일 | 달라진 동작 |
| --- | --- | --- |
| 홈과 공통 탐색 | SpaceHome.tsx, spaceEngine.ts, spaceHud.ts, spaceLiquid.ts, optical.css, main.tsx, routes.ts, Home.tsx, index.html, presentation.tsx | 홈에 옷 인식·등록, AI 스타일리스트, 직접 코디, 전체 메뉴가 보인다. 날짜로 착용 기록을 연다. 유리는 선택한 옷의 색을 반영하고 서랍의 옷걸이와 저장 표시가 반응한다. 상세 화면은 로고와 조작부를 정렬하고 하단 다섯 아이콘에 접근성 이름을 제공한다. 기존 공간형 옷장과 활용도 주소는 옷장과 착용 기록으로 연결된다. |
| 실제 옷과 쇼핑 | Closet.tsx, WardrobeGrid.tsx, PurchaseIntake.tsx, GarmentForm.tsx, Settings.tsx, Atelier.tsx, retail.ts | 구매 내역은 옷장 상단에서 연다. 사진 등록, 옷 검색, 사진 기반 취향 선택, 구매 내역 등록, 관심 상품 저장을 정리했다. 가상 피팅은 전신 사진과 옷을 선택해 준비물을 보관하는 흐름이다. |
| 스타일리스트와 기록 | Looks.tsx, LookDiary.tsx, stylistActions.ts, featureStatus.ts | 보유한 옷으로 꾸민 착장을 먼저 보여준다. 달력은 입은 날에 기록한 조합과 그날 별도로 저장한 코디를 구분한다. 사용 가능한 기기 모델이 있으면 등록할 옷의 분류를 제안한다. |
| 여행과 예보 | LookDiary.tsx, forecast.ts, api/weather.js, destinations.json, stylistActions.ts | 7개 국가의 도시 10곳과 직접 입력을 지원한다. 여행지 시간대별 최저·최고 예보와 날짜별 착장을 연결한다. AI가 있는 기기에서는 기존 코디 후보를 재선택하고, 그 밖의 경우에는 옷장 규칙으로 구성한다. |
| 편집·패키징 | design/DesignStudio.tsx, design/runtime.ts, design/tokens.ts, scripts/portable-preview.mjs | 실제 하단 아이콘·표시와 광학 파라미터를 편집하고 제품·에디터를 각각 단일 파일로 내보낸다. |

## 이번 버전에서 확인한 동작

- 제품 및 스튜디오의 타입 검사와 프로덕션 빌드 통과. 단일 파일 제품의 옷장 이미지 21장이 모두 내장 데이터로 로드됐다. 편집기의 실제 옷장 프레임에서 헤더 높이가 54px에서 55px로 바뀌는 것을 측정하고 실행 취소를 조작했다.
- 375×667, 390×844, 430×932에서 홈·등록·스타일리스트·옷장·구매 내역·직접 코디·착용 기록·여행·피팅·쇼핑·취향 11개 화면의 문서와 본문 가로 넘침이 없었다.
- 브라우저에서 실제 테스트 사진 두 장을 등록하고 직접 코디로 저장했다. 달력의 저장일을 선택해 두 의류 사진과 저장한 이름이 함께 표시되는 것을 확인했다. 홈 날짜 버튼, 달 이동, 옷장→구매 내역, 스타일리스트의 출근 질문, 피팅 옷 선택을 조작했다.
- 390px에서 샘플 트렌치의 안정된 표시 폭은 서랍을 열고 닫았을 때 각각 291px였다. 서랍과 메뉴가 변형되는 과정을 연속 브라우저 캡처로 기록했다. [동작 영상](review/optical-motion.mp4)
- 샘플 옷장에서 도쿄 3일 여행을 구성하고 날짜별 조합과 체크 목록을 확인했다. 예보 연결 실패 시 수동 날씨로 계속 진행했다. 별도 모의 응답으로 여행지 날짜 경계, 72시간 예보, AI 결과 범위 검증, 쇼핑 미연동·상품 응답 처리를 확인했다.

[스타일리스트](review/optical-stylist.jpg) · [착용 달력](review/optical-calendar.jpg) · [열린 서랍](review/optical-drawer.jpg) · [피팅 준비](review/optical-fitting.jpg)

## 미검증과 연결 상태

이번 검수에서는 실물 iPhone의 카메라 촬영·터치감·지속 성능, 실제 기기 AI의 의류 분류 정확도, 여행 날씨 제공처의 실시간 응답, 외부 쇼핑 실상품 수신을 확인하지 못했다. 실제 착용 이미지 생성은 제공자 미연동 상태이며 UI에 표시했다. 별도 Chrome 프로세스 시작이 제한돼 기존 Playwright 전체 회귀 스크립트는 이번 환경에서 끝까지 실행하지 못했다. 위 브라우저 동작은 실제 앱의 화면에서 별도로 조작해 확인한 범위다. 배포 서버에서 사용하는 데이터나 API 키는 변경하지 않았다.
