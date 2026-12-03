# Smart Capture 이미지 검수

![왼쪽은 촬영 원본, 오른쪽은 실제 알파 채널을 체크무늬 위에 표시한 결과](wikipedia-comparison.jpg)

[투명 PNG](wikipedia-cutout.png). 원본 950×860 픽셀에서 알파값이 12 미만인 영역은 57.5%다. 피사체 경계를 기준으로 잘랐다. 마스크 내부의 대표색은 #e9eaf4, BELLO의 색상명은 화이트다. 이 사진을 촬영한 [ArtMechanic](https://commons.wikimedia.org/wiki/File:Wikipedia-T-shirt.jpg)의 원본과 여기 올린 비교·분리 이미지는 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)을 따른다.

- 화면 표시용 preview는 검증한 투명 이미지로 제한한다. selected original은 재처리를 위해 남긴다. 검색에 별도 사진을 썼다면 capture에 보관한다. 확인된 상품 이미지 출처는 product.imageUrl에 남긴다.
- Apple Vision은 로컬 Mac 경로다. 브라우저는 투명 원본과 단순 배경을 먼저 처리하고 어려운 배경에서는 rembg 배포 U²-Netp 모델을 ONNX Runtime Web의 단일 WASM 워커로 실행한다. 사진 업로드나 유료 추론은 없다. BiRefNet 가중치와 Python rembg 서버는 배포하지 않았다.
- 로컬 픽셀 검사에서 모자 39.5%, 토트 69.3% (손잡이 안쪽 표본 알파 0), 재킷 25.3%, 메리노 니트 24.4%, 슬링백 신발 45.0%, 가방 59.4%, 뱅글 46.9%가 투명했다. 재킷·니트·슬링백·가방·뱅글은 저장소의 제품 사진이다. 투명 면적만으로 얇은 끈이나 레이스의 정밀도를 평가할 수 없다. 착용 셔츠와 복잡한 바닥의 운동화는 단순 배경 처리에서 보류했다.
- 단순 배경 처리와 대표색 측정은 6~228ms였다. 다운로드·디코딩과 브라우저 모델 추론을 제외한 M2 로컬 측정이다.
- 실제 [Wikipedia Store Globe royal 티셔츠](https://store.wikimedia.org/products/royal-wikipedia-globe-t-shirt-with-wikipedia-written-in-multiple-languages)에 [Daniel Furon의 상품 사진](https://commons.wikimedia.org/wiki/File:GlobeTeeRoyal.jpg)을 연결했다. 사진과 그 분리본은 CC BY-SA 3.0이다. 흰색 촬영 티셔츠와 디자인·색상이 다르다. 사용자가 참고로 선택하면 판매가·품번·브랜드는 보유 의류 필드에서 제외한다.

- 같은 ONNX Runtime Web WASM과 제품 워커를 로컬에서 다섯 장에 실행했다. 최초 모델 초기화를 포함한 티셔츠 1.70초, 이후 장당 1.24~1.25초였다. 마스크를 시각 검수했을 때 착용 셔츠에는 사람도 남고 운동화에는 바짓단 일부가 남았다. 해당 모델로 만든 결과는 사용자 확인 후 사용할 수 있다. 원본만 보관하거나 다른 사진을 고를 수 있다. 기존 레코드의 모델 결과는 자동 채택하지 않는다.
- 로컬 실제 브라우저에서 공개 파란 상품 사진을 참고 이미지로 골라 별도 이름으로 저장하고 새로고침했다. 복원된 파일은 350×397 RGBA PNG였고 알파 최솟값 0, 최댓값 255였다. 로컬 여행 등록에서 일본 → 도쿄/오사카, 도쿄 선택, 12월 10~12일 범위 선택을 확인했다. 클립보드 공유 문구에서 URL을 추출했고 이전 단계에서 다시 진입한 뒤에도 유지됐다.
