# BELLO Linux·컨테이너 실행 환경 (Engineering Lab)

작성 2026-12-09. **검증 구분**: 🐳 로컬 Docker(클라우드 Linux VM, Ubuntu 24.04 x86_64, Docker 29.9 / Compose 5.7)에서 실행·테스트함 · 🍎 Mac Docker Desktop 미검증 · ☁️ AWS 미검증(리소스 0개 생성).

## 1. 감사 결과: 무엇이 이미 있었나

| 구성 요소 | 원래 위치 | 이번 결정 |
| --- | --- | --- |
| 웹 앱(React/Vite) | Vercel 정적 배포 | 그대로. 컨테이너에서는 nginx가 같은 빌드를 서빙(로컬·EC2 실습용) |
| 날씨·상품·쇼핑 API | Vercel Functions(`api/*.js`, Node `(req,res)`) | **코드 그대로** API 컨테이너에 연결 |
| 동의 기반 LLM 프록시 | `api/llm/[...route].js` (SSE) | 그대로 연결, nginx 무버퍼 경로 |
| 동기화 | `core/sync` + Lambda 핸들러(DynamoDB 어댑터), 메모리 스토어 | **같은 핸들러**에 Postgres 어댑터(`server/runtime/db.ts`)만 추가 |
| 에이전트 | 기기 안 TypeScript(`agent/outfitAgent.ts`) | **같은 코드**를 워커 작업(`agent.outfit`)으로 실행 |
| 비전·랭킹 학습·LLM 추론 | 기기(WASM/WebGPU/Vision/Core ML, Mac 로컬 모델) | 컨테이너로 옮기지 않음(§6) |
| Terraform(Production·Lab) | `infra/terraform` (apply 안 함) | Lab 호스트 설계를 이 스택 배포 대상으로 사용 |
| Docker | 없음 | 새로 작성 |

## 2. 컨테이너 경계: Modular Monolith + Worker

```
host 127.0.0.1:8088
   │  (edge 네트워크)
 proxy  nginx · 웹 정적 파일 · /api /sync /jobs 라우팅 · 속도 제한 · SSE 무버퍼
   │  (app 네트워크)
 api    Node 22 · 한 프로세스: sync · jobs · weather/product/shopping · llm 프록시 · health
   │  (data 네트워크, internal: 바깥으로 나가는 경로 없음)
 worker 같은 이미지, `worker` 역할 · 에이전트 실행 · 재시도·취소·복구
 db     Postgres 16 · 볼륨 pgdata
```

- **이미지 하나, 역할 둘**(api/worker): 코드·의존성을 한 번만 빌드하고, 장시간 작업이 API 응답을 막지 않게 프로세스만 나눈다.
- 나누지 않은 것: Vision·ML 추론·LLM·MCP·수집기를 별도 서비스로 쪼개지 않았다. 1인 규모에서 서비스마다 배포·로그·헬스체크·버전 호환을 관리하는 비용이 이점보다 크다. 실제로 무거워지는 작업이 생기면 **작업 종류(kind)를 추가**하고, 필요하면 그 kind만 다른 워커 이미지로 뺀다.
- MCP 서버는 stdio 로컬 도구라 네트워크 서비스로 만들 이유가 없다.

## 3. 이미지 (`infra/docker/runtime.Dockerfile`, `db.Dockerfile`)

