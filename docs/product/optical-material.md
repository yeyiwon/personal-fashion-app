# STEP 06 · Optical Precision & Living Material

작성 2026-12-08 · 브랜치 `feature/optical-material` · 기준 main `43f3fe8`(STEP 05 운영)

방향(사용자 승인): **B 기본 + C 일부** — 옷이 공간을 만들고(회색 판 제거, 접지 그림자, 한 방향 광원), 선택 렌즈·Dock 같은 조작부만 살아 있는 재질을 가진다. 연구 문서의 재질 역할을 따른다: Clear Optical = Dock·도구, Soft Opal = 입력, Active Lens = 선택, Ink = 주요 실행.

## 1. 감사 결과

| 항목 | 상태 |
| --- | --- |
| `glassSurfaces.ts` + `glass.css` | Chromium에서 `backdrop-filter:url(#bello-*)`(SDF 법선 맵 + feDisplacementMap)로 **실제 배경 굴절**을 이미 구현. WebKit은 diffusion 폴백. 단, Dock·Composer·의류 도구는 `appSurface.css`가 `--hybrid-back:blur(12px) saturate(.92)`로 덮어써서 이 굴절을 쓰지 않음 |
| `DockLens.tsx` | 이전 Dock 굴절 시도. **어디에도 마운트되지 않은 죽은 코드** (이번에 건드리지 않음, 정리 대상) |
| `PearlField.tsx` | 정적 저해상도 Canvas 광원. 루프 없음 — 유지 |
| `AppAtmosphere.tsx` | 선택 의류 대표색 1개로 하단 광원. 의류 도구는 포털이라 `:has(.route-layer … .garment-tools)` 조건이 **한 번도 켜지지 않았음** (이번에 수정) |
| Dock | 불투명도 .73 흰 필름 — 콘텐츠가 거의 비치지 않음, 눌림 반응 없음(탭 scale만) |
| 의류 도구 | 회색 그라디언트 판, 깊이 없음, 고정 상태는 평평한 검정 |
| 옷장 분류 | 회색 판이 옷을 감쌈(반복 카드) |
| 선택 렌즈 | 평평한 검정 |

## 2. 대표 컨트롤 비교 — Adaptive Dock

`?optics=a|b|c`로 같은 실제 화면에서 비교한다(세션 유지, 기본 b). 결과 `docs/qa/spatial-product/step06-material/`.

| 방식 | 내용 | 품질 | 플랫폼 | 판단 |
| --- | --- | --- | --- | --- |
| a 기존 | 흰 필름 .73 + blur 12 | 평평, 콘텐츠 안 비침 | 전부 | 기준 |
| **b CSS 광학 근사** | 투과(blur 16·saturate 1.3) + Fresnel 테두리(conic 링) + 색 번짐(Iris/Opal) + 두께(위 하이라이트·아래 그늘) + 접촉·투사 그림자 + 터치 하이라이트·코스틱 초승달 + 압축 .988 | 얇은 유리, 뒤 의류 색이 은은히 비침, 아이콘 가독성 유지 | **iPhone Safari 포함 전부** | **채택** |
| c 실제 굴절 | b + 기존 `#bello-hybrid` SVG 변위 | 뒤 글자가 굴절돼 **선명하게 읽힘** → 내비 아이콘과 경쟁 | Chromium만 (WebKit 미지원) | 미채택 |
| WebGL/WGSL 셰이더 | — | 웹 셰이더는 DOM 배경을 샘플링할 수 없어 콘텐츠를 굴절시키지 못함. 자체 그리는 대상(PearlField)만 가능 → 하이라이트·코스틱만 그리는 데 GPU 컨텍스트 추가는 이득 없음 | — | 구현 안 함 |
| SwiftUI Liquid Glass | `glassEffect`, `GlassEffectContainer` (iOS 26+) | 네이티브 표면에서만. WebView 안 HTML 뒤 콘텐츠 굴절은 보장되지 않음 | 네이티브 셸 | 네이티브 PoC 단계 후보 |
| OGL·Three/TSL·Pixi·CanvasKit·GSAP·Rive | — | 위 이유와 동일하거나 기존 Motion/CSS로 충분 | — | 보류 |

