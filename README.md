# BELLO · 모바일 Alpha

내 옷으로 코디를 만들고 실제로 입은 날을 기록하는 개인 스타일링 앱이다. 홈에서 코디를 바꾸고, 옷장에서 사진을 등록하고, 기록에서 착장·저장 코디·여행을 확인한다.

[Alpha](https://personal-fashion-app.vercel.app/) · [샘플 옷장](https://personal-fashion-app.vercel.app/?agent-preview=sample#/closet) · [소스](https://github.com/yeyiwon/personal-fashion-app) · [개발 기록](https://app.notion.com/p/428aaf785efc81b2b7d3d4f34ede9e49)

## 실행과 배포

Node 22.12 이상 22.x와 npm을 사용한다. React 19, TypeScript 5.9, Vite 8, Motion, Headless UI, Lucide·Phosphor, IndexedDB 기반이다.

```sh
npm ci
npm run dev:local
```

5188은 현재 소스를 제공한다. 재현 가능한 5199 검수 서버는 같은 체크아웃에서 `npm run build:alpha` 후 `npm run preview:local`로 실행한다. 소스가 바뀌면 5199 번들을 다시 빌드한다. iOS의 상대경로 번들은 기존 `npm run build`를 사용한다.

Vercel은 기존 personal-fashion-app 프로젝트에 연결한다. 루트는 저장소 최상위, 설치는 `npm ci`, 빌드는 `npm run build:alpha`, 결과는 `dist`다. 샘플 테스트는 명시적인 `?agent-preview=sample` 링크로 연다. 기본 주소는 개인 옷장을 연다. 페이지 링크는 `/#/home`, `/#/closet`, `/#/wear`, `/#/account` 형태다. 없는 주소는 동일한 UI의 404를 사용한다. Vercel 접근 보호를 유지한다. 내부 디자인 편집기는 개발 서버에서만 연다.

검수 순서는 `npm run lint`, `npm test`, `npm run typecheck`, `npm run build:alpha`다. 개발 서버에서 `APP_TEST_URL=http://127.0.0.1:5188 npm run test:flow`로 새 브라우저 프로필에서 등록·저장·모드 격리를 검사한다. 샘플, 백업, 삭제 검수는 테스트 프로필에서만 한다. 배포는 기능 브랜치의 Preview를 먼저 확인하고 같은 소스를 main으로 올린다. 기존 디자인·기능 브랜치는 유지한다.

## 데이터와 개인정보

의류, 원본·미리보기 이미지, 코디 및 기기 프로필은 IndexedDB의 `personal-fashion-wardrobe`에 저장한다. 취향, 대화, 기억, 여행, 착용 기록 등은 모드별 localStorage에 저장한다. 기기·브라우저·origin이 다르면 저장소도 다르다. 5188, 5199 및 Vercel 사이에서 자동 이전하지 않는다. 샘플 링크의 변경은 별도 시험 DB와 키에만 기록한다. 이미지 포함 옷장 백업은 민감한 파일이며 전체 대화·여행까지 내보내는 기능은 아니다. 서버 계정·클라우드 동기화는 연결되지 않았다.

사진 등록은 이미지 헤더와 MIME 일치, 16 MiB, 3,200만 픽셀, 한 변 10,000픽셀 제한을 검사한다. 원본을 보존하고 SHA-256으로 중복을 검사한다. 상품 링크는 http/https만 허용한다. GPS 날씨는 위치 허용 시 반올림한 좌표를 Open-Meteo에 전송한다. 음성 인식에 브라우저 외부 서비스가 필요하면 사용 전에 동의를 받는다. 개인 프로필, 대화, 구매 내역과 옷 사진은 Git/Vercel 배포 입력에서 제외한다. 앱에 포함된 샘플 이미지의 출처는 [이미지 목록](./docs/sample-visuals.md)에 있다.

Alpha의 필수 환경변수는 없다. 선택적인 제휴 검색은 서버 전용 `ADPICK_SHOPPING_ENABLED`와 `ADPICK_API_KEY`를 함께 설정한 경우만 동작한다. Alpha에서는 비활성으로 둔다. 외부 과금 AI는 연결하지 않았다. 환경변수 이름은 [.env.example](./.env.example)에 정리했다.

## 기능과 플랫폼 차이

| 기능 | Alpha 상태 | 실제 처리 범위 |
| --- | --- | --- |
| 촬영·이미지 등록 | 실제 연동 | 파일·앨범·카메라 입력 → 미리보기·수정 → 의류와 이미지 기기 저장. 카메라는 브라우저 권한 필요 |
| 배경 제거 | 부분 구현 | 브라우저 경계·투명도 처리, 원본 유지. Apple Vision 마스크는 Mac 로컬 전용 |
| 자동 분류 | 부분 구현 | 파일명 단서·대표색 및 직접 수정. Vision 분류는 Mac 전용 |
| 구매 내역 | 부분 구현 | 상품 링크·구매 정보 입력, 선택한 이메일 파일 해석. 캡처 OCR은 Mac 전용, 쇼핑 계정 자동 수집 미연결 |
| 보유 의류 추천 | 실제 연동 | 옷장 조건·색·고정 의류를 계산하고 실제 보유 ID를 검증한 뒤 적용·저장 |
| BELLO 대화 | 부분 구현 | 브라우저 문장 분류·옷장 규칙으로 처리. Mac Foundation Models는 로컬 조건부, 서버 LLM 미연결 |
| LLM 스트리밍 | 로컬 전용 | Mac에서 검증된 추천 문장에 대한 NDJSON 스트림. Vercel에서는 규칙 응답으로 표시 |
| 개인화 기억 | 실제 연동 | 명시한 취향, 기억 확인·수정·삭제·활용 여부를 기기에 저장 |
| 날씨 기반 추천 | 실제 연동 | Open-Meteo 관측 시점과 단위 검증, 예보와 옷장 규칙 결합. 미제공 시 상태 표시 |
| GPS·지역 검색 | 실제 연동 | 브라우저 위치 권한, 실제 지오코딩, 요청 취소·캐시. 외부 공급자 가용성에 의존 |
| 팔레트 코디 | 실제 연동 | 실제 코디 대표색과 보유 의류 기반 배색·교체 |
| 직접 코디 | 실제 연동 | 의류 선택·자동 배치·직접 이동·잠금·저장 |
| 착장 기록 | 실제 연동 | 선택한 날짜의 실제 기록과 대표색. 코디 저장·여행 등록과 독립 |
| 옷장 활용도 | 실제 연동 | 보유 의류·착용 기록·구매가로 분포, 활용률, 착용당 비용 계산 |
| 구매 전 분석·후보 | 부분 구현 | 후보 별도 기기 저장, 옷장으로 전환. 외부 상품 가격·유사도 AI 미연결 |
| 여행 스타일링 | 실제 연동 / 추천 부분 구현 | 지역·기간·날짜별 예보·규칙 코디·여행 대화·캘린더 리본 저장. 장기 기후 추정 공급자 미연결 |
| 사용자 데이터 | 실제 연동 / 기기 한정 | IndexedDB·localStorage. 서버 계정·인증·기기 간 동기화 미구현 |
| 음성 | 부분 구현 | 브라우저 음성 입력 지원 여부에 따름. Alpha 대화의 음성 합성 응답 미연결 |
| 가상 피팅 | 보류 | 기존 코드와 데이터 유지. Alpha에서 새로운 생성 공급자를 호출하지 않음 |

공개 함수는 고정 도시 목록의 MET Norway 날씨와 선택적 제휴 검색 두 개다. 날씨 요청은 같은 도시의 동시 요청을 합치고 응답을 캐시한다. 제휴 검색에는 서버 전체에 걸친 사용량 할당이 아직 없어 Alpha에서 활성화하지 않는다. Mac용 Swift 실행 파일, 로컬 임시 이미지 처리와 디자인 승인 쓰기 API는 Vercel 함수에 배포하지 않는다. 백업 가져오기·내보내기는 사용자가 직접 선택한다.

## 디자인 기준과 다음 개발

전역은 내 옷 · BELLO · 기록, 기록은 캘린더 · 저장한 코디 · 여행이다. Pearl 표면과 Soft Aqua Diffusion 26%, 간격 48·의류 비례 84, Soft Optical, Color Fan을 유지한다. 옷장 Optical Pocket, 검색·날짜 선택 렌즈, Reactive Sheet, Frosted Focus Chat과 여행 날씨 슬라이더는 실제 제품 경로에서 동작한다. Living Pearl은 Glow 95%·Fluidity 65%, Soft Reveal은 20ms·1.5px·550ms, 전송 버튼은 28px·화살표 12px다.

1. **Wardrobe Core** — 실물 iPhone으로 사진·권한·용량·백업 복원을 검증하고 복잡한 배경의 분리·분류 품질을 개선한다.
2. **BELLO Intelligence** — 추천 근거·코디 적용을 유지하며 모델 연결, 취소·스트리밍과 비용 상한을 검증한다.
3. **Personal Data** — 서버에 개인 데이터를 저장하기 전에 인증·접근 제어·삭제를 먼저 구현한다. 이후 기기 간 동기화를 연결한다.
4. **Advanced Styling** — 실제 구매처와의 연동, 구매 전 분석 및 여행 추천을 확장한다.
