# BELLO Sprint 01 · 상품 우선 등록 검수

2026년 12월 3일, Mac의 5206 제품 화면과 기존 Vercel 기능 Preview에서 확인했다. 검수 데이터는 `?agent-preview=first`의 별도 기기 저장소에 넣었다.

## 실행과 버전

- 이 작업본의 `BELLO-5206.command`를 실행하면 기존 저장소 출처인 `http://127.0.0.1:5206/`에서 열린다. 실제 등록은 내 옷장 → 옷장 도구 → 새로운 옷 등록이다. 제품의 IndexedDB 구조를 변경하지 않았다.
- `bello-ambient-spatial`의 `design/ambient-spatial`은 7cac311이고, 검색 기능 커밋 bc1538e를 조상으로 포함한다. 작업 중인 디자인 파일과 미추적 제품 파일을 별도 로컬 브랜치 `sprint01/product-first`의 2ff234d에 고정했다. 5188 `bello-ai-styling`은 `design/restart-home` 1baa73f였다. 카메라 공통 컨트롤 변경을 대조했다. 두 원래 체크아웃을 수정하거나 통째로 병합하지 않았다.
- GitHub에서 기존 `feature/product-first-capture` 브랜치를 확인했다. Vercel의 해당 Preview는 bc1538e, 운영 main은 c6da34d이며 둘 다 READY였다. 운영 도메인의 상품 API는 HTTP 404였다. 이 스프린트의 최신 커밋은 로컬 전용이다.

## 실제 제품에서 바꾼 점

- 사진에서 읽은 품번·브랜드 등 여러 검색 단서를 직접 선택하거나 교정한다. 분류할 수 있는 의류를 먼저 보여준다. 후보 상세에서 목록으로 돌아가 같은 검색을 이어갈 수 있다. 중복 품번은 옵션을 자동 선택하지 않는다.
- 판매자가 가격을 생략해도 제공한 품번·색상은 남긴다. 29CM 상품번호 조회를 다른 판매처와 동시에 진행한다. 확인한 옵션 색상을 우선하고, 옵션이 하나 이하이며 상품명 끝에 단일 색명만 있는 경우 편집 가능한 대표색으로 제안한다. 색상 옵션의 근거와 분리해 보관한다.
- 사용 권한을 확인해 선택한 상품 이미지는 처음부터 다시 누끼 처리하지 않는다. 촬영 원본과 누끼 선택은 실제 저장 결과에 반영된다. 읽지 못한 사진을 교체해 남은 사진 등록을 이어갈 수 있다. 중복·저장 오류 시 저장 폼에서 재시도할 수 있다.
- 상세 화면에서 미보유 아이템에는 위시리스트·임시 의류 상태를 표시한다. 소유 상태와 별개인 착용 기록은 만들지 않는다.
- 주요 파일은 ProductCapture.tsx, captureSearch.ts, GarmentForm.tsx, RegistrationSheet.tsx, GarmentDetail.tsx, localVision.ts, server/product-catalog.mjs, ui/registration.css, scripts/product-catalog-check.mjs다.

## 실물과 판매처 실측

