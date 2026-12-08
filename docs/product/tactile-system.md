# STEP 08 — Tactile Experience & Haptic Engineering

브랜치 `feature/tactile-haptics` (STEP 07 `feature/composable-workspace` 위). 운영 미반영.

## 1. 감사 (Phase A)

| 항목 | 이전 상태 | 문제 |
|---|---|---|
| `haptic()` (`presentation.tsx`) | `webkit.messageHandlers.wardrobeHaptic`만 호출. 이 핸들러를 등록한 네이티브 셸이 없음 | PWA·Capacitor PoC 어디서도 실제 진동 없음 |
| `main.tsx go()` | 모든 화면 이동마다 `selection` | 다음 화면을 그린 뒤 호출(4배 제한에서 탭 후 약 350ms), 프로그램 이동·뒤로 가기에도 울림. "메뉴·이동은 진동 없음" 원칙과 충돌 |
| `HomeCommandsView` | 메뉴 열기에 `selection` | 일반 메뉴 진동 |
| `Button` | 모든 역할이 `whileTap scale .97` 하나 | 재질 역할 구분 없음 |
| 코디 캔버스 고정·드래그·교체·저장·삭제 | 햅틱 없음 | — |
| `poc/native-capacitor` | `@capacitor/core`·`ios`만, `@capacitor/haptics` 없음 | 네이티브 햅틱 경로 없음 |

## 2. 구현

**Semantic Haptic Adapter** `ui/haptics.ts` — 호출부는 의미만 말한다: `selection · lightImpact · snap · commit · success · warning · error`.

- 백엔드 우선순위: Capacitor Haptics(네이티브 셸에 플러그인이 있을 때) → 기존 WKWebView 브리지 → `navigator.vibrate`(Android) → iOS Safari `<input type=checkbox switch>` 토글(단일 틱만) → 없음(화면 반응만).
- 접기: 어떤 이벤트든 45ms 안에 두 번 없음, 같은 이벤트는 110ms 창 안의 요청이 창을 연장(드래그 중 프레임마다 호출해도 1회).
- 사용자 끄기: MY › 연결 서비스 및 권한 › 진동 피드백(`localStorage bello.haptics`). 현재 기기의 백엔드를 그대로 설명한다(지원 안 하면 "화면 반응으로만").
- 소리 없음(기본값 유지).

**의미 연결**

| 행동 | 이벤트 | 시점 |
|---|---|---|
| Dock 탭(다른 탭) | selection | 탭 핸들러 안(렌즈 이동 시작과 같은 순간). 현재 탭·뒤로 가기는 없음 |
| 옷 고정 / 해제 | commit / selection | 핀 아이콘이 내려앉는 순간 |
| 부분 교체 확정 | selection | 확정 직후 |
| 캔버스 드래그 시작 | lightImpact | 4px 이동을 넘긴 순간 1회, 이동 중 없음 |
| 중앙 정렬 스냅 | snap | 놓는 순간 중앙에 붙었을 때만 |
| 코디에서 옷 빼기(제거) | lightImpact | — |
| 저장한 코디 삭제 | warning | 삭제가 끝난 뒤 |
| 코디 저장 | success | `saveLook`이 성공한 뒤에만 |
| 저장 실패 | error | catch |
| 옷장 담기(STEP 07) | selection / 6벌 초과 warning | 탭 |
| 홈 명령 드래그 시작 | lightImpact | |
| 메뉴 열기, 일반 탭, AI 응답 | 없음 | AI 상태는 시각(Intelligence Atmosphere)만 |

**Optical Press** `ui/tactileMaterial.css` + `controls.tsx`

- Clear Optical(Dock·의류 도구·대화 입구): 누름 75ms 동안 scale .985로 손가락 쪽 축소·그림자 낮춤, 놓을 때 160ms에 약 1% 되튐 곡선.
- Soft Opal(Composer·Pocket): 큰 면은 줄이지 않고 .5px 가라앉음 + 터치 빛.
- Ink(primary 버튼): scale .988 + 1px 눌림 + 안쪽 그림자 깊어짐. secondary .985. 아이콘 버튼은 기존 .97 유지.
- Active Lens / Living Iconography: 고정 핀만 한 번 내려앉는 애니메이션(260ms). 반복·해제 애니메이션 없음.
- 누르고 있는 동안 터치 빛이 손가락을 따라감(rAF 1회/프레임, 위치 변수만 변경).
- `prefers-reduced-motion`: 축소·이동·핀 애니메이션 없음. 햅틱은 유지(끄기는 사용자 설정).
- Framer spring(누름): stiffness 560, damping 38, mass .8.

