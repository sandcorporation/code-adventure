# 저장소 규칙

턴제 던전 Java 학습 게임(가제). 제품 이름은 `brand.json` 한 곳에서만 읽는다 — 화면·문서·코드에 이름 문자열을 쓰지 않는다(`RepoRulesTest` 가 `brand.json` 의 값을 읽어 다른 곳에 있으면 막는다 — 이름을 바꿀 때는 `brand.json` 만 고친다). 패키지·이미지·DB 이름은 `kr.sandcorp.dungeon`.
이야기 글·이름(악당·책·장소·보스·층 사이 글·본편 끝 글)과 꾸미기 문턱은 루트 `story.json` 한 파일에만 둔다 — 화면 코드에 글자를 쓰지 않는다(`web/test/story.test.ts` 가 막는다).
스펙은 이슈 #1, 티켓은 그 하위 이슈.

## 흐름
PR 을 열지 않는다(`release.yml` 의 `pull_request` 트리거는 설치 파일을 만지는 예외 PR 에서 이미지를 만들어 보는 자리다). 티켓마다 이 순서로 main 에 바로 push 한다:
1. 바뀐 코드에 닿는 시험만 로컬에서 돈다(아래 「시험 명령」). 전체 묶음은 Actions 가 돈다.
2. `git fetch origin && git rebase origin/main` → `git push origin HEAD:main`. 거절되면 다시 rebase 해서 push. 강제 push 없음.
3. 커밋 본문에 `Closes #<티켓>`.

CI 가 빨강이면 `gh run list -R sandcorporation/code-adventure` → `gh run view <run> --log-failed` 로 실패 줄부터 읽는다. `full-check` 가 빨개지면 그 run 의 잡 요약에 「마지막 초록 이후 커밋」이 있다.

## 모듈 지도
| 폴더 | 내용 | 기댈 수 있는 곳 |
|---|---|---|
| `engine/` | 규칙 엔진, 순수 Java(패키지 `kr.sandcorp.dungeon`). 입력 = 단계 + 학생 클래스, 출력 = Trace | JDK 와 javaparser-core 하나(코드 별 개념 판정용 구문 분석기, `engine/build.gradle.kts`) |
| `backend/` | Spring Boot(SQLite 는 뒤 티켓) | engine |
| `web/` | Vite + TypeScript. 시험용 기록 `web/fixtures/` 는 손으로 만들지 않는다 — 실마리·보스방 기록은 `./gradlew :engine:testClasses` 뒤 `node --experimental-strip-types scripts/record-fail.ts`(사용법은 파일 머리), Trace 는 `UPDATE_FIXTURES=1 ./gradlew :engine:test --tests "*TraceFixtureTest"`. 컴파일 진단 원문(javac)은 `node scripts/prepare-runner.mjs` 뒤 `node --experimental-strip-types scripts/record-diagnostics.ts`(경우 목록 `scripts/diagnostics-cases.json`, 결과 `web/fixtures/diagnostics/`). Node 22(`.nvmrc`) | Trace JSON·단계 JSON 형식만 |
| `levels/` | `level-NNN.json` + `.solution.java` + `.naive.java` 한 벌씩, 층별 지도 문법 `map-grammar.json`, 열림 판정 표 `unlock-cases.json`(web·backend 시험이 같이 돈다), 단계 JSON 스키마 `level.schema.json` | — |
| `assets/` | 에셋 파이프라인(`assets.yaml` → 생성기 → 정규화 → 검사). 결과 `web/public/assets/`, 팩 목록 `THIRD_PARTY_NOTICES.md`. 에셋을 바꾸면 `cd assets && npm run build` 로 다시 만들어 결과까지 커밋. 효과음은 `assets.yaml` 의 `sounds`(Kenney CC0, 결과 `web/public/assets/sounds/`, 소리만 다시 만들 때 `npm run build:sounds`)이고 게임은 ID 로만 부른다. 장소별 지금 모형·교체 후보 표는 `assets/replace-candidates.md` | — |
| `docs/` | `trace-format.md`, `level-format.md`, `level-map-baseline.md`(단계 지도 기준선·곡선 위반 수, `./gradlew :engine:levelBaseline` 로 다시 씀) | — |
| `scripts/ci/` | 워크플로가 부르는 스크립트 | — |
| `scripts/install/` | 설치 묶음 만들기·검사(`make-bundle.sh`, `e2e.sh`, 제3자 목록 대조 `third-party.test.mjs`) | — |
| `scripts/check-isolation.sh` · `scripts/load/` | 컨테이너 격리 실검사(`<이미지>` 를 띄워 비루트·읽기 전용·상한을 본다) · 실행기 부하 측정 | 이미지 · web |
| `scripts/variants/` | 세계 변형 검사기(`check.sh 121 124-130 [--worlds]`) | engine 클래스 |
| `deploy/` | 설치본 `compose.yaml`·`env.example`(컨테이너 상한·첫 관리자·포트) | 이미지 |
| `Dockerfile` | 설치본 이미지 하나: 화면 정적 파일 + 백엔드. 실행기 산출물은 빌드 문맥에서 받는다 | web·backend 빌드 결과 |
| `src/test/` | 루트 프로젝트의 저장소 규칙 시험(`RepoRulesTest`: 제품 이름은 `brand.json` 한 곳) | — |
| `licenses/` · `THIRD_PARTY_NOTICES.md` | 제3자 고지·팩 라이선스(설치 묶음에 실린다) | — |

`levels/` 에 단계 한 벌을 더하면 `LevelsTest` 가 저절로 시험한다(모범 답안 3별·순진한 풀이 2별 이하).

