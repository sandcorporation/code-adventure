# 진도·별·힌트 기록과 서버 재판정

로그인한 학생의 단계별 별·제출 횟수·힌트·마지막 코드는 서버(SQLite)에 남는다. 다른 PC·다른 브라우저에서 로그인해도 같은 진도다. 로그인하지 않은 손님은 이전처럼 브라우저 저장소(`localStorage`)에만 둔다.

서버는 화면이 보낸 별을 믿지 않는다. 낸 코드를 같은 규칙 엔진으로 다시 컴파일·실행해 별을 새로 판정하고, 그 값만 저장한다.

```mermaid
sequenceDiagram
    participant W as 화면
    participant S as 백엔드
    participant J as 판정 JVM(자식 프로세스)
    W->>S: POST /api/progress/levels/{id}/submissions {code, claimedStars}
    S->>J: 단계 JSON + 코드 (빈 환경, -Xmx128m, 시간 한도에 강제 종료)
    J->>J: 컴파일 → 클래스 허용 목록 검사 → Simulation.run
    J-->>S: Trace(별) · 컴파일 오류 · 금지 클래스
    S->>S: 별은 늘기만 한다 · 횟수 +1 · 마지막 코드 저장
    S-->>W: 판정 별 · corrected · 저장된 진도
    Note over W,S: 컴파일 오류 길 — 서버가 컴파일하지 않아 화면(브라우저 컴파일러)이 오류를 낸 뒤 따로 센다
    W->>W: 컴파일 오류 · 쓸 수 없는 클래스 · 입구 거절 문장을 보인다(실행·제출 없음)
    W->>S: POST /api/progress/levels/{id}/compile-errors (본문 없음)
    S->>S: 횟수 +1 · fails +1 · compileErrors +1 · 별·마지막 코드는 그대로
    S-->>W: 저장된 진도(힌트 셈 = fails - compileErrors)
```

## API

모두 로그인이 필요하고, 자기 진도만 읽고 쓴다.

| 요청 | 뜻 |
|---|---|
| `GET /api/progress` | 내 단계별 진도 목록 |
| `POST /api/progress/levels/{levelId}/submissions` | 본문 `{code, claimedStars?}`. 다시 판정해 저장하고 `{result, end, message, turns, stars, missed, diagnostics, forbidden, corrected, progress}` 를 돌려준다 |
| `POST /api/progress/levels/{levelId}/compile-errors` | 본문 없음. 컴파일 오류로 끝난 실행 한 번을 `attempts`·`fails`·`compileErrors` 에 +1, `lastEnd` 를 `compile-error` 로 적고 단계 진도를 돌려준다. 별·마지막 코드는 그대로고 코드는 싣지 않는다. 서버가 컴파일하지 않으므로 화면이 컴파일 오류를 낸 뒤 부른다(잠긴 단계는 403·없는 단계는 404, 제출과 같다) |
| `POST /api/progress/levels/{levelId}/hints` | 본문 `{stage}`. 힌트 단계를 처음 연 때만 적고 단계 진도를 돌려준다 |

단계 진도 한 개: `{levelId, stars:{escape,treasure,code}, attempts, fails, compileErrors, hints:[…], lastCode, lastEnd, updatedAt}`.

| 상태 | 까닭 |
|---|---|
| 403 | 잠긴 단계(아래 「잠긴 단계」). 아무것도 기록하지 않고 재판정도 돌리지 않는다 |
| 404 | 없는 단계 |
| 413 | 코드가 `dungeon.judge.max-code-chars`(20000자) 초과 |
| 429 | 같은 계정이 이미 제출·실행 중(한 번에 한 건) |
| 422 | 컴파일 오류, 쓸 수 없는 클래스를 씀, 또는 입구가 거절하는 글(원문에 역슬래시 + `u` 가 있거나 허용 글자 밖의 글자가 있음 — `docs/student-api.md` 「코드 입구 글자 제한」). 제출로는 아무것도 기록하지 않는다(화면이 컴파일 오류로 보이는 것 — 컴파일 오류·쓸 수 없는 클래스·입구 거절 — 은 화면이 위 `compile-errors` 로 따로 센다) |
| 503 | 판정 대기열이 `dungeon.judge.queue-wait` 안에 비지 않음 |
| 200 + `result: "timeout"` | 재판정이 시간 안에 끝나지 않음. 별 없이 제출 횟수만 센다 |