**실제와 근사의 구분**: b에서 물리적으로 실제인 것은 투과(실제 뒤 콘텐츠의 블러)뿐이다. 굴절·Fresnel·색 번짐·코스틱은 한 방향 광원을 기준으로 그린 근사다.

성능(데스크톱 Chromium headless, CPU 4배 감속, 옷장 갤러리 위 Dock, 40회 스크롤): a·b·c 모두 프레임 중앙값 16.7ms, p95 16.8ms, 50ms 초과 0. 이 환경은 GPU 합성 비용을 반영하지 못하므로 **iPhone 실측 전 결론 아님**.

## 3. 구현

| 파일 | 내용 |
| --- | --- |
| `ui/opticalMaterial.css` (신규, 마지막 로드) | 옷장 B, 선택 렌즈 두께, Dock Clear Optical, 의류 도구 Clear Optical, Composer Soft Opal, Responsive·Intelligence Atmosphere. 기존 CSS는 수정하지 않음 → 이 파일 삭제로 롤백 |
| `ui/livingOptics.ts` (신규) | 위임 리스너 1개가 누른 지점을 `--optic-x/y`와 `data-touch`로만 기록. 루프·React 상태 없음. `?optics=` 비교 모드 |
| `ui/intelligence.ts` (신규) | 실제 작업만 보고: 모델 다운로드(실제 바이트)=preparing, 추론·답 대기=thinking, 글자 도착=responding, 끝나면 done/error 1회 후 자동 해제. 같은 값은 다시 쓰지 않음, 취소 직후 재시작은 450ms 유지로 깜빡임 방지 |
| `subjectMask.ts` | 대화형 추론과 다운로드만 보고(백그라운드 복구는 조용히) |
| `agent/Conversation.tsx` | 답 대기·스트리밍을 보고 |
| `ui/AppAtmosphere.tsx` | STEP 05 팔레트 보조색(비율 ≥15%) 또는 직전 선택 의류 색으로 두 번째 광원 |

### 촉각 값 (연구 초기 실험값 범위 안)
- 압축 scale .988, press 70ms / release 170ms, 하이라이트 반경 44–58px, 옷 들림 1.5px.
- 반복 애니메이션 없음. done 글린트는 1회(.8s), reduced motion에서는 생략.

### 접근성·폴백
- `prefers-reduced-transparency`·`prefers-contrast:more`: 불투명 Pearl 표면, 테두리 링·두 번째 광원 숨김.
- `prefers-reduced-motion`: 압축·들림·글린트 없음.

## 4. 미검증·남은 일
- **iPhone Safari 실기기**: backdrop blur 비용, 터치 하이라이트, 가독성, 발열 — 미검증.
- 저장 코디·여행 조작부, Optical Pocket, Frosted Focus Chat, 기본 스타일 버튼, 팝업 표면 — 승인 후 확장.
- 사진 등록 시 `ProductCapture`가 먼저 분리를 시작했다가 "이 사진으로 등록"에서 취소하고 `GarmentForm`이 다시 분리함(중복 추론, STEP 05부터 존재). STEP 07 연속 작업 공간에서 결과를 넘겨받도록 정리.
- `DockLens.tsx` 죽은 코드 정리.

## 출처
- WebKit 버그 245510 (backdrop-filter url() 미지원): https://bugs.webkit.org/show_bug.cgi?id=245510
- WebKit 버그 297770 (가속 필터는 SVG 필터 불가): https://bugs.webkit.org/show_bug.cgi?id=297770
- Apple SwiftUI `glassEffect(_:in:)`: https://developer.apple.com/documentation/swiftui/view/glasseffect(_:in:)
- Apple SwiftUI `GlassEffectContainer`: https://developer.apple.com/documentation/swiftui/glasseffectcontainer
- Notion: Spatial Elegance · Tactile & Intelligent UX 연구, 차세대 AI·Spatial UI 기술 전략
