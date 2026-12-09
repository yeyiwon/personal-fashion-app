# BELLO 예상 비용 (FinOps)

확인일 2026-12-09. **주의**: 아래 단가는 AWS 공식 요금 페이지에서 확인한 값이며 대부분 미국 동부 기준이다. 서울(ap-northeast-2)은 서비스에 따라 조금 비싸다. 실제 적용 전 AWS Pricing Calculator에서 서울로 다시 계산해야 한다. 무료 사용 조건은 **적용하지 않고** 계산했다(계정 생성 시기·플랜에 따라 달라짐).

## 단가 (공식 페이지)

| 항목 | 단가 | 출처 |
| --- | --- | --- |
| DynamoDB on-demand 쓰기 | $0.625 / 100만 WRU (1KB당 1WRU, 트랜잭션은 2배) | aws.amazon.com/dynamodb/pricing |
| DynamoDB on-demand 읽기 | $0.125 / 100만 RRU | 동일 |
| Lambda | 요청 $0.20 / 100만, 실행 $0.00001667 / GB-초 (무료: 월 100만 요청·40만 GB-초) | aws.amazon.com/lambda/pricing |
| API Gateway HTTP API | $1.00 / 100만 요청(첫 3억) | aws.amazon.com/api-gateway/pricing |
| Cognito Lite·Essentials | 월 10,000 MAU 무료(만료 없음) | aws.amazon.com/cognito/pricing |
| CloudWatch Logs | 수집 $0.50/GB (무료 5GB) | aws.amazon.com/cloudwatch/pricing |
| S3 Standard | $0.023/GB-월부터(미국 동부) | aws.amazon.com/s3 |
| 공인 IPv4 | $0.005 / 주소·시간 | aws.amazon.com/vpc/pricing |
| NAT Gateway | $0.045 / 시간 + $0.045 / GB 처리(미국 동부 오하이오) | 동일 |
| S3·DynamoDB Gateway Endpoint | 시간·처리 요금 없음 | 동일 |
| AWS Budgets | 알림만 쓰는 예산 무료, 액션 예산 2개 무료 | aws.amazon.com/aws-cost-management/aws-budgets/pricing |
| t4g.small (서울) | 약 $0.021 / 시간 — **제3자 집계값, 공식 확인 필요** | devzero.io |

## Production 월 사용량 가정 (1명, 기기 2대)

| 항목 | 가정 | 계산 | 월 비용 |
| --- | --- | --- | --- |
| 동기화 변경 | 2,000건 × (카운터 1 + 트랜잭션 2항목 × 2) = 10,000 WRU | 0.01M × $0.625 | $0.006 |
| 동기화 읽기 | pull 3,000회 × ~4 RRU | 0.012M × $0.125 | $0.002 |
| DynamoDB 저장 | 레코드·로그 < 0.1GB | — | < $0.03 |
| API 요청 | 5,000 | 0.005M × $1.00 | $0.005 |
| Lambda | 5,000 × 0.1s × 0.25GB = 125 GB-초 | 요청 $0.001 + 실행 $0.002 | $0.003 |
| S3 사진·백업 | 200벌 × 2.2MB + 백업 버전 ≈ 2GB, PUT 1,000 | 2 × $0.023 + $0.005 | ≈ $0.05 (서울은 더 높음) |
| 로그 | ~5MB | — | ≈ $0 |
| Cognito | 1 MAU | 무료 범위 | $0 |
| **합계** | | | **약 $0.1 / 월 수준** (세금 별도) |

비용 위험은 사용량이 아니라 **실수**다: 켜 둔 NAT Gateway(≈ $33/월), 잊은 EC2, 공개 버킷 대량 다운로드, 무한 재시도 루프. 그래서 설계에서 NAT를 없애고, Lambda 동시 실행 5, API 10 rps 상한을 걸었다.

## Engineering Lab

| 시나리오 | 계산 | 월 비용 |
| --- | --- | --- |
| 세션 4시간 × 월 10회, 끝나면 destroy | 40h × ($0.021 + $0.005) + 디스크 일할 | ≈ $1.1 |
| 끄기만 하고 지우지 않음(EBS 16GB 유지) | gp3 약 $0.08/GB-월 × 16 | + ≈ $1.3 |
| 24시간 켜 둠 | 730h × $0.026 + EBS | ≈ $20 |
| NAT Gateway를 붙인 채 둠 | 730h × $0.045 (+ 처리) | ≈ $33 + |

## Budgets가 하지 않는 것

AWS Budgets는 **알림**이다. 비용 데이터는 하루 최대 3번 갱신되어 몇 시간 늦을 수 있고, 리소스를 자동으로 멈추지 않는다(액션 예산으로 IAM 정책 부착·특정 인스턴스 중지는 가능하지만 모든 과금을 막지 못함). 그래서:

1. Production: 월 $5 예산, 실제 50%·예상 100% 이메일.
2. Lab: 월 $10 예산(`env=lab` 태그 기준) + 인스턴스 자동 종료(`shutdown -h +240`) + 세션 끝 `terraform destroy`.
3. 매주: Cost Explorer에서 서비스별 비용 확인, `aws ec2 describe-instances --filters Name=tag:env,Values=lab` 로 남은 리소스 확인.

## 실습 리소스 종료 절차

```bash
cd infra/terraform/envs/lab
terraform destroy                # 모든 lab 리소스 삭제
aws ec2 describe-addresses       # 남은 Elastic IP 없는지
aws ec2 describe-nat-gateways --filter Name=state,Values=available
aws resourcegroupstaggingapi get-resources --tag-filters Key=env,Values=lab   # 비어 있어야 함
```