`claimedStars` 에 `earned` 로 적은 별을 서버가 인정하지 않으면 `corrected: true`. 저장되는 것은 언제나 서버 판정이다.

## 잠긴 단계

서버는 화면과 같은 열림 규칙으로 제출과 힌트 기록을 거절한다(403, 둘이 같은 판정 — 잠긴 단계 주소로 힌트만 보내 진도 줄·강사 호출을 만드는 길도 막는다). 화면의 `canEnter`(`web/src/app/rules.ts`)와 서버의 `UnlockRules` 가 같은 결과를 내야 하고, 둘 다 같은 표 `levels/unlock-cases.json`(역할·진도 → 열린 단계·숨은 던전·배지·막히는 단계)을 시험으로 돈다(`web/test/rules.test.ts`, `UnlockRulesTest`). 규칙을 바꾸면 표를 먼저 고친다.

| 단계 | 제출할 수 있는 때 |
|---|---|
| 보스방(챕터의 20번째) | 그 챕터에서 모은 별이 관문(60% = 36개)에 닿았을 때 |
| 숨은 던전(`level-901`–`910`) | 그 챕터 20단계를 모두 3별로 끝냈을 때 |
| 챕터 1–10 의 나머지 단계(1–200) | 바로 앞 단계(빠진 번호는 건너뛴다, 챕터가 바뀌어도 같다)를 탈출 별로 풀었을 때 — 지도의 「잠김」과 같다. 풀지 않은 앞 단계는 화면 주소로도 못 들어간다 |
| 그 밖(시험용 번호 등) | 늘 받는다 |

**역할 예외**: 강사(`INSTRUCTOR`)·관리자(`ACADEMY_ADMIN`) 계정은 화면·서버 모두 잠금 예외라 위 단계를 모두 열고 제출·힌트를 낸다(그 단계가 서버·화면에 있어야 한다). 별·제출 횟수는 그 계정 자신의 진도로 쌓일 뿐 학생 진도에는 닿지 않고, 열림 상태(`unlockState`)·열림 소식·강사 화면의 상태는 역할과 상관없이 진도 그대로다. 학생(`STUDENT`)은 위 표 그대로 막힌다. 역할 줄은 공유 표의 사례마다 `role`(없으면 학생)로 적는다.

별은 계정의 서버 진도(`level_progress`)로 센다. 손님(로그인 없음)은 서버에 제출하지 않는다.

## 별 규칙

