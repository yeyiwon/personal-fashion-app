# 클라우드 엔지니어링 학습 노트와 실습

BELLO 인프라의 각 구성 요소를 "무엇·왜·어디·데이터 흐름·장애·확인 방법·비용" 순서로 정리했다. 실습은 대부분 **Mac 로컬에서 무료로** 할 수 있고, AWS가 필요한 것은 Lab 계정에서 세션 단위로 한다.

## 구성 요소

| 요소 | 무엇 | BELLO에서 | 흔한 장애 | 확인·해결 | 비용 |
| --- | --- | --- | --- | --- | --- |
| CIDR | IP 범위 표기(`10.20.0.0/16` = 65,536개) | Lab VPC, 서브넷 /24 | 범위 겹침(VPN·피어링 불가) | `ipcalc 10.20.0.0/16` | 없음 |
| VPC | 계정 안의 격리된 사설 네트워크 | Lab만. Production은 VPC 없음 | 서브넷에 라우트 없음 | 콘솔 Reachability Analyzer | 없음 |
| Public / Private Subnet | IGW로 가는 라우트가 있는가의 차이 | proxy=public, app=private | 공인 IP 없어 인터넷 불가 | 라우트 테이블 확인 | 없음 |
| Route Table | 목적지 → 다음 홉 | 0.0.0.0/0→IGW(public), local만(private) | 잘못된 연결 | `aws ec2 describe-route-tables` | 없음 |
| Internet Gateway | VPC ↔ 인터넷 | public 서브넷 | 미연결 | 위와 동일 | 없음(공인 IPv4는 별도 과금) |
| NAT | 사설 → 인터넷 단방향 | 기본 미사용 | 켜 둔 채 방치(비용) | 태그 조회 | 시간당 + GB |
| Security Group | 인스턴스 방화벽, **상태 기반** | 443 from 내 IP, 8080 from proxy SG | 출발지 잘못 | VPC Flow Logs | 없음 |
| Network ACL | 서브넷 방화벽, **무상태** | private 서브넷 실습 | 응답 포트(1024–65535) 누락 | Flow Logs REJECT | 없음 |
| DNS | 이름 → IP | API 도메인, VPC DNS | TTL·캐시 | `dig +trace` | 거의 없음 |
| TCP/IP | 3-way handshake, 포트 | 모든 연결 | 타임아웃 vs 거부 구분 | `nc -vz host 443` | — |
| HTTPS/TLS | 암호화·서버 인증 | 모든 API, S3 TLS 강제 | 인증서 만료, SNI | `openssl s_client -connect host:443 -servername host` | 무료(ACM) |
| Load Balancing | 여러 대상에 분산 | 1인 규모라 미사용, Lab에서 Caddy로 개념 실습 | 헬스체크 실패 | 대상 상태 | ALB는 시간당 |
| VPC Endpoint | 인터넷 없이 AWS 서비스 접근 | private→S3 Gateway endpoint | 정책·라우트 누락 | 라우트 테이블에 prefix list | Gateway형 무료 |
| IAM 역할 | 임시 자격 증명을 주는 신원 | Lambda 역할, EC2 SSM 역할 | AccessDenied | CloudTrail 이벤트 | 없음 |
| Cognito JWT | 서명된 사용자 토큰 | API 인증 | 만료·audience 불일치 | jwt.io 대신 로컬 디코드 | 10k MAU 무료 |
| DynamoDB 조건부 쓰기 | "값이 이럴 때만 쓰기" | 동기화 충돌 감지 | 경쟁 | `ConditionalCheckFailed` 로그 | 요청당 |

## 실습 (순서대로)

### 1. 로컬 동기화 서버 (무료, 10분)
```bash
node scripts/sync-dev-server.mjs 8787          # 토큰 두 개가 출력됨
TOKEN=<user-a token>
curl -s localhost:8787/sync/pull?after=0                                   # 401: 토큰 없음
curl -s -H "authorization: Bearer $TOKEN" 'localhost:8787/sync/pull?after=0'
curl -s -X POST -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"records":[{"kind":"garment","id":"g1","rev":"001765000000000:00000:mac","base":null,"body":{"name":"셔츠"}}]}' localhost:8787/sync/push
```
과제: 같은 요청을 두 번 보내 `duplicate`가 나오는 이유(멱등성), `base`를 틀리게 보내 `conflict`가 나오는 이유를 설명하기.

### 2. Linux 기본 (Mac 터미널 또는 Lab 호스트)
`ss -tlnp`(열린 포트), `journalctl -u docker`, `systemctl status`, `df -h`, `free -m`, `top`, 권한(`chmod 600`), 사용자(`id`), 로그 순환. 과제: 일부러 디스크를 채우는 파일을 만들고 어디서 알 수 있는지 찾기.

### 3. Docker Compose로 로컬 클라우드 (Mac, Docker Desktop)
`minio`(S3 호환), `amazon/dynamodb-local`, `caddy`(리버스 프록시) 세 컨테이너를 띄우고 `dynamoStore`를 실제 DynamoDB Local에 연결해 `sync-check`의 시나리오를 다시 돌린다. 이 저장소 환경에서는 Docker 데몬이 없어 하지 못했다 — **Mac에서 처음 실행하는 사람이 검증자**.

### 4. 네트워크 진단
`dig`, `traceroute`, `curl -v`, `openssl s_client`, `tcpdump -i any port 443`(Lab 호스트). 과제: HTTPS 요청 하나가 DNS → TCP → TLS → HTTP 순서로 가는 것을 출력에서 찾기.

### 5. AWS Lab 세션 (유료, 승인 후)
1. 계정: Organizations로 lab 계정 분리, 루트 MFA, IAM Identity Center 사용자.
2. `cd infra/terraform/envs/lab && terraform init && terraform plan -var admin_cidr=$(curl -s ifconfig.me)/32 -var alert_email=...` → plan 읽기(만들어질 리소스 17개 확인: 네트워크 12, 호스트 4, 예산 1).
3. apply → Session Manager로 접속(`aws ssm start-session --target <id>`) → Docker로 Caddy 실행 → 내 IP에서만 443 접속되는지, 다른 IP에서 막히는지 확인.
4. NACL에서 1024–65535 응답 규칙을 지워 보고 무슨 일이 생기는지 기록(무상태 방화벽 이해).
5. `terraform destroy` → cost.md의 종료 확인 명령.

### 6. 장애 대응 연습 (로컬)
- 네트워크 끊김: `sync-check`의 offline 시나리오처럼 서버를 끄고 앱 상태가 offline/재시도 시각으로 바뀌는지.
- 토큰 만료: 짧은 TTL 토큰으로 401 → signed-out 상태.
- 충돌: 두 기기에서 같은 옷을 고치고 conflict가 보관되는지.