## 시험 명령
| 닿는 곳 | 명령 |
|---|---|
| engine · levels | `./gradlew :engine:test` (한 단계만: `--tests 'kr.sandcorp.dungeon.LevelsTest'`) |
| backend | `./gradlew :backend:build` |
| web | `cd web && npm ci && npm run build` (타입 검사 포함) · `npm test`(단위 시험: `web/test/` 에 두면 CI 가 저절로 돈다, 워크플로를 고치지 않는다) |
| assets | `cd assets && npm ci && npm test && npm run check` (팩 받기·전체 재생성은 `npm run build`) |
| 렌더 성능(fps·삼각형·draw call, 결과 `docs/render-performance.md`) | `cd web && node scripts/render-bench/render-bench.mjs --sizes 29x17 --gl sw` |
| 저장소 규칙(제품 이름 grep) | `./gradlew :test` |
| 설치본 길(Docker, 학생·강사 끝까지) | `./gradlew runtimeDeps && scripts/install/e2e.sh`(묶음을 만들어 그 묶음만으로 띄우고 `web/install/` 시험을 돈다. 이미지가 없으면 `docker build` 부터라 오래 걸린다. 끝나면 `down -v`. 단계 사진은 `SHOTS_DIR`) |

web 의 node 시험(`npm test`·`npm run test:runner`)은 `package.json` 에서 힙 3GB 를 걸고, `npm test` 는 파일·시험 하나 30초 `--test-timeout` 도 건다(최장 단위 시험 0.6초). 실행기 계약(`test:runner`)은 한 파일이 단계 수백 개를 도는 하나의 시험으로 세어져(CI 에서 60초 한도로 세 파일이 모두 timeout) 시간 한도를 걸지 못한다. 동기로 도는 컴파일이 멈추면 시간 한도는 끊지 못하니, 실행기를 직접 부르는 시험을 새로 돌릴 때는 `systemd-run --user --scope -p MemoryMax=2G timeout 120 …` 안에서 돈다. `assert.equal` 에 wasm 같은 큰 `Uint8Array` 를 든 객체를 넘기지 않는다(실패하면 diff 를 만들다 수 GB 를 먹는다).

화면 시험(`web/e2e/`)은 워커 둘이 파일 단위로 나란히 돈다. 그래서 파일마다 제 계정·반 이름을 쓰고 원장(owner) 비밀번호·다른 파일이 만든 목록 개수에 기대지 않는다. 반·계정 준비와 로그인은 화면을 열지 않고 `e2e/support/api.ts`(서버 API)로 한다. 단계 화면은 소프트웨어 GL 이라 열어 두기만 해도 CPU 를 먹어, 재생 중이 아닐 때 프레임을 줄인다(`frameThrottle`, 프레임 간격을 재는 시험만 `test.use({ frameThrottle: false })`). CI 는 `SHOTS_DIR` 없이는 증빙 사진을 찍지 않는다. 컴파일 결과는 워커 둘이 디스크(실행마다 따로인 임시 폴더)로 나눠 쓴다.

JDK 21 이 필요하다(Gradle toolchain 이 홈 아래로 받는다).

## CI (`.github/workflows/`)
잡 한도 `timeout-minutes: 10`(멈춘 잡만 끊는 안전선).

| 워크플로 | 때 | 잡 · 명령 |
|---|---|---|
| `push-check` | main push | `plan`(바뀐 모듈 판정, `scripts/ci/changed-modules.sh`) → `engine` `:engine:test` · `backend` `:backend:build` · `web` `npm ci && npm run build && npm test` · `assets`(`assets/`·`THIRD_PARTY_NOTICES.md` 가 바뀔 때) `npm test && npm run check` · `runner`(아래) · `repo-rules` `:test` + `runtimeDeps` + `node --test scripts/install/third-party.test.mjs`(늘 돈다) → `result` |
| `full-check` | `schedule` 30분 · `workflow_dispatch`(`force` 로 건너뛰기 무시). 브랜치 시험은 `gh workflow run full-check --ref <브랜치>` 로만(입력 `ref` 없음 — 잡이 그 브랜치 sha 를 받고, 브랜치 run 은 늘 전체를 돌며 「마지막 초록」에 안 센다) | `gate`(마지막 초록 커밋과 같으면 건너뜀, `scripts/ci/last-green.sh`) → `engine` `backend` `web`(위와 같은 명령 + Playwright `npm run e2e`) `assets` `runner` `repo-rules` `install`(아래) → `full-check`(이 잡이 success 인 run 만 「마지막 초록」) · 빨강이면 `failure-report` 가 마지막 초록 이후 커밋 목록을 잡 요약에 남김 |
| `release` | `v*` 태그 · 설치 파일(`Dockerfile`·`deploy/`·`scripts/install/`·`licenses/` 등)을 건드리는 PR | `bundle`(설치 묶음 zip) → `image`(ghcr.io 이미지, PR 에서는 만들어만 본다) → `publish`(태그일 때만 릴리스에 묶음 붙임). |

`install` 잡(`full-check` 만): 이미지를 만들고 설치 묶음만으로 Docker 에 띄워 `web/install/install.spec.ts` 를 돈다(학생 1단계·F10·힌트, 강사 반 진도·호출). 단계 사진은 run 의 `install-shots` 산출물.

`runner` 잡(실행기 계약 시험 `npm run test:runner`, `web/contract/`, 엔진 클래스가 필요): 단계 하나가 CI 에서 컴파일 4초라 push-check 는 `CONTRACT_SAMPLE=5`(다섯 단계마다 하나), full-check 는 모든 단계(잡 한도 30분)를 돈다. 로컬은 `CONTRACT_SAMPLE` 로 줄여 돌린다.
