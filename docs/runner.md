# 실행기

`web/src/runner/types.ts` 의 `Runner` 계약. 구현은 갈아 끼운다.

```ts
compile(source, level) → { diagnostics, compiled? }   // 오류가 있으면 compiled 없음
run(compiled, level, { wallMs }) → Trace               // wallMs 를 넘기면 끊고 end.reason = "timeout"
warmUp?()                                              // 화면이 뜨는 동안 빈 코드를 한 번 컴파일
```

| 구현 | 어디서 | 시간 한도 |
|---|---|---|
| `TeaVmRunner` (`teavm-runner.ts`) | 브라우저. 컴파일 Worker(javac+TeaVM, 계속 떠 있음) + 실행마다 새 Worker | 실행 Worker 를 `terminate()` |
| `JvmRunner` (`node/jvm-runner.ts`) | Node. 상주 JVM(`TraceServer`) 하나가 javac·실행을 맡는다(엔진 클래스 폴더 필요) — 계약 시험의 기준 | 서버를 죽이고 다음 요청이 새로 띄움 |
| `NodeTeaVmRunner` (`node/node-teavm.ts`) | Node. Worker 없이 같은 TeaVM 도구 | 못 건다 |
| `ServerRunner` (`server-runner.ts`) | 백엔드의 별도 JVM(`POST /api/runner/run`). 로그인한 계정만 | 서버가 단계의 `timeLimitMs` 로 건다 |

## 기본 실행기 선택