**비교 모드** `?tactile=a` STEP 07 그대로 · `b` 새 시각 반응만 · `c` 시각+햅틱(기본). 세션에 유지.

## 3. 측정 (headless Chrome, 390×844, iPhone 아님)

터치 이벤트 → 계산된 스타일이 처음 바뀐 프레임까지(ms, 중앙값):

| 모드 | Dock 1x | Dock 4x | Composer 1x | 의류 도구 1x |
|---|---|---|---|---|
| a | 18 | 33 | 39 | 46 |
| b | 22 | 17 | 33 | 52 |
| c | 22 | 26 | 40 | 40 |

세 모드 차이는 1~2프레임 범위의 잡음. 새 누름 표현이 반응을 늦추지 않았다.

햅틱 API 호출 시점(c, 녹화용 가짜 Capacitor 플러그인, pointerdown 기준): Dock 9ms(4x 43ms), 고정 7ms(4x 28ms), 해제 10ms, 교체 6ms, 드래그 시작 86ms(4px 임계 통과 시점), 드래그 40프레임 동안 호출 1회. a·b 모드 호출 0회.

이전 `go()` 햅틱은 4x에서 탭 후 351ms에 호출됐다(제거).

`scripts/haptics-check.mjs`: 백엔드 순서, 접기, 프레임마다 호출 1회로, 끄기, 비교 모드, 폴백 검증(npm test 포함).

## 4. 네이티브 비교와 결정

| 방식 | 장점 | 한계 | 판단 |
|---|---|---|---|
| Capacitor Haptics (`@capacitor/haptics`) | UIImpact/UINotification/UISelectionFeedbackGenerator 직접 매핑, 기존 Capacitor 셸에 맞음, 무료 | 셸에 플러그인 설치·`cap sync`·실기기 빌드 필요 | **채택 경로**. 어댑터는 이미 대응. PoC 브랜치에 설치는 다음 단계(사용자 Mac·Xcode 필요) |
| UIFeedbackGenerator 직접 (Swift 브리지) | `prepare()`로 지연 감소 가능 | 커스텀 브리지 유지비 | 필요 시 BelloNativePlugin에 `prepare` 추가 |
| Core Haptics | 패턴·강도 정밀 | 과함, 배터리·복잡도 | 보류 |
| SwiftUI `sensoryFeedback` | 선언형 | 웹 화면을 SwiftUI로 다시 써야 함 | 미채택(지시: SwiftUI 재작성 금지) |
| iOS Safari switch 트릭 | PWA에서 유일한 경로 | 비공식, 사용자 제스처 안에서만, 단일 틱, iOS 26.5에서 다시 막혔다는 보고 | best-effort 폴백. 신뢰하지 않음 |
| `navigator.vibrate` | Android 표준 | iOS 미지원 | Android 폴백 |

## 5. 미검증 (완료 아님)

- **실제 진동**: 어떤 기기에서도 확인하지 않았다. 위 수치는 API 호출 시점이지 진동 시점이 아니다.
- iPhone Safari switch 폴백의 실제 동작(iOS 버전별).
- Capacitor 셸 + `@capacitor/haptics` 실기기 빌드.
- 누름 곡선·되튐·강도의 손끝 느낌(실기기에서 조정 필요한 시작값).
- 실기기 터치→화면 지연(120Hz ProMotion 포함).

## 6. 알려진 기존 문제 (STEP 08이 만든 것 아님, STEP 07 브랜치에서도 같음)

- 직접 코디에서 옷을 누르면 하단 `canvas-context`(작게·크게·회전·맨 앞으로) 패널이 기본 표 형태로 보이고, "옷장에서 고르기" 손잡이가 Composer 뒤에 겹친다.
