# Turn-based dungeon game for learning Java (working title)

- 학원 서버에 설치: 릴리스(<https://github.com/sandcorporation/code-adventure/releases>)의 설치 묶음 `dungeon-install-<버전>.zip` 을 풀고 `docs/install.md`(묶음 안에는 `INSTALL.md`)를 따른다.
- 개발 규칙은 `CLAUDE.md`, 형식은 `docs/` 를 본다.

## 개발 길잡이

필요한 도구: `./gradlew` 를 돌릴 JDK(`JAVA_HOME` 이나 `PATH` 의 `java`, 아무 판이나 된다 — 없으면 첫 줄에서 「JAVA_HOME is not set」으로 멈춘다). 빌드·시험용 JDK 21 은 Gradle toolchain 이 홈 아래로 받는다 · Node 22(저장소 루트 `.nvmrc`, `web/package.json` 의 `engines`) · git. Docker 는 설치본 길(`scripts/install/e2e.sh`)에만 쓴다.

`npm ci` 가 `npm warn install-scripts … esbuild@… (postinstall: node install.js)` 같은 경고를 낼 수 있다(새 npm 이 패키지의 설치 스크립트를 기본으로 막는다는 알림, 막힌 목록은 `npm install-scripts ls`). esbuild 는 플랫폼별 실행 파일이 패키지에 들어 있어 스크립트 없이도 `npm run build`·`npm run dev` 가 되니 무시한다. 빌드가 `esbuild` 를 못 찾는다고 실패할 때만 `npm install-scripts approve esbuild`(경고가 없는 npm 에서는 필요 없다).

```sh
# 엔진·단계 시험
./gradlew :engine:test
./gradlew :engine:test --tests 'kr.sandcorp.dungeon.LevelsTest'   # 단계 파일 시험만

# 화면 개발 서버: 실행기(브라우저에서 컴파일하는 TeaVM 산출물)를 먼저 만든다
cd web && npm ci
npm run prepare:runner                 # 처음 한 번. 엔진·단계를 고치면 다시
npm run dev                            # http://localhost:5173/#/level/level-001 (1층. 21번부터는 2층: level-021 … 층마다 20개, 스무 번째가 보스방)
npm run dev -- --port 5174             # 포트 바꾸기
                                       # 루트 brand.json 을 바꾸면 dev 서버를 다시 띄운다(vite 설정이 시작할 때 한 번 읽는다)
                                       # 모형을 다시 만들면(cd assets && npm run build) dev 서버도 다시 띄운다 — 켜 둔 서버와 열어 둔 화면은 옛 모형을 쥐고 있다

# 로그인·진도 서버(선택): 화면의 /api 는 8080 으로 간다. 다른 주소는 DUNGEON_API 로
# 첫 관리자: 환경 변수로 정한다(비밀번호는 8자 이상, 기본값 없음 — 비우면 만들지 않는다). 처음 띄울 때만 만든다.
# 비밀번호는 명령줄에 쓰지 않고 읽어서 넘긴다(셸 기록·프로세스 목록에 남지 않게)
read -rs -p "관리자 비밀번호: " DUNGEON_ADMIN_PASSWORD && export DUNGEON_ADMIN_PASSWORD
DUNGEON_ADMIN_USERNAME=owner DUNGEON_ACADEMY_NAME=<학원 이름> ./gradlew :backend:bootRun
# 8080 을 다른 것이 쓰면 서버 포트를 바꾸고(SERVER_PORT) 화면에 같은 주소를 알린다
SERVER_PORT=9090 DUNGEON_ADMIN_USERNAME=owner ./gradlew :backend:bootRun
DUNGEON_API=http://localhost:9090 npm run dev
```

**단계 JSON(`levels/level-*.json`)을 고치면 백엔드를 다시 띄운다.** 서버 판정은 시작 때 jar 리소스로 복사한 단계를 읽어서(`backend/build.gradle.kts` 의 `bundleLevels`), 띄워 둔 채 고치면 화면은 새 지도인데 서버 판정은 옛 단계로 돈다(모범 답이 0별로 나오고 카드 줄 수도 옛 값이 된다).

백엔드 없이 `npm run dev` 만 띄우면 콘솔에 `/api/config`·`/api/session` 500(개발 서버가 백엔드에 못 닿았다는 오류)이 늘 난다 — 정상이다. 화면은 서버가 없으면 로그인 없이 브라우저 안 실행기·브라우저 저장으로 돈다.

시험 명령:

| 닿는 곳 | 명령 |
|---|---|
| engine · levels | `./gradlew :engine:test` |
| backend | `./gradlew :backend:build` |
| web | `cd web && npm run build && npm test` (화면 시험 `npm run e2e`) |
| 실행기 계약(TeaVM == JVM) | `./gradlew :engine:testClasses` 뒤 `cd web && CONTRACT_SAMPLE=5 npm run test:runner` (엔진 클래스 경로 `engine/build/test-classpath.txt` 를 앞 명령이 만든다) |
| assets | `cd assets && npm ci && npm test && npm run check` (팩 받기가 429 로 막히면 다시 돌리거나 `assets/vendor/kaykit/<팩>.zip` 에 직접 받아 둔다. `assets/replace-candidates.md` 표는 만들어지지 않는다 — 모형을 바꾸면 손으로 같이 고친다) |
| 저장소 규칙 | `./gradlew :test` |

단계를 고치는 길은 `docs/level-format.md` 맨 위, 학생 API 는 `docs/student-api.md`.

화면 시험용 기록(`web/fixtures/`)은 실제 엔진으로 다시 만든다: 실마리·보스방 실패 기록은 `./gradlew :engine:testClasses` 뒤 `cd web && node --experimental-strip-types scripts/record-fail.ts <단계 id> <이름> <코드 파일|-> [출력 폴더]`, 단계 한 벌의 Trace 는 `UPDATE_FIXTURES=1 ./gradlew :engine:test --tests "*TraceFixtureTest"`.
