# Native Intelligence & Liquid Glass PoC (`poc/native-capacitor`)

기존 React 웹앱을 그대로 두고, Capacitor iOS 셸과 Swift 브리지로 Apple 기기 기능을 쓸 수 있는지 확인하는 최소 실험이다. **운영(`main`)에 병합하지 않는다.** 실기기에서 성능과 사용성이 확인될 때까지 별도 브랜치로만 유지한다.

## 범위와 원칙

- 웹앱 화면은 SwiftUI로 다시 쓰지 않는다. 네이티브 요소는 유리 컨트롤 하나뿐이다.
- 웹 영향 없음: PoC 코드는 `window.Capacitor`가 있는 iOS 셸에서만 동적으로 불러온다. 웹 빌드에서 PoC 청크 요청 0건, 버튼 0개, 콘솔 오류 0건을 확인했다.
- 모델이 옷장 데이터에 닿는 길은 `wardrobeQuery` 이벤트 하나이고, React가 기존 저장소(`storage.listGarments`)에서 읽기 전용으로 답한다. 저장·삭제 메서드는 없다.
- Capacitor 8 사용: Capacitor 9.1.0 CLI는 Node 24 이상을 요구하는데 이 프로젝트와 Vercel은 Node 22다. 런타임을 바꾸지 않기 위해 8을 쓴다.

## 구성

| 파일 | 내용 |
| --- | --- |
| `capacitor.config.json` | appId `com.yeyiwon.bello.poc`, webDir `dist` |
| `ios/` | `npx cap add ios`(SPM) 생성 프로젝트. 배포 대상 iOS 15, iOS 26 기능은 `#available`로 분기 |
| `ios/App/App/BelloViewController.swift` | 앱 내부 플러그인 등록(`Main.storyboard`가 이 클래스를 사용) |
| `ios/App/App/BelloNativePlugin.swift` | `status`(Foundation Models 가용성·지원 언어·한국어·유리 지원), `structured`(`@Generable` 응답), `toolDemo`(`Tool` 프로토콜 → React에 옷장 질의), `analyzeImage`(Vision 분류·전경 분리·한/영 OCR), 유리 컨트롤 표시·상태·숨김 |
| `ios/App/App/GlassToolbar.swift` | `GlassEffectContainer` + `glassEffect(.regular.interactive())` + `glassEffectID` 모핑: 고정 구슬을 누르면 교체·저장으로 펼쳐짐. iOS 26 미만은 `ultraThinMaterial` |
| `nativeBridge/BelloNative.ts` | 타입이 있는 `registerPlugin('BelloNative')` |
| `nativeBridge/NativePoc.tsx` | 앱 안에서만 보이는 "Native PoC" 패널: 항목 1–7 실행 버튼과 시간 기록 |

## Mac에서 실행 (무료 Apple 계정)

```sh
git switch poc/native-capacitor && npm ci
npm run build:alpha && npx cap sync ios
npx cap open ios          # Xcode 26
```
Xcode → App 타깃 → Signing & Capabilities → Team: Personal Team, Bundle Identifier가 겹치면 끝을 바꾼다 → iPhone 연결 → ▶. 처음 설치 후 iPhone 설정 → 일반 → VPN 및 기기 관리에서 개발자 앱을 신뢰한다. 앱 오른쪽 위 **Native PoC** 버튼으로 항목을 실행한다.

무료 계정 제약(Apple 공식 안내 기준): 기기당 앱 3개, 프로비저닝 7일 만료(만료 뒤 다시 빌드·설치), App ID 10개·7일, 기기 3대·7일. 다른 사람에게 배포 불가, 푸시 등 유료 기능 불가.

## 검증 항목과 결과

| # | 항목 | 준비된 확인 방법 | 결과 |
| --- | --- | --- | --- |
| 1 | React 앱 iPhone 실행 | 셸에서 홈·옷장·여행 조작, 첫 화면 시간 | **미검증** |
| 2 | Foundation Models 가용성·한국어 | `status` → availability, `supportedLanguages`에 `ko` | **미검증** |
| 3 | 구조화 응답·Tool Calling | `structured`(상황·의도·옷 단어·답), `toolDemo`(모델 → `searchWardrobe` → React 응답 → 답) | **미검증** |
| 4 | Vision 분석 | 사진 선택 → 분류 라벨·전경 개수·OCR·시간 | **미검증** |
| 5 | Liquid Glass 컨트롤 | 유리 컨트롤 표시 → 구슬 모핑·햅틱 | **미검증** |
| 6 | React ↔ Swift 상태·이벤트 | `glassAction` 이벤트(Swift→React), `setGlassState`(React→Swift), `wardrobeQuery` 왕복 | **미검증** |
| 7 | 데이터 이전·보존 | 아래 참조 | 분석만 |

Swift 코드는 이 작업 환경(리눅스)에서 컴파일할 수 없어 **컴파일도 미검증**이다. 첫 빌드 오류는 API 시그니처(예: `Tool.call` 반환형, `ResponseStream` 스냅샷) 차이일 가능성이 가장 높다.

## 7. 사용자 데이터 이전

- 앱 안의 웹 저장소는 출처가 `capacitor://localhost`라서 Safari·홈 화면 웹앱(`personal-fashion-app.vercel.app`)의 IndexedDB·localStorage와 **공유되지 않는다**. 자동 이전 경로는 없다.
- 이전 경로: 기존 기능 그대로 웹에서 MY → 데이터 관리 → **사진과 코디 내보내기**(JSON, 사진 포함) → 앱에서 **옷장 백업 가져오기**. 가져오기는 기존 항목을 유지하고 새 항목만 추가한다(웹 기준선에서 490KB 2벌 내보내기 → 비우기 → 복원 확인).
- 실기기에서 확인할 것: iOS Safari의 JSON 다운로드 위치(파일 앱), 앱의 파일 선택, 앱 삭제 시 데이터 소멸, `navigator.storage.persisted()` 값(패널 7번).
- 개인 사진이 서버로 가지 않는 원칙은 그대로다(모든 분석은 기기에서).

## 채택 판단 기준

실기기에서 아래를 모두 만족할 때만 다음 단계(운영 통합 설계)를 제안한다: 셸 첫 화면 2초 이내, 스크롤·드래그 체감 저하 없음, Foundation Models 한국어 구조화 응답 정확, Tool Calling이 옷장에 없는 옷을 말하지 않음, 유리 컨트롤과 웹 화면 겹침·터치 충돌 없음, 백업 이전 무손실.
