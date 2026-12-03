# BELLO Adaptive Interface 검수

여행, 공통 선택 도구, 전역 배경과 팔레트의 최신 구현 및 조작 결과는 [여행 스타일링 검수](review/travel/README.md)에 기록했다.

2026년 12월 2일 · 기존 BELLO React 앱 · Mac 로컬 실행

[개인 옷장](http://127.0.0.1:5188/#/closet) · [체험 옷장](http://127.0.0.1:5188/?agent-preview=sample#/closet) · [체험 MY](http://127.0.0.1:5188/?agent-preview=sample#/account) · [체험 여행](http://127.0.0.1:5188/?agent-preview=sample#/travel)

검수는 개인 옷장과 분리한 로컬 브라우저 저장소 및 체험 모드에서 진행했다. 사진에 보이는 샘플 옷은 해당 모드의 데이터다. 아래의 실착 횟수, 비용, 보유량, 비율은 실행 시 현재 옷장의 데이터로 계산한다.

## 화면별 변경과 증거

| 화면 | 달라진 조작 | 화면 비교 |
| --- | --- | --- |
| MY | 프로필 행에서 사진·이름·소개를 편집한다. 색과 스타일, 체형·핏, 기억 중 한 영역을 펼치면 다른 영역이 이동한다. 선호색은 명시한 색을 사용하고 실제 옷장 비율은 색상 분석에 표시한다. | [예전 MY](review/profile-touch-390.jpg) · [색](review/adaptive/after-account.jpg) · [스타일](review/adaptive/after-style.jpg) · [핏](review/adaptive/after-fit.jpg) |
| 내 옷장 | 전체 조망에서 보유량·대표색·실물 사진을 보고 카테고리를 누른다. 같은 옷을 두 열 갤러리와 확대 보기에서 이어 본다. 검색 필드 안에서 필터를 펼치고 적용한다. 사선으로 갈라지는 도구에 다섯 기능을 모았다. | [이전 옷장](review/adaptive/before-closet.jpg) · [지도](review/adaptive/after-map.jpg) · [갤러리](review/adaptive/after-closet.jpg) · [검색](review/adaptive/after-search.jpg) · [통합 도구](review/adaptive/after-tools.jpg) |
| 옷장 분석 | 7·30·90일 착장 기록으로 활용률을 계산한다. 최근·자주 기록한 옷, 기록 없는 옷, 가격과 기록이 모두 있는 옷의 착용당 비용에서 개별 옷을 열 수 있다. 색상 비율을 누르면 그 색의 옷을 볼 수 있다. | [이전 색상 분석](review/adaptive/before-color-analysis.jpg) · [색상 분포](review/adaptive/after-color-analysis.jpg) · [활용 분석](review/adaptive/after-analysis.jpg) |
| 직접 코디·홈 | 의류와 배경을 독립 레이어로 배치했다. 원본 실루엣과 종횡비에 따라 코디를 정렬하고 옷을 이동·교체·잠글 수 있다. 옷을 고르는 동안 작업 공간이 줄어든다. | [이전 직접 코디](review/adaptive/before-direct.jpg) · [현재 직접 코디](review/adaptive/after-direct.jpg) · [홈](review/adaptive/after-home.jpg) |
| 옷 등록 | 상단 도구는 제자리에 머문다. 하단 시트에서 촬영·앨범·구매 내역을 먼저 제시하고 직접 입력·상품 링크를 보조로 제공한다. 선택 후 같은 시트에서 사진과 정보를 편집한다. 프로필과 팔레트도 공통 시트를 쓴다. | [이전](review/adaptive/before-registration.jpg) · [등록 방법](review/adaptive/after-registration.jpg) · [사진 선택 후](review/adaptive/after-register-photo.jpg) |
| 기록·여행 | 같은 기록 화면의 세 번째 탭에서 여행지·출발일·종료일을 저장한다. 날짜와 낮·밤을 선택해 해당 코디와 실제 예보를 본다. 짐과 대화는 선택한 여행 안에서 펼친다. 캘린더의 여행 기간은 실착 색상 렌즈와 독립적으로 표시한다. | [이전](review/adaptive/before-travel.jpg) · [여행 등록](review/adaptive/after-trip-form.jpg) · [날씨·코디](review/adaptive/after-trip-tab.jpg) · [대화](review/adaptive/after-trip-chat.jpg) · [캘린더](review/adaptive/after-calendar-travel.jpg) |
| 구매 후보 | 사진·상품 링크·가격·메모를 별도 보관한다. 보유 의류를 비교하고 예상 코디를 열 수 있다. 구매 완료를 명시한 뒤 개인 옷장으로 등록한다. | [이전](review/adaptive/before-wishlist.jpg) · [후보 상세](review/adaptive/after-candidates.jpg) |
| 첫 실행 | 시작 화면의 BELLO 심볼에서 선택 입력으로 이어진다. 닉네임·사진·주로 입는 의류 유형·스타일·체형 정보를 저장하거나 건너뛸 수 있다. | [이전 진입 화면](review/adaptive/before-onboarding.jpg) · [시작](review/adaptive/after-onboarding.jpg) · [초기 정보](review/adaptive/after-onboarding-form.jpg) |

MY 비교의 이전 화면은 기존 모바일 검수 촬영본이다. 새로 추가한 개별 탭과 분석 화면은 해당 기능이 있던 이전 진입 화면을 비교 대상으로 사용했다. 사진을 정적으로 재구성하지 않고 실제 페이지에서 캡처했다.

[MY 조작 영상](review/adaptive/identity-interactions.mp4) · [옷장 조작 영상](review/adaptive/wardrobe-interactions.mp4) · [여행 날짜·코디 전환 영상](review/adaptive/travel-interactions.mp4)

## 적용한 재질과 동작

| 대상 | 제품 설정 |
| --- | --- |
| 브랜드 | 대문자 공통 워드마크, 굵기 720과 자간 −0.043em. Soft Optical 아이콘과 기존 3개 Dock 메뉴를 재사용한다. |
| 나의 색 | 서로 다른 폭과 높이, 부분 겹침, 약 600ms. 색 선택에 따라 주변 표면의 폭도 바뀐다. |
| 착장 달력 | 실제 착장 대표색을 30%로 표시한다. 선택 렌즈는 500ms, 방향 변형은 최대 1.18배다. |
| 하단 시트 | Frosted 불투명도 약 94%, 450ms. 하단을 기준으로 열리고 등록 방법이나 편집 상태에 맞춰 크기가 변한다. |
| Atmospheric Space | Aqua Architecture. 빛 80%, 깊이 75%, 반사 95%. 저장소에서 원본 장면 에셋을 식별할 수 없어 벽체와 바닥을 경량 벡터 곡면으로 구성했다. 반사는 건축 곡면에만 적용한다. 수면 패턴, 물결 애니메이션, 의류 착색은 사용하지 않는다. |
| BELLO 응답 | 기존 Living Pearl의 SVG 윤곽을 실제 처리 상태와 연결했다. 빛 95%, 움직임 65%. Soft Reveal은 20ms 간격, 1.5px에서 0으로, 550ms다. 스트리밍 중 수신한 텍스트는 즉시 추가한다. 과거 답변과 모션 감소 설정에서는 텍스트를 바로 읽을 수 있다. |

## 실제 조작 결과

- 375×812, 390×844, 430×932 CSS 픽셀로 실행했다. 기록의 세 탭이 한 줄에 배치되고 페이지에 가로 넘침이 없는지 확인했다. 직접 코디에서 옷 선택기를 열면 작업 공간 높이가 각각 422→276, 439→287, 485→317px로 변했다.
- 실제 옷장 도구를 누른 뒤 0.9초 동안 브라우저 프레임 간격을 측정했다. 각 폭에서 54개를 관측했다. 중앙값은 세 폭 모두 16.7ms, 95백분위는 375px에서 17.0ms, 390·430px에서 16.8ms였다. 가장 긴 간격은 각각 17.5, 17.2, 17.3ms였다. 이 수치는 Mac의 해당 구간에 한정된다.
- 523벌 검수용 옷장에서 갤러리는 처음 24개 타일을 렌더링했다. 한국어 검색으로 한 벌까지 좁히고 필터 적용·복귀를 확인했다.
- 390px에서 옷 등록 시트의 첫 화면과 구매 내역 단계의 높이는 각각 약 310px와 393px였다. 직접 입력 시 약 685px까지 확장됐다. 사진 선택 후 분류와 이름을 수정할 수 있었다. 구매 후보에서 등록한 셔츠는 옷장 상세에서 확인했고 동일 사진의 중복 등록을 확인했다.
- 빈 옷장에서도 도쿄 여행을 12월 5~8일로 저장했다. 캘린더에서 기간 안 날짜로 재진입하고 종료일을 7일로 줄였을 때 8일 표시가 사라졌다. 테스트 여행 삭제 후 나머지 표시도 사라졌다.
- 도쿄 체험 여행에서 12월 7일 밤에 “많이 걸을 거니까 편한 신발로 바꿔줘”를 전송했다. 옷장 규칙이 실제 체험 옷장의 오프화이트 스니커즈를 골랐고 코디와 대화 기록에 반영했다. 짐 준비 체크는 새로고침 후 유지됐다. 제외와 추가도 같은 여행 탭에서 조작했다.
- 제주·도쿄에 이어 등록 목록 밖의 Lisbon을 조회했다. 유럽과 미국의 동명 도시를 구분해 포르투갈 리스본을 골랐고, 12월 2일 당시 받은 응답은 최고 15°, 최저 10°, 체감 13°, 풍속 2.9m/s였다. 새로고침 후 여행 정보를 복원했다.
- 최종 빌드에서 여행의 사용자 말풍선은 짙은 글자로, 첨부 아이콘은 밝은 색으로 렌더링됐다. 검은 Composer 안쪽의 흰색 폼 배경도 제거했다.
- TypeScript 검사와 제품 빌드 통과. 24개 의류 배치 조합에서 경계와 위치 잠금을 확인했다. 제품 캘린더 31일 렌더링과 63개 내비게이션 식별자, 19개 이전 경로의 연결을 확인했다. 기기 모델 엔드포인트에서 한국어 부분 문자열과 완료 이벤트 수신도 별도로 확인했다.

## 주요 변경 파일

| 영역 | 소스 |
| --- | --- |
| MY·브랜드 | `Settings.tsx`, `ui/BrandWordmark.tsx`, `presentation.tsx`, `ui/ContinuousColorLens.tsx`, `ui/continuousLens.css`, `ui/adaptive.css` |
| 옷장·분석 | `Closet.tsx`, `ui/LivingWardrobe.tsx`, `ui/WardrobeTools.tsx`, `WardrobeAnalysis.tsx` |
| 코디·재질 | `OutfitCanvas.tsx`, `outfitLayout.ts`, `SpaceHome.tsx`, `spaceEngine.ts`, `ui/AtmosphericSpace.tsx` |
| 시트·등록 | `RegistrationSheet.tsx`, `ui/choices.tsx`, `ui/sheetMorph.ts`, `ui/registration.css`, `main.tsx` |
| 여행·기록 | `TripWorkspace.tsx`, `journeys.ts`, `tripWeather.ts`, `LookDiary.tsx`, `routes.ts`, `ui/Calendar.tsx`, `ui/travel.css`, `ui/focused.css`, `scripts/calendar-state-check.mjs` |
| 구매 후보·시작 | `PurchaseCandidates.tsx`, `Onboarding.tsx`, `storage.ts`, `agent/AgentBrief.tsx` |
| 응답·입력 | `ui/SignatureResponse.tsx`, `ui/signature.css`, `ui/livingMaterial.ts`, `agent/OutfitMessage.tsx`, `agent/Conversation.tsx`, `agent/Composer.tsx`, `agent/useVoiceInput.ts`, `agent/modelRouter.ts`, `server/local-intent.mjs`, `native/StylingIntent.swift` |

## 연동 및 검수 범위

날씨는 선택한 도시의 현지 시간대를 기준으로 집계한다. 낮과 밤은 해당 날짜의 주간·야간 예보 시각 중 각각 14시와 21시에 가장 가까운 값을 쓴다. 예보가 없는 날짜는 대기로 표시한다. 과거 기후 통계는 데이터 계약까지만 마련했다.

코디 변경은 보유 의류 ID와 추천 규칙으로 검증한다. 이 Mac에서 기기 언어 모델의 스트리밍은 확인했으며 여행 응답에는 실제 사용한 출처를 표시한다. 자유형 여행 에이전트와 AI 구매 적합도 분석은 미연결이다. 가상 피팅은 이번 범위에서 보류했다. 추가 유료 API는 사용하지 않았다.

Mac 인앱 브라우저의 축소 화면으로 기능과 레이아웃을 검수했다. 실물 iOS·Android의 한국어 조합 키보드, 카메라·마이크 권한, 저사양 기기의 장시간 프레임 성능은 별도 기기 검수가 필요하다.
