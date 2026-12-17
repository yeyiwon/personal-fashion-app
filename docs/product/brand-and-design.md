# BELLO · 브랜드, 디자인, UX 기준

현행 승인 기준이다 (2026-12-05 정리). 이전 문서의 Aqua·Soft Aqua Diffusion·Matte Aqua 전송 버튼·구매/직접 등록 메뉴·세로 저장 스택은 과거 기준이며 대체되었다. 수치는 그대로 CSS에 옮기는 값이 아니라 승인 시안과 실제 화면을 비교하는 상대 기준이다.

## 1. 브랜드 아이덴티티

- 승인된 소문자 **bello** 워드마크와 **안경+미소** 심볼을 유지한다. 새 로고를 만들지 않는다.
- 제작 철학 Recomposable Identity: 성냥개비 퍼즐처럼 기하 요소를 분해·이동·회전·재조합한다.
- 보존할 모션: 시작 화면의 분해·재조합 시그니처(2.4초), 안경이 스윽 움직인 뒤 씨익 웃는 Living Signature, 간헐적 대기 움직임, 실제 AI 상태에만 반응하는 절제된 반응.
- 안경테는 검정. 진주색으로 바꾸지 않는다. 렌즈는 불투명하게 채우지 않고 내부에 투명한 광학 반사만 둔다.
- 일반 로딩은 기존 원형 Spinner(`ui/Spinner.tsx`).

| 원본·구현 | 위치 |
| --- | --- |
| 승인 SVG·아이콘 | `public/brand/` (`wordmark.svg`, `playful.svg`, `icon-*.png`) |
| v28 원본 패키지 | `docs/qa/spatial-product/brand/BELLO-brand-v28.zip` (STEP 03.5: `BELLO-brand-step035.zip`) |
| 심볼·워드마크 컴포넌트 | `ui/BelloSymbol.tsx`, `ui/BrandWordmark.tsx`, `ui/brand/`, `ui/brand.css` |
| 시그니처·Living Signature | `ui/BelloMotion.tsx`, `ui/LivingSignature.tsx`, `ui/SignatureResponse.tsx`, `ui/signature.css`, `ui/welcome.css` |
| 승인 기록 | `docs/qa/spatial-product/README.md` "승인 원본 적용 후속 · 워드마크와 시그니처", Notion "02 · 브랜드 · 로고 기원" |

## 2. 아트 디렉션 · Iridescent Monochrome

| 이름 | 값 |
| --- | --- |
| Pearl | `#FAFAF8` |
| Opal | `#E1DFE6` |
| Silver | `#BFC5D0` |
| Iris | `#DCD1DF` |
| Ink | `#242628` |

- 브랜드는 특정 색보다 빛·재질·깊이·움직임으로 표현한다. Aqua를 주요 브랜드 색으로 다시 쓰지 않는다.
- Optical Hybrid 상대 기준: Shine 38 · Refraction 60 · Elasticity 40 · Contextual Light 35.
- Soft Opal 전송 버튼: Contrast 13% · Shine 22%.

## 3. Spatial Rendering

스마트폰이라는 창으로 개인 디지털 패션 공간을 들여다보는 느낌. 레이어 역할을 구분한다: **Atmosphere · Information · Content · Floating · Focus**.

공간감은 배경 사진이나 장식 3D 오브젝트가 아니라 실제 의류의 깊이, 표면의 광학 두께, 빛 반사, 조작부의 부유감, 연속 인터랙션으로 만든다. 회색 그라디언트+반투명만으로 완성으로 보지 않는다. SVG Mask·셰이더·GPU 렌더링은 품질과 모바일 성능이 확인될 때만 쓰고, 효과 자체를 위해 무거운 엔진을 추가하지 않는다.

## 4. 전역 UI 품질 기준

모든 화면에서 검수: 일관된 좌우 여백, 수직·수평 정렬, 프레임과 입력창 경계 일치, 아이콘 중심축과 텍스트 기준선, 같은 역할 컴포넌트의 같은 크기, 명확한 활성/비활성, 44px 이상 터치 영역, 타이포그래피, 자연스러운 모션, 가독성.

- 지양: 불필요한 밑줄·반복 구분선·장식 화살표·검은 입력 테두리·과한 그림자. 필요한 Optical Frame과 미세한 광학 경계는 남긴다.
- 키보드 접근성과 `focus-visible`을 유지한다. 기본 브라우저 입력·선택 컨트롤을 그대로 노출하지 않는다.
- 모핑은 같은 표면이 이동·변형하는 방식이다. 단순 fade나 컴포넌트 교체가 아니다. 정적인 순간은 절제, 조작 반응은 정교하게.
- 모션 토큰은 `ui/brand.css`(`--motion-press/state/reveal/release/space/exit/settle/stagger`, `--recede`)와 `ui/motionTokens.ts`(같은 값, `SPRINGS`·`DISMISS`·`STAGGER`) 두 곳에만 둔다. 작은 상태 변화는 튀지 않고, 손으로 놓은 물체만 스프링으로 자리 잡는다. 들어오는 것보다 나가는 것이 짧다.
- 겹치는 사진(코디 캔버스)은 물러날 때 투명해지지 않는다. 채도·대비만 낮춘다(`--recede`).
- 바뀐 것만 움직인다: 교체·추가된 옷만 순서대로 들어오고 그대로인 것은 제자리에 둔다. `prefers-reduced-motion`에서는 모두 정지.

## 5. 공통 디자인·모션 컴포넌트 위치

