# Observability 데이터 계약 (STEP 09, 문서만)

현재는 기기 안에서만 기록한다. 외부 수집 서비스·AWS 리소스·유료 모니터링은 만들지 않았다(사용자 승인 필요).
나중에 OpenTelemetry(OTLP) → CloudWatch 또는 Prometheus/Grafana로 보낼 때 아래 형식을 그대로 쓴다.

## 공통 리소스 속성 (OTel Resource)

| 속성 | 값 | 출처 |
|---|---|---|
| `service.name` | `bello-web` / `bello-ios` | 빌드 |
| `service.version` | git short SHA | 빌드 시 주입(미구현) |
| `deployment.environment` | `local` · `preview` · `production` | Vercel env |
| `device.class` | `desktop` · `mobile` | UA 분류(모델명은 보내지 않음) |
| `bello.quality.tier` | precision · balanced · efficiency | `ui/adaptiveQuality.ts` |

## Span / 이벤트

| 이름 | 속성 | 현재 기록 위치 |
|---|---|---|
| `vision.subject_mask` | job id, model, model.version, backend, quantization, cached, load/pre/infer/post/total ms, long frames, outcome(ok·fallback·cancelled·superseded·error), error.type | `inference/profiler.ts recordInference` |
| `vision.pixels` | stage(prepare·finish), worker 또는 inline, ms | `inference/pixels.ts pixelStats`(카운트만) |
| `llm.request` | runtime kind, model, first_token_ms, total_ms, input/output tokens, tools, ok, error, cost_usd | `agent/llm/router.ts logUsage` |
| `ui.quality_change` | from, to, reason | `qualityState.changes` |
| `ui.interaction` | 시나리오, p50/p95/p99, 50ms 초과 수 | Observatory(개발자만) |
| `haptic.request` | event, backend, skipped 사유 | `ui/haptics.ts hapticLog` |

요청 식별자: 클라이언트에서 `crypto.randomUUID()`로 만들고 서버 프록시(`/api/llm`) 호출 시 `traceparent` 헤더로 전달(미구현).

## 보내지 않는 것

사진·마스크·옷 이름·브랜드·대화 원문·신체 치수·위치·이메일. 오류 메시지는 코드(`VisionFailure` 등)만.

## SLI / SLO 초안 (실측 후 확정)

| SLI | 초기 목표 | 근거 |
|---|---|---|
| 상호작용 중 50ms 초과 프레임 비율 | < 1% | 이번 1x 측정 0.8% |
| 터치 → 첫 시각 반응 p95 | < 100ms | STEP 08 측정 20~50ms(headless) |
| 배경 제거 성공률(모델 또는 확인 요청 포함) | ≥ 99% | 실패 시 원본 보관 경로 있음 |
| LLM 첫 글자 p95 | 실기기 기준선 후 설정 | 미측정 |
| 데이터 손실 | 0 | — |

Error budget과 장애 대응(Incident)은 운영 수집이 생긴 뒤 이 표 기준으로 정한다.
