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
