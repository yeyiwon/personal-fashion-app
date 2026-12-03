# BELLO 홈과 컬러 스타일링 구현 검수

2026년 12월 1일 · `design/restart-home` · 로컬 포트 5188

## 현재 제품

홈은 코디와 한 줄 입력에 집중하고, 하단 Dock 오른쪽의 대표색 버튼으로 팔레트를 연다. 팔레트와 대화창은 독립된 작업 공간으로 표시한다. 제품은 OS 설정과 관계없이 Clear Glass 라이트 재질을 사용한다. Smoke Glass 원본은 보존했다.

- [홈](review/focused-home-390.jpg) · [팔레트](review/focused-palette-390.jpg) · [대화](review/focused-conversation-390.jpg) · [저장한 코디](review/focused-saved-390.jpg)
- [세 가지 안료 재질 비교](review/pigment-finishes-editor.jpg) · [옷장 색상 분석](review/wardrobe-pigments-390.jpg)
- [옷장 내 등록 시트와 분석 결과](review/garment-registration-390.jpg) · [가방 보정 전후, 화이트·그레이·블랙 배경](review/bag-matte-comparison.png)

375×812, 390×844, 430×932에서 각각 가방·재킷·셔츠를 앨범에서 불러와 이름과 분류를 확인하고 저장했다. 세 크기 모두 가로 넘침은 0px였다. 등록 중 Dock은 숨겨지고 옷장으로 돌아오면 복원된다. 실제 가방의 원본 재처리와 대표색 수정 후 원본 비교도 확인했다. 제품 빌드와 디자인 에디터 빌드, 61개 경로와 21개 별칭 검사를 통과했다.

사진은 이 기기의 Apple Vision 마스크와 알파 보정으로 처리하며 원본과 분리 PNG를 별도로 보관한다. 이 환경에는 BiRefNet 가중치가 없었다. 바코드·태그는 미지원으로 표시한다. 크기별 검수는 Mac의 모바일 브라우저 뷰포트에서 진행했다.

## 이전 승인 시점의 구현과 측정

홈은 승인 시안 3의 의류 배치와 입력부에 시안 1의 팔레트 미리보기를 결합했다. 컬러 스타일링은 시안 2의 물감 화면, 코디 미리보기, 실제 옷에 적용하는 조작을 구현했다. 캡처의 옷과 색은 체험 옷장에서 선택한 결과다.

| 적용 범위 | 주요 변경 파일 | 동작 |
| --- | --- | --- |
| 홈과 코디 배치 | `SpaceHome.tsx`, `spaceEngine.ts`, `outfitLayout.ts`, `HomeWeather.tsx` | 헤더와 하단 영역을 측정해 옷을 배치한다. 코디를 누르면 해당 옷의 교체와 고정을 선택한다. |
| AI 요청 | `agent/AgentBrief.tsx`, `agent/outfitAgent.ts` | 자연어 요청을 옷장 검색과 추천 엔진으로 전달한다. 밝게 변경, 특정 옷 유지, 가방 교체, 날짜 이름으로 저장을 현재 코디에서 처리한다. 사진 요청은 사진에서 추출한 색상을 사용한다. |
| 팔레트 | `ColorWorkbench.tsx`, `ui/Pigment.tsx`, `ui/pigment/`, `fashionColors.ts`, `LookThumbnail.tsx` | 원본 붓질에서 추출한 마스크와 명암 텍스처를 실제 색상값에 입힌다. 고정한 옷을 포함해 옷장에서 가장 가까운 조합을 고른다. |
| 공통 UI | `ui/controls.tsx`, `ui/choices.tsx`, `ui/SearchField.tsx`, `ui/Calendar.tsx`, `ui/system.css`, `ui/fashionWorkspace.css`, `NavigationRail.tsx`, `main.tsx` | 옷장·홈·기록의 세 탭, 상단 프로필, 검색과 선택, 키보드 초점, 입력부와 하단바 간격을 공유한다. |
| 기록·MY·등록과 편집기 | `LookDiary.tsx`, `Settings.tsx`, `GarmentForm.tsx`, `WardrobeGrid.tsx`, `design/DesignStudio.tsx`, `design/Preview.tsx`, `design/tokens.ts` | 기존 화면에 공통 조작부를 연결했다. 팔레트 재질 조절은 디자인 에디터에서 제공한다. 개발용 검사기 일부에는 기본 셀렉트가 남아 있다. |

## 시각 비교

- [홈 시안 3·1과 실제 홈](review/approved-home-comparison.jpg)
- [팔레트 시안 2와 실제 팔레트](review/approved-palette-comparison.jpg)
- [홈 수정 전후](review/approved-home-progress.jpg) · [달력 수정 전후](review/components-calendar-comparison.jpg)
- [390×844 실제 브라우저 조작 영상, 8.6초](review/approved-styling-interactions.mp4)

비교판의 각 열은 390×844다. 승인 이미지의 원래 비율을 유지해 남는 공간은 여백으로 두었다. 모바일 홈에서는 날짜와 날씨를 한 줄로 줄여 코디 공간을 확보했다. 팔레트의 기준색과 배색 방식은 두 선택기에 담았고 조화도 슬라이더는 제거했다. 실제 보유 의류에 따라 시안과 실루엣, 색 수, 겹침이 달라진다.

## 실제 검수

| Mac 인앱 브라우저 뷰포트 | 홈 하단 조작부와 내비게이션 간격 | 팔레트 적용 버튼 아래로 남는 작업 공간 | 가로 넘침 |
| --- | --- | --- | --- |
| 375×812 | 18px | 23px | 0px |
| 390×844 | 18px | 46px | 0px |
| 430×932 | 18px | 113px | 0px |

체험 옷장에서 출근 코디 요청, 밝은 옷으로 변경, 재킷 유지, 가방 교체와 다음 날 코디 저장을 실행했다. 저장한 코디와 실제 착장 기록은 따로 유지된다. 팔레트에서 기준색 선택 후 선택기가 닫히고, 배색을 바꾸면 안료 색·후보 의류·코디 미리보기가 갱신되는 것을 확인했다. 옷장 검색, 기록 탭 이동, 현재 코디의 피팅 화면 전달도 확인했다.

제품과 디자인 에디터 빌드 및 내비게이션 검사(61개 식별자, 21개 별칭)를 통과했다. 체험 옷장 회귀 검사에서 8개 배색의 추천 색이 모두 달랐고, 고정 의류를 포함한 결과는 4가지 실제 코디로 모였다. 옷이 없는 경우, 고정과 해제 조건, 지정한 재킷이 없는 경우, 실버·민트·밝은 라벤더 색 이름도 확인했다.

날씨 화면은 설정된 서울의 실측 응답으로 확인했다. 실물 스마트폰의 GPS 권한, 음성 인식, 소프트 키보드와 노치, 기기별 프레임 성능과 사용자 테스트는 미검증이다. 가상 피팅 검수는 현재 코디 전달까지이며 기존 피팅 엔진의 착용 이미지 생성은 미연결이다.
