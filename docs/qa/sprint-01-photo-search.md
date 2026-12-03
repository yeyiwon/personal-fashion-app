# Sprint 01 후속 · 사진으로 상품 후보를 찾는 범위

2026년 12월 3일. 상태는 진행 중이다. 비교 기준은 `24aae4b`, 제품 수정은 `aaaa256`이다. 5206·5188의 원래 브랜치와 개인 옷장은 수정하지 않았다.

## 무엇을 검색하는가

| 단계 | 원래 동작 | 이번 변경 |
| --- | --- | --- |
| 사진 읽기 | Mac에서 Apple Vision OCR, 대체 경로에서 브라우저 Tesseract 한·영 OCR. 글자가 없을 때만 기기 의류 분류 시도 | 최초 의류 사진은 글자가 있어도 Apple Vision 분류를 함께 시도한다. 추가 라벨 사진은 의류 종류를 덮어쓰지 않는다. 브랜드 교정은 사용자가 선택한다. 품번을 임의로 고치지 않는다. |
| 웹 판매처 | Shopify 예측 검색으로 Wikimedia Store·Taylor Stitch의 상품명·유형·옵션 품번 등을 질의한다. 29CM의 숫자 상품번호는 상세 페이지를 조회한다. 사진 픽셀을 인터넷 검색 서비스에 제출하지 않는다. | 세부 종류, 판매처에서 확인한 품번, 검색어와 판매처 표기, 색명 근거로 정렬한다. 품번처럼 보이면 앞선 후보 최대 세 개의 상세 옵션에서 대조한다. 세부 종류를 지정하면 맞는 후보만 표시하고 없으면 빈 결과를 안내한다. |
| 기기 이미지 검색 | 후보를 연 뒤 대표색 두 개만 비교했다. | 기기에 저장된 **상품 URL이 확인된 의류 사진**이 있으면 글자 없이 사진으로 3개까지 탐색한다. 색 히스토그램, 4×4 명암 배치, 종횡비의 거리를 사용한다. 웹 검색에도 같은 URL이 있으면 이 거리를 보조 근거로 사용한다. 로고·패턴 인식 모델 또는 동일 모델 확률은 아니다. |
| 이미지 권리 | 검색 목록·상세에서 판매처 사진을 먼저 표시하고 저장만 확인했다. | 목록은 텍스트로 표시한다. 상세의 판매처 원문은 바로 열 수 있다. 앱에서 사진을 표시·비교할 권한과 기기에 보관할 권한을 별도로 확인한다. 권한을 알 수 없으면 직접 촬영한 사진, 권한이 있는 별도 파일, 정보만 저장하는 경로를 사용한다. |
| 사용자 확인 | 같은 상품·참고·미식별에 따라 저장한다. | SKU·유사도·유형 근거만으로 같은 상품을 자동 확정하지 않는다. 참고 상품의 브랜드와 가격을 보유품 필드에 복사하지 않는다. |

첫 등록이거나 비교할 상품 사진이 없으면 기기 이미지 검색 대상이 비어 있다. 배포 환경에는 Apple Vision이 없다. OCR 단서도 없으면 사용자가 종류·브랜드·품번을 입력해야 한다. 색과 실루엣이 유사한 서로 다른 옷은 순서가 뒤바뀔 수 있다.

## 다섯 실제 사진의 대조

공개 사진에서 읽은 검색어와 사용자가 사진을 보고 지정한 종류를 구분했다. 아래 비교는 24aae4b의 **실제 Vercel 판매처 응답을 고정**하고 전후 로직을 실행한 결과다. 정답 유형은 사진과 결과의 상품명·판매처 표기로 확인했다. 같은 판매 모델을 입증할 품번 라벨이나 정답 URL은 없었다. 이미지 원본은 저장소에 넣지 않았다.

