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
```

## API

모두 로그인이 필요하고, 자기 진도만 읽고 쓴다.

| 요청 | 뜻 |
|---|---|
| `GET /api/progress` | 내 단계별 진도 목록 |
| `POST /api/progress/levels/{levelId}/submissions` | 본문 `{code, claimedStars?}`. 다시 판정해 저장하고 `{result, end, message, turns, stars, missed, diagnostics, forbidden, corrected, progress}` 를 돌려준다 |
| `POST /api/progress/levels/{levelId}/hints` | 본문 `{stage}`. 힌트 단계를 처음 연 때만 적고 단계 진도를 돌려준다 |

단계 진도 한 개: `{levelId, stars:{escape,treasure,code}, attempts, fails, hints:[…], lastCode, lastEnd, updatedAt}`.

| 상태 | 까닭 |
|---|---|
| 404 | 없는 단계 |
| 413 | 코드가 `dungeon.judge.max-code-chars`(20000자) 초과 |
| 422 | 컴파일 오류, 또는 쓸 수 없는 클래스를 씀(아무것도 기록하지 않는다) |
| 503 | 판정 대기열이 `dungeon.judge.queue-wait` 안에 비지 않음 |
| 200 + `result: "timeout"` | 재판정이 시간 안에 끝나지 않음. 별 없이 제출 횟수만 센다 |

`claimedStars` 에 `earned` 로 적은 별을 서버가 인정하지 않으면 `corrected: true`. 저장되는 것은 언제나 서버 판정이다.

## 별 규칙

한 번 받은 별은 다시 풀어 놓쳐도 남는다(단계별로 `MAX`). 제출 횟수(`attempts`)는 컴파일이 된 제출만 센다. `fails` 는 그중 출구에 닿지 못한 제출 수로, 화면이 힌트를 여는 기준(진행 규칙의 「실패 3번」)이다. 마지막 코드는 가장 최근에 컴파일된 제출이다.

## 힌트 단계

`line`(줄 짚기) → `skeleton`(답안 뼈대) → `teacher`(강사 호출). 단계 하나는 단계(레벨)마다 한 번만 적힌다. 힌트를 써도 별은 깎이지 않는다. 화면은 `revealHint(levelId)` 로 다음 단계를 열고, 로그인 상태에서는 그 단계 이름이 서버에 적혀 연 단계 수가 다른 기기에서도 같다(손님은 브라우저에만).

## 스키마(`V3__progress.sql`)

| 표 | 칸 |
|---|---|
| `level_progress` | `user_id`, `level_id`, `star_escape`·`star_treasure`·`star_code`(0/1), `attempts`, `fails`, `last_code`, `last_end`, `updated_at` — 기본키 `(user_id, level_id)` |
| `hint_use` | `user_id`, `level_id`, `stage`, `used_at` — 기본키 `(user_id, level_id, stage)` |

두 표 모두 계정이 지워지면 함께 지워진다(`ON DELETE CASCADE`).

## 판정 격리

학생 코드는 서버 프로세스 안에서 돌리지 않는다. JVM 은 멈추지 않는 스레드를 죽일 수 없기 때문이다. 판정마다 `kr.sandcorp.dungeon.JudgeCli` 를 자식 JVM 으로 띄운다.

- 빈 환경 변수, 힙 `-Xmx128m`, `timeLimitMs + dungeon.judge.slack` 이 지나면 프로세스째 강제 종료.
- 동시에 도는 판정은 `dungeon.judge.concurrency`(3)개까지, 나머지는 줄을 선다.
- 컴파일은 애노테이션 처리기를 끄고(`-proc:none`), 만들어진 클래스 파일의 상수 풀에 허용 목록 밖 클래스(`System`·`Runtime`·`Thread`·`java.io`·`java.net`·`java.nio`·`Class` 등 반사)가 나오면 실행하지 않고 거절한다. 허용 목록은 학생 API(`Adventure`·`Hero`·`Enemy`·`Direction`·`Compass`·`Strategy`), `java.lang` 의 기본 값·문자열·수학·예외, `java.util` 의 모음 클래스다.

한계: 허용 목록은 클래스 이름 기준이다. 자식 JVM 은 운영체제 사용자·파일·네트워크를 따로 막지 않으므로, 서버를 운영체제 수준에서 가두려면 컨테이너(비루트 사용자, 읽기 전용 파일 시스템, 외부 통신 차단)에서 돌린다.

서버는 `javac` 가 필요해 컨테이너 이미지가 JRE 가 아니라 JDK(`eclipse-temurin:21-jdk`)다. 단계 JSON 은 백엔드 jar 에 묶여 있다(`levels/level-*.json`).

## 설정

| 키 | 기본 | 뜻 |
|---|---|---|
| `dungeon.judge.concurrency` | 3 | 동시 판정 수 |
| `dungeon.judge.queue-wait` | 30s | 자리를 기다리는 한도(넘으면 503) |
| `dungeon.judge.max-heap` | 128m | 판정 JVM 힙 |
| `dungeon.judge.slack` | 20s | 판정 JVM 이 시간 한도 위에 더 받는 시간(컴파일·시동) |
| `dungeon.judge.max-code-chars` | 20000 | 코드 길이 한도 |