새로 만들기 전에 아래를 재사용한다. 이름은 디자인 용어이고, 일부는 단일 컴포넌트가 아니라 공통 CSS 계층이다.

| 디자인 용어 | 구현 위치 |
| --- | --- |
| Optical Surface / Input / Frame | `ui/appSurface.css`, `ui/fieldMaterial.css`, `ui/livingMaterial.ts`, `ui/materialTheme.ts`, `ui/system.css` |
| Adaptive Dock | `.dock` 계층 (`ui/appSurface.css`, `ui/reactive.css`), 셸 `main.tsx`, `navigation.css` |
| Optical Pocket | `.pocket-*` (`ui/adaptive.css`, `ui/appSurface.css`), `ui/WardrobeTools.tsx` |
| Elastic Search / Expansion | `.elastic-*` (`ui/adaptive.css`, `ui/wardrobeSpace.css`), `ui/SearchField.tsx`, `ui/PlaceSearch.tsx` |
| Contextual Floating Tools | `ui/GarmentTools.tsx`, `ui/GarmentActions.tsx`, `ui/OutfitTools.tsx` |
| Magnetic Canvas | `OutfitCanvas.tsx`, `outfitLayout.ts`, `ui/stylingDock.css` |
| Adaptive Wardrobe Dock | `ui/StylingDock.tsx` |
| Spatial Carousel (저장 코디) | `ui/RecordStack.tsx`, `ui/recordStack.css` |
| Shared Element Transition | Motion `layoutId` (`ui/RecordStack.tsx`, `ui/LivingWardrobe.tsx`, `OutfitCanvas.tsx`), `ui/garmentTransition.ts` |
| Soft Elastic / 공통 스프링 | `ui/controls.tsx` (`interactionSpring`), `ui/sheetMorph.ts` |
| Segmented 모핑 탭 | `ui/MorphingSegmentedControl.tsx` |
| Bottom Sheet·Swipe-to-dismiss | `ui/choices.tsx`, `ui/useSwipeDismiss.ts` |
| Frosted Focus Chat | `agent/FocusChat.tsx`, `agent/Conversation.tsx`, `agent/chatMessages.css` |
| Unified Composer·추천 질문 | `agent/Composer.tsx`, `agent/useComposerDraft.ts`, `agent/ChatSuggestions.tsx`, `agent/contextualSuggestions.ts` |
| 옷장 공간 | `ui/LivingWardrobe.tsx`, `ui/wardrobeSpace.css` |
| 여행 | `TripWorkspace.tsx`, `ui/TripWeatherSlider.tsx`, `ui/DateRangePicker.tsx`, `ui/travel.css` |

## 6. 확정 UX 결정

- 전역 탭은 **내 옷 · bello · 기록** 세 개. 최상위 탭에 뒤로가기를 두지 않는다. MY는 프로필 진입점으로 연다.
- 기록 탭은 캘린더 · 저장한 코디 · 여행.
- 의류 등록은 **사진**과 **상품 링크** 두 가지. 직접 등록·독립 구매 내역 메뉴를 되살리지 않는다. 검색 실패 시 실제 촬영 사진으로 등록하는 대안은 유지한다.
- 내 옷장: 단일 Optical Frame + Semantic Zoom.
- 저장 코디: 가로 Spatial Carousel (중앙 코디와 양옆 후보). 전체 보기와 스택 보기는 같은 카드가 펼쳐지고 모이는 연속 전환. 카드 안 코디는 전체 의류 구성 기준으로 정확히 중앙 정렬.
- 직접 코디: Magnetic Canvas. 내 옷·위시리스트·임시 상품을 함께 조합.
- 홈·직접 코디·AI 채팅은 같은 코디 상태를 공유한다.

## 7. 채팅·개인화 UX

- 사용자 메시지는 오른쪽 Soft Opal 표면, bello 답변은 왼쪽 작은 심볼과 본문. 즉시 구분되어야 한다.
- 추천 질문은 Composer 위 오른쪽에 상황별 2~3개. 누르면 바로 전송한다. 조작 가능함이 분명한 미세 Optical Surface, 넉넉한 터치 영역. 장식 화살표·불필요한 아이콘은 없다. 사진·상품이 필요한 질문은 실제 첨부 흐름으로 연결.
- 채팅과 Bottom Sheet는 아래로 쓸어 닫고, 시트는 바깥 터치로도 닫힌다. 입력값·대화·선택 상태를 보존한다.
- Composer는 홈, 직접 코디, 여행 코디 편집, 채팅에만 표시한다. 캘린더·저장 코디 목록·옷장·여행 목록·MY에는 상시 표시하지 않는다.

## 8. 회귀 주의 목록

과거에 고친 문제다. 수정할 때마다 확인한다: 오른쪽 흰 빈 공간 · 모바일 가로 넘침 · 채팅 Swipe-to-dismiss 누락 · Bottom Sheet 닫기 실패 · 탭 모핑 누락 · 입력창 검은 테두리 · Composer 위치 변화 · 의류 중앙 정렬 오류 · MY 확장 모션과 과한 빈 공간 · 여행지 자동완성 지연(한글 IME 포함) · 날씨 UI 깨짐 · 추천 질문과 일반 메시지 혼동.

검수 너비: 375 · 390 · 430 · 데스크톱. 실제 iPhone Safari 결과는 에뮬레이션과 따로 기록한다. 키보드, 한국어 IME, safe-area, 터치 제스처, 스크롤 충돌을 본다.