한 번 받은 별은 다시 풀어 놓쳐도 남는다(단계별로 `MAX`). 제출 횟수(`attempts`)는 판정까지 간 제출에 컴파일 오류 실행(`compile-errors`)을 더해 센다. `fails` 는 그중 출구에 닿지 못한 제출과 컴파일 오류 실행의 수로 강사 화면의 「막힘」 기준이다. 컴파일 오류만 되풀이하는 학생도 입문반에서 가장 흔한 막힘으로 강사 표에 올라오게 한 것이다(#211). `compileErrors` 는 그중 컴파일 오류 실행의 수다. **컴파일 오류는 힌트 셈에 넣지 않는다**(#212): 화면이 힌트를 여는 기준(진행 규칙의 「실패 3번」, 보스방은 2번 — `hintAfterFails`)은 `fails - compileErrors` 이고, 손님(서버 진도 없음)은 컴파일 오류를 세지 않으므로 같은 행동에 손님·로그인이 같게 열린다. 글자 입구 거절·쓸 수 없는 클래스도 화면에는 컴파일 오류 문장으로 나오므로 같이 세어진다(서버 제출·실행은 422 로 거절하고 아무것도 세지 않는다 — `docs/student-api.md` 「코드 입구 글자 제한」). 마지막 코드는 가장 최근에 컴파일된 제출이다(컴파일 오류 실행은 코드를 남기지 않는다).

## 힌트 단계

`line`(줄 짚기) → `skeleton`(답안 뼈대) → `teacher`(강사 호출). 단계 하나는 단계(레벨)마다 한 번만 적힌다. 힌트를 써도 별은 깎이지 않는다. 화면은 `revealHint(levelId)` 로 다음 단계를 열고, 로그인 상태에서는 그 단계 이름이 서버에 적혀 연 단계 수가 다른 기기에서도 같다(손님은 브라우저에만).

## 스키마(`V3__progress.sql`)

| 표 | 칸 |
|---|---|
| `level_progress` | `user_id`, `level_id`, `star_escape`·`star_treasure`·`star_code`(0/1), `attempts`, `fails`, `compile_errors`, `last_code`, `last_end`, `updated_at` — 기본키 `(user_id, level_id)` |
| `hint_use` | `user_id`, `level_id`, `stage`, `used_at` — 기본키 `(user_id, level_id, stage)` |

두 표 모두 계정이 지워지면 함께 지워진다(`ON DELETE CASCADE`).

## 판정 격리

학생 코드는 서버 프로세스 안에서 돌리지 않는다. JVM 은 멈추지 않는 스레드를 죽일 수 없기 때문이다. 판정마다 `kr.sandcorp.dungeon.JudgeCli` 를 자식 JVM 으로 띄운다.

- 빈 환경 변수, 힙 `-Xmx128m`(메타스페이스 128m·직접 메모리 32m), `timeLimitMs + dungeon.judge.slack` 이 지나면 프로세스째 강제 종료.
- 보안 관리자(`-Djava.security.manager`) + 정책 파일: 엔진·구문 분석기 jar 와 컴파일러 모듈에만 모든 권한을 주고, 학생 클래스는 아무 권한이 없다. 파일 읽기·쓰기, 소켓 접속·이름 풀이, 프로세스 띄우기, 시스템 속성·환경 변수 읽기, `System.exit`, 보안 관리자 바꾸기가 모두 `SecurityException` 이다(`JudgeSandboxTest` 가 허용 목록을 거치지 않는 학생 클래스로 확인).
- 동시에 도는 판정은 `dungeon.judge.concurrency`(3)개까지, 나머지는 줄을 선다. 서버 실행기(`docs/runner.md`)도 같은 자식 JVM·같은 줄을 쓴다(진도는 적지 않는다). 한 계정은 제출·실행을 합쳐 한 번에 한 건만 쥔다(`JudgeGate`): 겹치면 429 「이미 채점·실행 중이다」 — 한 학생이 자리를 다 쥐지 못한다.
- 컴파일은 실행 한도와 따로 `dungeon.judge.compile-limit`(10s) 안에 끝나야 한다. 넘으면 `{"status":"timeout"}`.
- 학생 클래스의 초기화·생성자(`static {}`·`Bad() {}`)도 학생 코드다: 따로 만든 스레드에서 돌리고 단계의 `timeLimitMs` 만 기다린다. 넘으면 결과 `{"status":"timeout"}` 로 끝낸다.
- 컴파일은 애노테이션 처리기를 끄고(`-proc:none`), 만들어진 클래스 파일의 상수 풀에 허용 목록 밖 클래스(`System`·`Runtime`·`Thread`·`java.io`·`java.net`·`java.nio`·`Class` 등 반사)가 나오면 실행하지 않고 거절한다. 브라우저의 TeaVM 컴파일도 같은 허용 목록(정본 `engine/src/main/resources/kr/sandcorp/dungeon/class-allowlist.json`)을 javac 가 만든 클래스 파일에 먼저 대 보고, 어긋나면 wasm 을 만들지 않고 컴파일 오류 문장(「`System.out` 같은 건 이 게임에서 쓸 수 없어요. hero 명령만 써요」)으로 보여 `compile-errors` 로 센다. 허용 목록은 학생 API(`Adventure`·`Hero`·`Enemy`·`Direction`·`Compass`·`Strategy`), `java.lang` 의 기본 값·문자열·수학·예외, `java.util` 의 모음 클래스다.

### 컨테이너(설치본 compose)

판정 JVM 은 서버와 같은 컨테이너 안에서 돈다. `deploy/compose.yaml` 이 컨테이너를 좁게 연다.

| 설정 | 효과 |
|---|---|
| `user: 10001` | 비루트(이미지의 `dungeon` 계정) |
| `read_only: true` + `tmpfs: /tmp`(exec 금지) | 파일을 쓸 수 있는 곳은 `/data` 볼륨과 `/tmp` 메모리 디스크(128m)뿐. 프로그램 파일(`/app`·`/usr`·`/etc`)은 못 고친다 |
| `cap_drop: ALL` · `no-new-privileges` | 리눅스 권한 없음, setuid 로 올라가지 못한다 |
| `mem_limit`·`memswap_limit` 2g · `cpus` 2 · `pids_limit` 512 | 메모리·CPU·프로세스 수 상한(`DUNGEON_MEMORY`·`DUNGEON_CPUS`·`DUNGEON_PIDS` 로 바꾼다) |

외부 통신은 판정 JVM 의 보안 관리자가 막는다(소켓·이름 풀이 거부). 컨테이너 자체의 바깥 방향 통신은 막지 않는다: 단일 컨테이너를 `internal` 네트워크에 두면 게시한 포트가 열리지 않기 때문이다. 학원 서버에서 바깥 방향까지 닫으려면 호스트 방화벽(컨테이너 네트워크의 바깥 방향 차단)을 쓴다.

`scripts/check-isolation.sh <이미지>` 가 이 compose 로 컨테이너를 띄워 위 설정(사용자·권한·상한·읽기 전용·/tmp 실행 금지)과, 그 안에서 판정이 돌고 잠긴 단계가 403·`System` 코드가 422 로 거절되고 프로세스 수가 상한에서 멈추는 것을 확인한 뒤 `down -v` 한다.

한계: 보안 관리자는 JDK 21 까지 쓰는 방식이다(JDK 24 부터는 켤 수 없다). JDK 를 올리면 `JudgeSandboxTest` 가 먼저 깨지므로 그때 격리 방식을 다시 고른다. 판정 JVM 의 메모리는 서버 컨테이너의 상한 안에서 나눠 쓴다(동시 판정 3개 × 힙 128m 가 기본이라 2g 안에 든다).

서버는 `javac` 가 필요해 컨테이너 이미지가 JRE 가 아니라 JDK(`eclipse-temurin:21-jdk`)다. 단계 JSON 은 백엔드 jar 에 묶여 있다(`levels/level-*.json`).

## 설정

| 키 | 기본 | 뜻 |
|---|---|---|
| `dungeon.judge.concurrency` | 3 | 동시 판정 수 |
| `dungeon.judge.queue-wait` | 30s | 자리를 기다리는 한도(넘으면 503) |
| `dungeon.judge.compile-limit` | 10s | 컴파일 단계 한도(실행 한도와 따로, 넘으면 시간 초과) |
| `dungeon.judge.max-heap` | 128m | 판정 JVM 힙 |
| `dungeon.judge.slack` | 20s | 판정 JVM 이 시간 한도 위에 더 받는 시간(컴파일·시동) |
| `dungeon.judge.max-code-chars` | 20000 | 코드 길이 한도 |