설치 설정 `DUNGEON_RUNNER`(`teavm` 기본 · `server`)를 백엔드가 `GET /api/config`(로그인 전에도 읽힘) 로 알려 주고, `main.ts` 가 `chooseRunner`(`runner/choose.ts`)로 한 번 읽어 `Runner` 하나를 만든다. 게임 코드(`App`·`playOnce`)는 `Runner` 계약만 보고 종류를 모른다. 설정을 못 읽거나 모르는 값이면 브라우저(TeaVM). `brand.json` 에는 두지 않는다. 기본이 브라우저인 까닭: 데운 뒤 CPU 4배 감속 첫 컴파일이 2초를 넘을 때만 서버를 기본으로 삼기로 했다(#2·#10 의 측정).

## 서버 실행기의 속

```mermaid
sequenceDiagram
    participant W as 화면(ServerRunner)
    participant S as 백엔드(RunnerController)
    participant J as 자식 JVM(JudgeCli)
    W->>S: POST /api/runner/run {levelId, code}
    S->>S: 로그인 확인 · 한 사람 한 건(아니면 429) · 코드 길이(413)
    S->>J: 빈 환경·-Xmx128m·보안 관리자, 자리 대기(동시 3개, 아니면 503)
    J->>J: 컴파일 → 클래스 허용 목록 → 초기화·생성자 → Simulation.run
    J-->>S: judged(Trace) · compile-error · forbidden
    S-->>W: 결과 JSON 그대로
```

- 컴파일과 실행이 서버에서 한 번에 끝나서 `compile` 이 Trace 를 쥐고 `run` 은 그것을 돌려준다(`RunLimits.wallMs` 는 안 쓴다).
- 격리는 진도 재판정(`docs/progress.md`「판정 격리」)과 같은 자식 JVM·같은 동시 상한(`dungeon.judge.concurrency`)을 쓴다. 이 길은 진도를 적지 않는다.
- 응답: `{"status":"judged","trace":{…}}` · `{"status":"compile-error","diagnostics":[{line,message}]}` · `{"status":"forbidden","classes":[…]}`. 시간 한도(단계의 `timeLimitMs`, 클래스 초기화·생성자 포함)를 넘으면 `end.reason = "timeout"` 인 Trace. 로그인 안 함 401 · 없는 단계 404 · 코드 너무 김 413 · 입구가 거절하는 글 422(`{"message": …}`, 역슬래시 + `u` 또는 허용 글자 밖의 글자 — `docs/student-api.md` 「코드 입구 글자 제한」) · 이미 실행 중 429 · 자리가 안 남 503.
- 계약 시험: 백엔드 `RunnerApiTest.serverTraceEqualsDirectJvmTrace` 가 서버가 돌려준 Trace 를 같은 코드를 JVM 에서 직접 돌린 Trace 와 글자까지 비교한다(기본은 열 번째 단계마다, `RUNNER_CONTRACT_EVERY=1` 이면 모든 단계). 막히는 코드(파일·소켓·프로세스·`System.exit`·반사·스레드)·무한 루프·메모리 폭주도 같은 시험이 본다.
- 부하 시험: `node scripts/load/runner-load.mjs <주소> [학생 수] [단계]`.

## TeaVM 구현의 속

- 자산 `web/public/teavm/`(gitignore): `npm run prepare:runner` 가 teavm-javac 산출물을 받아 SHA-256 으로 확인하고(받는 곳은 teavm.org 하나, 해시·판은 `scripts/runner-version.json`), 엔진 소스 묶음 `engine-sources.json` 을 만든다. `npm run build` 앞에서 저절로 돈다.
- 컴파일마다 엔진 소스 + 학생 소스 + 진입점(`RunnerMain`, 단계 JSON 이 문자열로 박힘)을 javac 로 컴파일하고 TeaVM 으로 wasm 을 만든다. wasm 의 stdout 한 줄이 Trace JSON 이다.
- 엔진 소스 중 브라우저에 없는 것은 `engine/src/browser/java/` 의 대역이 같은 경로를 덮는다: `JvmLines`(호출 스택 줄 번호 → 늘 -1), `Concepts`(JavaParser 가 브라우저에 없다).
- 브라우저는 `Simulation.runInline`(스레드 없음)을 부른다. 진입점은 학생 클래스를 `() -> new <이름>()` 공급자로 넘긴다 — 세계 변형(`docs/level-format.md`)이 있는 단계는 같은 wasm 안에서 기본 판 뒤에 변형 판마다 새 인스턴스로 다시 돌 뿐 컴파일은 한 번이다.
- 줄 번호: 스택에서 못 읽으니 컴파일 전에 `instrument.ts` 가 `<이름>.step()` · `turn` · `turnLeft` · `turnRight` · `rest` · `answer` 호출을 `Hero.at(<줄>, hero).step()` 으로 고친다(받는 쪽이 `h` 같은 다른 이름이어도 같고, 모험가가 아니면 `Hero.at` 이 그대로 돌려준다)(주석·문자열 안은 그대로, 줄바꿈은 안 늘린다). 모험가면 다음 행동 한 번의 줄을 기억한다. 줄은 `compile` 에 넘긴 소스 기준(첫 줄 = 1, 컴파일 오류 줄과 같다)이고 메서드·이벤트 핸들러 안의 호출도 같다. 받는 쪽이 `a.b` 꼴 이름이 아닌 식(`get(x).step()`)이면 -1 이다.
- 코드 별: 진입점이 학생이 쓴 원문(줄 번호를 넣기 전)을 `runInline` 에 문자열로 넘기고, 브라우저용 `Concepts` 대역이 낱말 분석기 `LexConcepts`(JDK 만)로 개념·줄 수를 읽는다. JVM 은 JavaParser(`Concepts`). 두 분석기가 같은 답을 내는지는 `ConceptsParityTest`(모든 단계 답안 + 주석·문자열·do-while·switch 식·람다 같은 까다로운 조각)가 보고, Trace 의 별 전체는 아래 계약 시험이 비교한다.

## 계약 시험

`npm run test:runner`(`web/contract/` — `contract-suite.ts` 를 세 조각 파일이 나눠 나란히 돈다, 단위 시험 `npm test` 와 따로 — 엔진 클래스가 필요하다. 먼저 `./gradlew :engine:testClasses`): `levels/` 의 모든 단계의 모범 답안·순진한 풀이에서 TeaVM 의 Trace 가 JVM 의 Trace 와 같다(줄 번호까지 같다). 끝난 이유 넷(탈출·미도달·턴 한도·예외)과 컴파일 오류 줄도 비교한다. 새 실행기는 같은 시험을 통과해야 한다(서버 실행기는 위 백엔드 시험).

`web/e2e/runner.spec.ts`(Playwright): `while(true)` 가 주 스레드를 멈추지 않고 한도 안에 시간 초과로 돌아온다.

## 재측정

`node web/scripts/measure-warm.mjs` — 주 스레드에서 CPU 4배 감속(CDP 감속은 Worker 에 안 걸린다), 새 컨텍스트마다 3회.

## 산출물의 출처

`runner-version.json` 의 `teavmJavacCommit` 하나가 실행기 산출물과 설치 묶음의 소스(`scripts/install/stage.mjs`)의 판이다. 고정 커밋의 소스를 JDK 25 로 직접 빌드하면 `compiler.wasm`·`compiler.wasm-runtime.js`·`runtime-classlib-teavm.bin` 이 받는 파일과 바이트까지 같고, `compile-classlib-teavm.bin` 은 클래스 항목 순서만 다르다(압축 푼 내용의 바이트 분포 해시가 같다). 그 기록이 `build` 칸이고 `web/test/runner-provenance.test.mjs` 가 실제 산출물과 대조한다. 다시 확인하거나 teavm.org 에서 못 받을 때: `node web/scripts/build-runner.mjs [--install]` (`RUNNER_JAVA_HOME` = JDK 25). 판을 올리면 이 스크립트가 보여 주는 값으로 `files`·`build` 를 같이 바꾼다.