| 항목 | 적용 |
| --- | --- |
| Multi-stage | `node`(Node 바이너리) → `build`(npm ci + vite build + 서버 번들) → `runtime` / `proxy` |
| 실행 이미지 내용 | Node 바이너리 + `server.mjs` 한 파일(328 KB). npm·소스·devDependencies 없음 |
| 의존성 고정 | `package-lock.json` + `npm ci`, Node 22.23.5를 npm 레지스트리 배포본에서 받아 **sha512 무결성 검증** |
| 빌드 캐시 | apt·npm 캐시 마운트, lock 파일 먼저 복사 후 설치(소스 변경 시 의존성 층 재사용) |
| Non-root | api/worker uid 10001, nginx www-data(8080), Postgres postgres |
| PID 1 | tini: SIGTERM 전달·좀비 수거 → `docker stop`이 graceful shutdown으로 이어짐 |
| Health | `/healthz`(살아 있음), `/readyz`(DB까지 일할 수 있음), nginx `/nginx-health`, `pg_isready` |
| Secret | `.secrets/`(git 제외, 0440, gid 10001) → `/run/secrets/*`, 앱은 `*_FILE`로 읽음. `docker inspect`에 비밀값이 없음 |
| 읽기 전용 | api·worker·proxy `read_only: true` (proxy는 /tmp만 tmpfs) |
| 자원 상한 | proxy 128M, api·worker 384M, db 512M |
| 로그 | json-file 10MB × 3 회전. 접근 로그에 쿼리 문자열·본문 없음 |

크기(압축 전): base 144MB, runtime 318MB(Node 바이너리 120MB), proxy 322MB, db 620MB. 베이스를 slim/distroless로 바꾸면 줄일 수 있지만 이번엔 Mac·EC2·이 랩에서 같은 Ubuntu 24.04를 쓰는 재현성을 우선했다.

**ARM64**: Dockerfile은 `TARGETARCH`로 `node-linux-arm64`/`x64`를 고른다(두 배포본 모두 레지스트리에 있음 확인). 이 랩에는 arm64 에뮬레이션이 없어 **arm64 빌드·실행은 미검증**. Apple Silicon Mac에서는 기본이 arm64이므로 `npm run infra:build`가 곧 arm64 검증이다. Graviton(t4g)도 arm64라 Mac에서 만든 이미지를 그대로 쓸 수 있다.

## 4. 네트워크와 Reverse Proxy