| 사진과 출처 | Tesseract 첫 검색어 · 시간 | 비교한 웹 질의 | 기존 첫 후보 → 새 첫 후보 |
| --- | --- | --- | --- |
| [위키백과 로고 티셔츠](https://commons.wikimedia.org/wiki/File:Wikipedia-T-shirt.jpg) | Free Encyclopedia · 484ms | Wikipedia + 티셔츠 | Globe royal t-shirt → 같은 티셔츠. 다른 세부 종류를 제외했다. 5206 Mac OCR은 VICIPEDIA를 제시했고, 사용자가 교정과 종류를 확인한 다음 티셔츠만 표시되기까지 929ms였다. |
| [착용한 흰 셔츠](https://commons.wikimedia.org/wiki/File:White_T_shirt.jpg) | 검색 단서 없음 · 358ms | shirt + 셔츠 | Box t-shirt → The Shop Shirt in Aged Penny Chipped Canvas. 검색된 셔츠의 색과 모델이 사진과 일치한다는 근거는 없다. |
| [Converse 운동화](https://commons.wikimedia.org/wiki/File:Converse_all_star.jpg) | 검색 단서 없음 · 441ms | sneakers + 운동화 | Apres Pant → 해당 유형 없음. Converse로 별도 검색해도 반환된 8개에서 운동화를 입증하지 못했다. |
| [토트백](https://commons.wikimedia.org/wiki/File:Totebag.jpg) | 검색 단서 없음 · 183ms | tote bag + 토트백 | Wikipedia Reusable Tote → 같은 토트백. Heavy Bag Tee·Henley를 제외했다. |
| [야구모자](https://commons.wikimedia.org/wiki/File:Baseball_cap.jpg) | 검색 단서 없음 · 195ms | cap + 캡 | W Classic Wikipedia Hat-Cap → 같은 캡. 제품명에 cap이 없는 후보에는 보수적으로 근거 부족을 적용했다. |

- 첫 후보의 **유형 적합**은 전체 5회 중 3회에서 4회로 변했다. 새 방식은 4회에 후보를 표시하고 1회는 보류했다. 반환한 첫 후보만 계산하면 4/4다. 세부 유형을 사람이 선택한 조건의 수치다.
- 확인된 **동일 상품은 0/5**다. 정답 SKU가 없는 표본이라 동일 모델 Top-1·Top-3 정확도 및 실물 품번 OCR 정확도는 산출할 수 없다. 검색에 쓸 문구가 나온 사진은 1/5다. 알고 있는 품번 76647-98-S의 독립 대조에서는 Wikipedia Store Box 티셔츠 한 건이 나왔다. OCR 성공 건수에 넣지 않았다.
- 같은 5장을 비교 대상에 두고, 각 사진 중앙 90%를 남기고 밝기를 약간 올린 질의에서는 원래 사진이 거리 1위인 경우가 5/5였다. 별도 촬영본 동일 제품 식별 시험이 아니다.
- 배포 Preview의 인증된 도구 왕복은 품번 검색 6.97초, Free Encyclopedia 6.96초, shirt 13.64초, sneakers 13.74초, tote bag 22.00초, cap 14.63초였다. UI 응답시간과 서버 단독 시간은 다르다. 유료 추론 API 호출은 0회였다. 기존 호스팅·통신 원가는 미측정이다.

## 조사한 대안

- Google Lens는 사용자가 사진으로 웹에서 비슷한 이미지·페이지를 찾을 수 있다. 이 제품 계정의 자동 서버 API 권한은 확인되지 않았다. 비공식 UI 스크래핑을 도입하지 않았다. Cloud Vision Web Detection은 웹 단서·관련 페이지를, Product Search는 사전 등록한 참조 상품의 비교를 제공한다. 별도의 인증·비용 관리가 필요한 경로로 이번에 호출하지 않았다. [Lens](https://support.google.com/websearch/answer/1325808) · [Web Detection](https://docs.cloud.google.com/vision/docs/detecting-web) · [참조 상품 색인](https://docs.cloud.google.com/vision/product-search/docs/create-reference-images) · [가격](https://cloud.google.com/vision/pricing)
- FashionSigLIP은 공개된 Apache-2.0 모델이고 양자화된 ONNX 시각 인코더가 있다. 로컬 실험 브랜치의 모델 폴더에 가중치가 없고 현재 제품에 추론 런타임도 설치돼 있지 않다. 이번 제품의 점수는 FashionSigLIP 결과가 아니다. 라이선스가 확보된 후보 사진과 독립 촬영 정답쌍 없이는 임베딩의 실제 개선 폭을 판정할 수 없다. [모델 카드](https://huggingface.co/Marqo/marqo-fashionSigLIP) · [시각 인코더](https://huggingface.co/Marqo/marqo-fashionSigLIP/blob/main/onnx/vision_model_quantized.onnx)
- 멀티모달 LLM은 이미지의 세부 유형을 설명할 수 있으나 판매처 URL과 동일 모델을 입증할 별도 검색이 필요하다. 이미지 입력에는 모델별 사용료가 적용되므로 결제하거나 사진을 전송하지 않았다. [이미지 비용](https://developers.openai.com/api/docs/guides/image-cost-calculator)
- 판매처의 공개 검색 응답과 사진 재사용 허가는 별개다. Wikipedia Store의 보호받는 이미지에 대한 별도 승인 조건을 확인했다. 사용자가 권한을 확인하더라도 판매처가 접근을 제한하면 가져오지 않는다. [판매처 약관](https://store.wikimedia.org/pages/terms-of-service) · [Shopify 예측 검색](https://shopify.dev/docs/api/ajax/reference/predictive-search)

## 배포 기준

운영 404 당시 main 커밋 c6da34d에는 api/product.js가 없었다. 같은 프로젝트의 24aae4b Preview는 상품 검색에 HTTP 200을 반환했다. 배포 상태와 이번 후속판의 실제 승격 결과는 연결된 GitHub Issue와 Notion 로드맵에 기록한다. 실물 휴대폰 촬영, 구김·조명·시점이 다른 정답 사진쌍, 국내 신발 판매처 검색 범위는 미해결이다.
