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
| `JvmRunner` (`node/jvm-runner.ts`) | Node. `javac` + `java`(엔진 클래스 폴더 필요) — 계약 시험의 기준 | 프로세스를 죽임 |
| `NodeTeaVmRunner` (`node/node-teavm.ts`) | Node. Worker 없이 같은 TeaVM 도구 | 못 건다 |

## TeaVM 구현의 속

- 자산 `web/public/teavm/`(gitignore): `npm run prepare:runner` 가 teavm-javac 산출물을 받아 SHA-256 으로 확인하고(받는 곳은 teavm.org 하나, 해시·판은 `scripts/runner-version.json`), 엔진 소스 묶음 `engine-sources.json` 을 만든다. `npm run build` 앞에서 저절로 돈다.
- 컴파일마다 엔진 소스 + 학생 소스 + 진입점(`RunnerMain`, 단계 JSON 이 문자열로 박힘)을 javac 로 컴파일하고 TeaVM 으로 wasm 을 만든다. wasm 의 stdout 한 줄이 Trace JSON 이다.
- 엔진 소스 중 브라우저에 없는 것은 `engine/src/browser/java/` 의 대역이 같은 경로를 덮는다: `JvmLines`(호출 스택 줄 번호 → 늘 -1), `Concepts`(JavaParser 가 브라우저에 없다).
- 브라우저는 `Simulation.runInline`(스레드 없음)을 부른다.
- 줄 번호: 스택에서 못 읽으니 컴파일 전에 `instrument.ts` 가 `<이름>.step()` · `turn` · `turnLeft` · `turnRight` 호출을 `Hero.at(<줄>, hero).step()` 으로 고친다(받는 쪽이 `h` 같은 다른 이름이어도 같고, 모험가가 아니면 `Hero.at` 이 그대로 돌려준다)(주석·문자열 안은 그대로, 줄바꿈은 안 늘린다). 모험가면 다음 행동 한 번의 줄을 기억한다. 줄은 `compile` 에 넘긴 소스 기준(첫 줄 = 1, 컴파일 오류 줄과 같다)이고 메서드·이벤트 핸들러 안의 호출도 같다. 받는 쪽이 `a.b` 꼴 이름이 아닌 식(`get(x).step()`)이면 -1 이다.
- 코드 별: 진입점이 학생이 쓴 원문(줄 번호를 넣기 전)을 `runInline` 에 문자열로 넘기고, 브라우저용 `Concepts` 대역이 낱말 분석기 `LexConcepts`(JDK 만)로 개념·줄 수를 읽는다. JVM 은 JavaParser(`Concepts`). 두 분석기가 같은 답을 내는지는 `ConceptsParityTest`(모든 단계 답안 + 주석·문자열·do-while·switch 식·람다 같은 까다로운 조각)가 보고, Trace 의 별 전체는 아래 계약 시험이 비교한다.

## 계약 시험

`npm run test:runner`(`web/contract/` — `contract-suite.ts` 를 세 조각 파일이 나눠 나란히 돈다, 단위 시험 `npm test` 와 따로 — 엔진 클래스가 필요하다. 먼저 `./gradlew :engine:testClasses`): `levels/` 의 모든 단계의 모범 답안·순진한 풀이에서 TeaVM 의 Trace 가 JVM 의 Trace 와 같다(줄 번호까지 같다). 끝난 이유 넷(탈출·미도달·턴 한도·예외)과 컴파일 오류 줄도 비교한다. 새 실행기는 같은 시험을 통과해야 한다.

`web/e2e/runner.spec.ts`(Playwright): `while(true)` 가 주 스레드를 멈추지 않고 한도 안에 시간 초과로 돌아온다.

## 재측정

`node web/scripts/measure-warm.mjs` — 주 스레드에서 CPU 4배 감속(CDP 감속은 Worker 에 안 걸린다), 새 컨텍스트마다 3회.

## 산출물의 출처

`runner-version.json` 의 `teavmJavacCommit` 하나가 실행기 산출물과 설치 묶음의 소스(`scripts/install/stage.mjs`)의 판이다. 고정 커밋의 소스를 JDK 25 로 직접 빌드하면 `compiler.wasm`·`compiler.wasm-runtime.js`·`runtime-classlib-teavm.bin` 이 받는 파일과 바이트까지 같고, `compile-classlib-teavm.bin` 은 클래스 항목 순서만 다르다(압축 푼 내용의 바이트 분포 해시가 같다). 그 기록이 `build` 칸이고 `web/test/runner-provenance.test.mjs` 가 실제 산출물과 대조한다. 다시 확인하거나 teavm.org 에서 못 받을 때: `node web/scripts/build-runner.mjs [--install]` (`RUNNER_JAVA_HOME` = JDK 25). 판을 올리면 이 스크립트가 보여 주는 값으로 `files`·`build` 를 같이 바꾼다.
