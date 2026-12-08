# BELLO 자체 기술 연구 로드맵 (2026-12-08)

원칙: 연구 코드는 `research/`에만 둔다. 운영 코드(`*.ts(x)`, `ui/` 등)는 검증 후 별도 커밋으로만 바꾼다. 유료 GPU·API·데이터셋 없음, Mac(Apple Silicon) 한 대에서 돌아가는 크기부터. 모든 실험은 문제 정의 → 원리 → 기준선 → 자체 설계 → 실험 → 정량 평가 → 실패 분석 → 적용 판단 순서로 기록한다.

## 우선순위 판단

효과(제품 품질 개선) × 학습 가치 ÷ 비용으로 정했다. **추천 개인화**를 먼저 한다. 이미 규칙 기준선이 있고, 데이터가 작아도 실험이 되며, 결과를 같은 화면(코디 추천)에서 바로 체감할 수 있다.

| 순서 | 연구 | 왜 지금 | 자체 범위 | 첫 산출물 |
|---|---|---|---|---|
| **R1** | 코디 선호 학습 (ml01, **완료**) | 규칙 가중치가 검증된 적 없음 | 특징 설계·모델·손실·역전파·학습·추론 전부 | 합성 사용자 학습 곡선, TS 추론 |
| **R2** | 노출·선택 기록 구조 (ML 02, **완료**) | R1을 실제 데이터로 옮기려면 필수 | 데이터 스키마·로깅·편향 보정 | `learning/` 운영 기록(기기 안), `docs/ai/learning-pipeline.md` |
| R3 | 콜드 스타트·하이브리드 (ML 03) | ML 02: 40세션 전은 베이즈(규칙 사전)가 가장 안정 | 사전 강도 자동 조정, 명시 선호 반영, 규칙→모델 재정렬 | ml03 실험 |
| R4 | 조명 색 보정 (Color Constancy) | 따뜻한 조명 색 정확도 88.9% (STEP 05 알려진 문제) | Gray-World·White-Patch 기준선 → 의류 영역 기반 조명 추정 자체 설계 | 실사진 세트 + 오차(ΔE2000) 비교 |
| R5 | 자체 스프링 적분기 + 터치 변형 | 조작 감각의 핵심, 라이브러리 내부를 이해 | 감쇠 진동자 해석해·반암시적 오일러·RK4 비교, 120Hz 안정성 | `research/motion01` + 렌즈 한 곳 A/B |
| R6 | 광학 셰이더 v2 vs 네이티브 Liquid Glass | STEP 10 비교 요구, 이미 자체 SDF 셰이더 있음 | 굴절·Fresnel·분산 물리 정확도와 비용 측정 | 같은 장면 두 구현의 품질·프레임 비교(실기기) |
| R7 | 생성형 레이아웃 엔진 (BELLO 작업 공간 + DASH STUDIO) | 레이아웃 규칙이 손으로 쓴 분기 | 하드 제약(겹침·이탈·44pt 터치) + 목적 함수(여백·위계·균형) + 탐색(분할·DP·진화) | 후보 생성·채점 라이브러리 |
| R8 | 동일 상품 판별 (Metric Learning) | MobileNetV2를 확정하지 않은 상태 | 색·패턴·형태 특징 + 대조 학습 임베딩 | 쌍 판별 정확도(실사진 필요) |

## R2 · Exposure Log 스키마 (초기 제안 — 실제 구현은 `docs/ai/learning-pipeline.md`)

지금 BELLO가 저장하는 `TasteEvent {kind, ids, at, occasion}`는 "무엇을 했나"만 있고 "무엇 중에서 골랐나"가 없다. 쌍 비교·리스트 학습과 노출 편향 보정에 필요한 최소 구조:

```ts
interface ExposureLog {
  id: string;                 // 세션 식별자 (기기 안에서만)
  at: string;                 // ISO 시각
  surface: 'home' | 'workspace' | 'travel' | 'chat';
  context: { occasion: string; weather: string; temperatureC?: number; tripDay?: string };
  shown: { ids: string[]; position: number; source: 'rules' | 'model' | 'chat'; ruleScore: number; modelScore?: number; modelVersion?: string }[];
  outcome: { saved?: number; worn?: number; dismissed: number[]; swaps: { from: string; to: string; position: number }[]; pinned: string[] };
}
```

- 기기 안 IndexedDB에만 저장, 기존 백업에 포함, 사진·신체 정보 없음.
- `position`과 `source`가 있어야 "위에 있어서 고른 것"(위치 편향)을 나중에 역성향 가중치로 보정할 수 있다.
- 크기: 세션당 약 0.5KB, 하루 5세션 1년 약 1MB.

## R1 다음 단계 (ml01에서 이어짐)

1. 리스트 손실(3개 중 1개 softmax, ListNet/Plackett–Luce)과 쌍 손실 비교.
2. 조건(상황·날씨)을 특징에 넣고 여러 조건에서 평가.
3. 하이브리드 정책: 규칙 엔진이 후보 20개 생성 → 모델이 재정렬 → 상위 3개. 하드 제약은 규칙이 계속 보장.
4. 기기 안 학습: 브라우저 worker에서 TypeScript 학습기(순전파·역전파·Adam 이식) 또는 iOS Core ML/MLX. 파라미터 약 2,000개라 수 ms.

## ML 02 결과에서 나온 다음 순서

1. 실제 기록 축적(사용자 사용). 40세션 이후 `experiment.py --real`로 Shadow 모델 vs 규칙을 시간상 뒤 세션에서 비교.
2. 특징 확장 f2: 옷 정체성 저차원 임베딩(옷장마다 학습), 실루엣. 시뮬레이션에서 특징이 못 보는 취향 비율이 상한을 정했다.
3. 두 층 학습: 장기 모델(최근 가중 일괄) + 온라인 보정(세션당 1스텝). 기기 안 TS 학습기 이식.
4. 탐색은 Thompson, 3번째 자리 한정, 개발자 진단에서 먼저.

## 학습 지원 방식

각 연구는 다음을 함께 제공한다: 원리와 수식, 작은 독립 스크립트(외부 의존 최소), 바꿀 수 있는 매개변수, 실험 과제와 예상 결과, 실제 결과와 실패 원인, Jupyter 노트북(가능할 때). 첫 예: `research/ml01-outfit-preference/ml01_walkthrough.ipynb`.

## 하지 않을 것

- 운영 앱의 라이브러리 전체 재작성(React·Motion·ONNX Runtime 대체 등).
- 합성 데이터 결과를 실제 사용자 취향 학습으로 보고.
- 사용자 승인 없는 유료 GPU·API·데이터셋, 개인 사진의 외부 전송.