- 공개 포트는 **proxy 하나, 127.0.0.1에만**. db·api는 호스트에서 접근 불가(테스트로 확인).
- `data` 네트워크는 `internal: true` → worker·db는 인터넷으로 나갈 수 없다(worker에서 외부 fetch 실패 확인). api만 `app`에도 붙어 날씨·상품 조회가 가능.
- 서비스 이름 DNS: nginx는 `resolver 127.0.0.11 valid=10s`로 `api`를 다시 찾는다 → api 컨테이너가 새 IP로 재시작돼도 nginx 재시작 불필요.
- nginx 경로별 설정: `/api/llm/` `proxy_buffering off` + 120초(스트리밍), `/sync/` 8MB 본문, `/jobs` 즉시 응답(작업은 워커가), 나머지 1MB·30초. 속도 제한: 작업 생성(POST)만 2 r/s, 조회는 20 r/s.
- **SSE 실측**: 테스트용 스트리밍 서버(`llm-stub`, 모델 아님) → api → nginx → 클라이언트. 첫 조각 28–32ms, 9개 조각이 2.4초에 걸쳐 도착 = 버퍼링 없음.
- HTTPS: 로컬은 HTTP(루프백). EC2에서는 같은 nginx에 인증서를 붙이거나(Let's Encrypt) 앞단에 ALB를 둔다 — ALB는 시간당 과금이라 Lab에서는 쓰지 않는다.

## 5. 데이터 영속성

| 데이터 | 저장 위치 | 컨테이너 삭제 시 |
| --- | --- | --- |
| 동기화 레코드·충돌·작업 상태·작업 큐 | Postgres(`pgdata` 볼륨) | 유지 (`compose down` → `up` 후 확인) |
| 앱 원본 데이터 | 여전히 **기기 IndexedDB/localStorage** | 영향 없음 |
| 이미지·모델 파일 | 이번 범위에서 서버에 두지 않음 | — |
| 로그 | 컨테이너 로그(회전) | 삭제됨(의도). 장기 보관은 EC2에서 CloudWatch |

- 볼륨을 지우는 명령은 `docker compose down -v`뿐이다. 스크립트·문서 어디에도 쓰지 않았다.
- 마이그레이션은 `CREATE ... IF NOT EXISTS`만 쓴다(재시작이 데이터를 지우지 않음).
- 테스트는 샘플 옷장과 `[테스트]`·`lab-*` 아이디만 쓴다.
- 백업(EC2): `docker compose exec db pg_dump -U bello bello | gzip > /srv/bello/backups/$(date +%F).sql.gz`. **복원 리허설은 아직 안 함.**

## 6. AI 실행 위치

| 방식 | BELLO에서 | 이유 |
| --- | --- | --- |
| 규칙·랭킹 에이전트(TS) | 기기 + 워커 컨테이너 | CPU 수 ms(워커 측정 4–13ms) |
| ONNX/WASM·WebGPU 비전 | 기기(브라우저) | 사진을 서버로 보내지 않음 |
| Core ML·Vision·Foundation Models | iPhone 네이티브 | 컨테이너에서 불가 |
| MLX·Metal | Mac 네이티브 | **Linux 컨테이너는 Metal을 쓸 수 없다**(Docker Desktop은 Linux VM) |
| llama.cpp / Ollama | Mac에서 네이티브로 실행 → 컨테이너가 `host.docker.internal`로 호출 | GPU 가속 유지. compose에 `extra_hosts` 설정 |
| GPU 컨테이너 | 하지 않음 | 비용. 필요성 없음 |

Mac 연결 방법: Ollama를 Mac에서 켜고 `LLM_BASE_URL=http://host.docker.internal:11434/v1 LLM_API_KEY=ollama LLM_MODEL=<모델> docker compose up -d`. **Mac 로컬 모델 추론 속도·메모리는 미측정**(이 랩에 Mac GPU 없음).

## 7. 작업 큐와 Worker (`server/runtime/jobs.ts`, YEIWON CORE 후보)

Postgres 테이블 하나로 구현: `FOR UPDATE SKIP LOCKED`로 한 작업을 한 워커만 잡고, **임대(lease) 30초 + 5초마다 연장**.

- 멱등성: `idem` 키가 같으면 같은 작업 반환(중복 실행 없음)
- 재시도: 2·4·8초 백오프, 최대 횟수 후 `dead`(dead-letter). 입력 오류(`PermanentError`)는 재시도 없이 `dead`
- 시간 제한: 작업 종류별(`agent.outfit` 20초)
- 취소: `POST /jobs/:id/cancel` → 대기 중이면 즉시, 실행 중이면 다음 heartbeat에 AbortSignal
- 종료: SIGTERM → 새 작업 안 잡음 → 8초 기다림 → 남은 작업을 **대기열로 돌려놓음**(실패로 세지 않음)
- 복구: 워커가 죽으면(SIGKILL·OOM) 임대가 끝난 뒤 다른/재시작된 워커가 이어받음
- 즉시 깨우기: `LISTEN/NOTIFY`. 작업 생성→완료 **1029ms → 61ms**(p50, 폴링 1초가 원인이었음)

## 8. 장애 재현 기록 (격리된 랩에서만)

`npm run infra:lab -- --drills` 28/28 통과(결과 `docs/infra/results/lab-drills.json`). 아래 1–6은 **구축 중 실제로 겪은 문제**, 7–16은 의도적 재현.

| # | 증상 | 원인 | 확인 명령 | 해결 | 재발 방지 |
| --- | --- | --- | --- | --- | --- |
| 1 | `docker pull` Forbidden | 이 환경은 Docker Hub·ECR Public·GHCR 차단, apt는 허용 | `docker pull ...` 오류 본문 | debootstrap으로 Ubuntu rootfs → `docker import`(`base/build-base.sh`) | `BASE` 빌드 인자로 베이스 교체 가능 |
| 2 | 컨테이너 안 curl `SSL certificate problem` | TLS 가로채는 프록시 CA를 컨테이너가 모름 | `curl -v` | BuildKit secret으로 CA를 **그 단계에만** 마운트 | CA가 이미지 층에 남지 않음 |
| 3 | db 재시작 반복, `cat: /run/secrets/db_password: Permission denied` | 파일 secret은 바인드 마운트라 호스트 권한(600 root) 그대로, compose의 uid/mode 무시 | `docker compose logs db` | 파일 gid 10001·0440 + `group_add` | init-secrets.sh가 권한까지 설정 |
| 4 | api `Cannot find module /app/server.mjs` | `COPY --chmod=0444`가 새로 만든 `/app` 디렉터리에도 적용 → 실행 비트 없음 | `docker run --entrypoint ls ... -la /app` | chmod 제거(root 소유 0644) | — |
| 5 | Postgres를 멈추면 api 프로세스도 죽음(502) | `pg.Pool`의 유휴 연결 `error` 이벤트 미처리 → 프로세스 종료 | `docker compose logs api` | `pool.on('error')` | db 중단 훈련이 테스트에 포함 |
| 6 | OOM 작업이 워커를 무한히 죽임 | 최종 시도 중 프로세스가 죽으면 실패 기록을 못 남김 → 계속 재수령(poison job) | `dmesg \| grep oom`, `SELECT state,attempts FROM jobs` | 임대 만료+최대 횟수 도달 작업을 `dead`로(reaper) | OOM 훈련이 테스트에 포함 |
| 7 | 작업 상태 조회가 429 | 작업 생성용 2 r/s 제한이 GET 조회에도 걸림 | 응답 HTML 확인 | POST만 heavy 제한(`map $request_method`) | — |
| 8 | 프로세스 종료(SIGKILL) | — | `docker kill -s KILL` | 임대 만료 후 자동 재수령(36초) | lease 30초 |
| 9 | 컨테이너 정지(SIGTERM) | — | `docker compose stop worker` | 작업을 대기열로 반환 → 재시작 후 완료 | stop_grace_period 15s |
| 10 | 메모리 부족 | 384M 상한 | `dmesg`: `Memory cgroup out of memory: Killed process (node)` | 재시작 정책으로 복귀, 작업은 dead | `.State.OOMKilled`는 false였다: PID 1인 tini가 아니라 자식 node가 죽었기 때문. **dmesg로 확인해야 한다** |
| 11 | 작업 시간 초과 | 1초 제한 kind | 작업 `error` 필드 | `dead` + error=timeout | kind별 timeoutMs |
| 12 | 재시도 폭주 | 항상 실패하는 작업 | `attempts` | 3회 후 dead | max_attempts·백오프 |
| 13 | DB 연결 실패 | db 중지 | `curl /readyz` | `/readyz` 503, `/healthz` 200(프로세스는 살림), db 복귀 시 자동 회복 | 시작 시 DB 대기 재시도(최대 30회) |
| 14 | Connection refused / DNS 실패 | api 중지 | `curl -i /api/runtime` | nginx가 3초 연결 제한으로 504(무한 대기 없음) | proxy_connect_timeout 3s |
| 15 | LLM 서버 실패 | 모델 서버 없음 | `/api/runtime`의 llm | 프록시가 502 + 앱은 규칙 에이전트로 동작 | 앱 폴백 유지 |
| 16 | 잘못된 환경 변수 | `DATABASE_URL` 누락 | `docker compose logs api` → `fatal DATABASE_URL is not set` | 즉시 종료(조용히 이상 동작하지 않음) | systemd `ExecStartPre`가 secret 존재 확인 |

미재현: 포트 충돌(8088이 이미 쓰이면 `Bind for 127.0.0.1:8088 failed: port is already allocated` — `BELLO_PORT=8090`으로 해결), 디스크 부족(호스트 디스크를 채우는 실험은 이 공용 VM에서 하지 않음).

## 9. Linux 호스트 운영 (`infra/docker/host/`)

- `bootstrap.sh`: Docker·compose 플러그인(버전 고정+sha256 확인), 서비스 계정 `bello`(로그인 셸 없음, sudo 없음, `/srv/bello` 0750 소유), journald 200MB 상한, systemd 유닛 설치.
- `bello-stack.service`: 부팅 시 스택 시작, 종료 시 20초 graceful stop, secret 없으면 시작 거부. `systemd-analyze verify` 통과. **실제 systemd 호스트에서 기동은 미검증**(이 랩은 systemd가 PID 1이 아님).
- 관리자 접근은 SSH가 아니라 SSM Session Manager(포트 22 닫음). `docker` 그룹은 root와 같은 권한이므로 서비스 계정만 가진다.

## 10. AWS EC2 Engineering Lab 설계 (☁️ 만들지 않음)

이미 있는 `infra/terraform/envs/lab`을 그대로 쓴다: 퍼블릭 서브넷 1개, 인터넷 게이트웨이, **NAT·ALB 없음**, 보안 그룹 인바운드는 443을 내 IP(`admin_cidr`)에서만, EC2 t4g.small(Graviton, AL2023 arm64), gp3 16GB 암호화, IMDSv2, SSM 역할, 4시간 뒤 자동 종료.

| 항목 | 단가 | 출처 |
| --- | --- | --- |
| t4g.small 서울 | 약 $0.021/시간 | 제3자 집계(devzero.io). **공식 요금표로 재확인 필요** |
| t3.small 서울(x86) | 약 $0.026/시간 | 제3자 집계(doit.com) |
| 공인 IPv4 | $0.005/시간 | aws.amazon.com/vpc/pricing (기존 cost.md) |
| gp3 | 약 $0.08/GB-월 | 기존 cost.md |

실습 1회(4시간): 약 $0.11(인스턴스 $0.084 + IPv4 $0.02) + 디스크 일할. 하루 종일 켜 두면 약 월 $20. 가장 큰 위험은 NAT Gateway(월 약 $33)와 지우지 않은 인스턴스다.

**Graviton(arm64) vs x86**: 이 스택은 순수 Node + Postgres + nginx라 arm64 호환 문제가 없다. t4g가 t3보다 약 20% 저렴. Apple Silicon에서 만든 arm64 이미지를 그대로 쓸 수 있다.

### Compose vs 단일 EC2 vs ECS

| | 로컬 Compose | 단일 EC2 + Compose + systemd | ECS(EC2/Fargate) + ECR |
| --- | --- | --- | --- |
| 지금 BELLO에 | ✅ 개발·학습 | ✅ 첫 서버 실습 | ⬜ 나중 |
| 배우는 것 | 컨테이너·네트워크 | Linux·systemd·보안그룹·IAM·로그 | Task Definition·Service·이미지 digest 배포 |
| 고정비 | 0 | 켜 둔 시간만 | Fargate는 vCPU·GB 시간, ALB를 붙이면 시간당 과금 |
| 판단 | | **다음 실습 대상** | 작업 수·사용자가 늘어 롤링 배포·자동 복구가 필요할 때 |

Kubernetes/EKS는 컨트롤 플레인만 시간당 과금이고 1인 규모에서 필요가 없어 도입하지 않는다. ECR로 갈 때는 태그(`:dev`)가 아니라 **digest(`@sha256:…`)로 배포**해 같은 이미지가 돌아가는지 보장한다.

## 11. 보안 점검

| 항목 | 상태 |
| --- | --- |
| Non-root 컨테이너 | ✅ 확인(uid 10001) |
| 공개 포트 | ✅ proxy만, 루프백만 |
| 네트워크 격리 | ✅ data internal, worker 외부 접근 불가 확인 |
| Docker socket | ✅ 어떤 컨테이너에도 마운트 안 함(테스트로 확인) |
| Secret | ✅ 파일·0440·git 제외, 이미지·inspect에 없음. AWS에서는 SSM Parameter Store/Secrets Manager |
| 로그 민감정보 | ✅ 쿼리 문자열·본문·레코드 내용 기록 안 함 |
| SSRF | ⚠️ `api/product.js`의 외부 URL 조회는 기존 검증 로직 그대로. 컨테이너 쪽 추가 방어: worker는 외부 차단. **api의 사설망(169.254.169.254 등) 차단 egress 규칙은 미구현** — EC2에서는 IMDSv2(hop limit 1)로 메타데이터 탈취를 막는다 |
| 이미지 취약점 스캔 | ⬜ 미실시(이 환경에서 스캐너 DB 다운로드 불가). Mac에서 `docker scout cves bello/runtime:dev` 또는 Trivy |
| 의존성 취약점 | `npm audit` 결과를 강제 업데이트하지 않음(기존 원칙 유지) |

## 12. 앱 화면 연결

MY 화면 설정 묶음에 **서버** 한 줄: `/api/runtime`이 실제로 돌려준 값만 표시.
- 서버 없음(Vercel·평소): "서버 없이 이 기기에서만 동작 중"
- 연결: "서버 연결됨 · 작업 n개 대기/실행 중" / DB 문제 / 처리기 꺼짐
- `자세히`를 눌러야 API·DB·처리기 수·모델·작업 상태별 개수(개발자 정보)가 보인다. 진행률 표시는 없다(가짜 진행률 금지).

## 13. 직접 해 보기 (Mac)

**Claude가 한 것**: 위 파일 작성, 클라우드 Linux VM에서 빌드·실행·장애 훈련. **예이원이 할 것**: 아래를 Mac 터미널에서.

```sh
cd ~/Developer/<bello 작업 폴더>
npm run infra:build          # Apple Silicon → arm64 이미지 (처음 5~10분)
npm run infra:up             # secret 만들고 4개 컨테이너 기동
open http://127.0.0.1:8088/?agent-preview=sample#/living/me   # MY > 서버 줄 확인
JOBS_LAB=1 docker compose up -d && npm run infra:lab -- --drills
npm run infra:down           # 끄기 (데이터 볼륨은 남음)
```

| 명령 | 해 볼 것 | 보는 원리 |
| --- | --- | --- |
| `pwd`, `ls -la`, `cd` | `.secrets` 권한 `-r--r-----` 읽기 | 소유자·그룹·기타 권한 9비트 |
| `mkdir -p`, `cp`, `mv` | 백업 폴더 만들기 | 경로·덮어쓰기 |
| `chmod 0440`, `chown`/`chgrp` | secret 권한을 600으로 바꿔 db가 왜 죽는지 재현(§8-3) | 컨테이너 사용자 uid와 파일 권한 |
| `ps aux`, `top` | `docker compose exec api ps aux` → PID 1이 tini | 프로세스 트리·시그널 |
| `free -h`, `df -h`, `du -sh` | Mac엔 `free` 없음 → `vm_stat`, 컨테이너 안에서 `free -h` | 메모리·디스크 (Mac은 BSD 계열) |
| `ss -ltnp` / `lsof -iTCP -sTCP:LISTEN` | Mac은 `lsof`, Linux 컨테이너는 `ss` | 어떤 프로세스가 어떤 포트를 듣는지 |
| `curl -i`, `dig` | `curl -i 127.0.0.1:8088/readyz`, 컨테이너 안 `getent hosts api` | HTTP 상태·서비스 이름 DNS |
| `journalctl -u bello-stack`, `systemctl status` | EC2에서만(Mac은 launchd) | 서비스 관리자 |
| `docker ps`, `logs -f`, `inspect`, `exec`, `stats` | `docker stats`로 OOM 훈련 중 메모리 상승 보기 | 컨테이너 = 격리된 프로세스 + cgroup 상한 |
| `docker compose ps/up/down/logs` | `down` 후 `up` 해도 데이터 유지 확인 | 이미지와 볼륨의 분리 |

**Mac과 Linux 차이**: Docker Desktop은 Mac 안의 Linux VM에서 컨테이너를 돌린다. 그래서 `host.docker.internal`이 필요하고, Metal/MLX는 컨테이너에서 못 쓰며, 바인드 마운트 파일 권한이 Linux와 다르게 보일 수 있다(§8-3 증상이 Mac에선 안 날 수도 있음 — 미검증).
