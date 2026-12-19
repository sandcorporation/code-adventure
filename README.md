# Turn-based dungeon game for learning Java (working title)

- 학원 서버에 설치: 릴리스(<https://github.com/sandcorporation/code-adventure/releases>)의 설치 묶음 `dungeon-install-<버전>.zip` 을 풀고 `docs/install.md`(묶음 안에는 `INSTALL.md`)를 따른다.
- 개발 규칙은 `CLAUDE.md`, 형식은 `docs/` 를 본다.

## 개발 길잡이

필요한 도구: JDK 21(없으면 Gradle toolchain 이 홈 아래로 받는다) · Node 22 · git. Docker 는 설치본 길(`scripts/install/e2e.sh`)에만 쓴다.

```sh
# 엔진·단계 시험
./gradlew :engine:test
./gradlew :engine:test --tests 'kr.sandcorp.dungeon.LevelsTest'   # 단계 파일 시험만

# 화면 개발 서버: 실행기(브라우저에서 컴파일하는 TeaVM 산출물)를 먼저 만든다
cd web && npm ci
npm run prepare:runner                 # 처음 한 번. 엔진·단계를 고치면 다시
npm run dev                            # http://localhost:5173/#/level/level-001
npm run dev -- --port 5174             # 포트 바꾸기
                                       # 루트 brand.json 을 바꾸면 dev 서버를 다시 띄운다(vite 설정이 시작할 때 한 번 읽는다)

# 로그인·진도 서버(선택): 화면의 /api 는 8080 으로 간다. 다른 주소는 DUNGEON_API 로
./gradlew :backend:bootRun
DUNGEON_API=http://localhost:9090 npm run dev
```

시험 명령:

| 닿는 곳 | 명령 |
|---|---|
| engine · levels | `./gradlew :engine:test` |
| backend | `./gradlew :backend:build` |
| web | `cd web && npm run build && npm test` (화면 시험 `npm run e2e`) |
| 실행기 계약(TeaVM == JVM) | `./gradlew :engine:testClasses` 뒤 `cd web && CONTRACT_SAMPLE=5 npm run test:runner` (엔진 클래스 경로 `engine/build/test-classpath.txt` 를 앞 명령이 만든다) |
| assets | `cd assets && npm ci && npm test && npm run check` |
| 저장소 규칙 | `./gradlew :test` |

단계를 고치는 길은 `docs/level-format.md` 맨 위, 학생 API 는 `docs/student-api.md`.
