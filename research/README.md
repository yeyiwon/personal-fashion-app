# research/ — BELLO 자체 기술 연구

운영 코드와 분리된 실험 공간. 여기 있는 것은 앱 빌드에 포함되지 않는다(`vite build`는 `research/`를 import하지 않음).

| 실험 | 주제 | 상태 |
|---|---|---|
| [ml01-outfit-preference](ml01-outfit-preference/README.md) | 쌍 비교 코디 선호 학습, NumPy 신경망 직접 구현, PyTorch·BELLO 규칙 엔진과 비교 | 합성 데이터로 완료, 운영 미반영 |

규칙
- 운영 코드를 복사하지 않고 호출한다(예: `bello_bridge.mjs`가 실제 `lookEngine.ts`를 실행).
- 결과 파일(`results*.json/md`, 그래프)은 재현 명령과 함께 커밋한다.
- 실제 사용자 데이터·개인 사진은 여기에 두지 않는다.

지도와 로드맵: [docs/research/technology-map.md](../docs/research/technology-map.md) · [docs/research/roadmap.md](../docs/research/roadmap.md)