| 입력 | 실행한 결과 | 해석 |
| --- | --- | --- |
| [Wikimedia Commons 실물 티셔츠](https://commons.wikimedia.org/wiki/File:Wikipedia-T-shirt.jpg) 950×860, 334,414바이트 | 5206 사진 등록에서 첫 OCR 단서가 VICIPEDIA였다. 표시된 다른 단서에 위키백과가 있었다. 첫 검색 후보는 Globe hoodie였고 티셔츠 후보도 나왔다. 후보를 열고 목록으로 돌아와 원본으로 등록했다. | 이 사진에서 자동으로 동일 모델을 입증한 건수 0/1. 브랜드·품번 정답이 있는 가정 촬영 데이터의 정확도는 미측정. |
| 같은 사진, 브라우저 배포용과 같은 한·영 Tesseract 모델 및 신뢰도 필터를 사용한 Node 시험 | 모델 초기화와 OCR을 포함해 535ms. 검색어 Free Encyclopedia 추출. 실제 Preview에서 이 검색어의 후보는 8개. 새 정렬을 적용하면 Free knowledge t-shirt가 첫 번째였다. | 노트북 Node 단건 측정. 모바일 속도와 동일 상품 적중률로 해석할 수 없다. |
| [Wikipedia Store Box 티셔츠](https://store.wikimedia.org/products/i-support-wikipedia-box-t-shirt-unisex) | 실제 Preview의 76647-98-S 검색은 후보 1건. 상세에서 Small, 26 USD, 사진 3장 확인. | 정답을 알고 입력한 품번 검색 1/1. 실물 라벨 OCR 시험과 구분한다. |
| [29CM CLASSIC LOGO TEE black](https://www.29cm.co.kr/products/1441801) | 5206과 Preview에서 상품 조회 성공. 5206에 브랜드, 판매처 식별자 1441801, 49,000원, 1000×1000 사진 4장 표시. 재조회 버튼에서 제목 표시까지 425ms. | 동일 링크 반복 조회로 서버 캐시가 적용될 수 있다. 판매처 사진을 저장할 권한을 가정하지 않고 정보만 위시리스트에 저장했다. |
| 실제 Vercel 기능 Preview | 위 품번 질의 19.2초, Wikipedia 상세 27.3초, 29CM 상세 35.5초. 텍스트 질의 두 건은 7.3초와 19.2초. 모두 HTTP 200. | 인증된 조회 도구 왕복 시간. 서버 처리 시간이나 앱 체감 시간과 직접 비교할 수 없다. 일반 브라우저에서는 Vercel 로그인 화면이 열렸다. |

## 기능별 검수

| 기능 | 확인한 범위 |
| --- | --- |
| 카메라·앨범 | 실제 카메라 경로는 getUserMedia → 비디오 프레임 캡처 → 파일 검토로 연결된다. 앨범에서 실제 파일 선택과 다중 파일 등록을 실행했다. 실물 iPhone 촬영·권한 거부는 이번에 재현하지 않았다. |
| OCR·인식 | 로컬 Apple Vision과 브라우저 Tesseract 대체 경로가 있다. 분류와 색상은 수정 가능하다. 품번 없는 로고 사진에서 같은 상품 판정에 이를 근거는 부족했다. |
| 누끼·이미지 | 로컬에서 공개 촬영 사진의 배경 분리 결과가 생성됐다. 원본을 대표 사진으로 선택해 저장했다. 새로고침 뒤 상세에서 원본을 다시 열어 950×860을 확인했다. 얇은 끈·레이스의 윤곽 품질이나 색차는 측정하지 않았다. |
| 저장과 배치 | 보유 1벌·위시리스트 1벌 저장 후 새로고침. 위시리스트 상세의 판매가·품번·출처도 복원됐다. 두 벌을 직접 코디에서 함께 저장하고 새로고침 후 자동 배치를 다시 실행했다. 당시 두 조작 영역은 119×140px와 145×132px였다. |
| 실패 복구·임시 의류 | 손상된 파일과 기존 원본 두 장을 선택했다. 첫 파일을 트렌치 테스트 이미지로 교체해 임시 코디 의류로 저장하고 두 번째 파일로 이동했다. 같은 원본은 중복 안내 후 건너뛰었다. 실제 보유 수량은 1벌이었다. 저장 공간 부족은 오류 처리 코드를 확인했으며 실기기 할당량 고갈은 미시험이다. |
| 자동 회귀 | 제품·기존 스튜디오 빌드, 타입 검사, lint, 경로 63개, 배치 24조합, 캘린더, 상품 출처 분리, 검색어·옵션·색상·정렬 회귀 검사 통과. 캘린더 테스트의 개발 WebSocket은 샌드박스의 포트 제한 경고를 출력했으나 테스트 자체는 통과했다. |

## 비용·기술·권리

추가 유료 API 호출·구독·인프라 도입은 없었다. 기존 호스팅의 사용량 원가는 별도로 측정하지 않았다. 개인 촬영물을 서버에 보관하지 않는다. 기기에서 읽은 검색어만 사용자가 검색할 때 판매처로 전송한다. 서버는 허용된 HTTPS 상품 경로와 이미지 출처, 응답 크기·형식·시간 제한, 리디렉션 거부를 적용한다.

Google Lens는 사용자가 사진을 제출하는 검색 서비스다. 이번에 사용할 수 있는 소비자 Lens 자동 호출 권한은 확인하지 못했다. Cloud Vision Web Detection과 Product Search는 별도 인증·사용량 관리 또는 참조 상품 목록이 필요하다. FashionSigLIP의 모델 라이선스는 Apache-2.0이며 비교할 이미지와 상품 정보가 필요하다. 멀티모달 LLM·임베딩·유료 역이미지 검색은 이번 시험에 사용하지 않아 이 데이터에 대한 비용·지연·정확도 실측값이 없다. Wikipedia Store는 사이트 내 이미지 등의 재사용에 별도 조건을 둔다. 공개 상품 페이지에서 이미지를 읽을 수 있다는 사실만으로 저장 권한을 인정하지 않았다.

[Google Lens](https://support.google.com/websearch/answer/1325808) · [Web Detection](https://docs.cloud.google.com/vision/docs/detecting-web) · [Cloud Vision 요금](https://cloud.google.com/vision/pricing) · [Product Search 요금](https://cloud.google.com/vision/product-search/pricing) · [FashionSigLIP](https://huggingface.co/Marqo/marqo-fashionSigLIP) · [멀티모달 모델의 이미지 입력](https://platform.openai.com/docs/guides/images-vision) · [Wikipedia Store 약관](https://store.wikimedia.org/pages/terms-of-service)
