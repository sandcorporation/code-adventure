# 단계 데이터 형식

단계 하나 = 파일 셋. 모두 `levels/` 에 둔다. 파일을 더하면 `LevelsTest` 가 저절로 시험한다. 칸의 정본은 `levels/level.schema.json` 이고 `LevelSchemaTest` 가 모든 단계를 그것으로 검사한다 — 문서·스키마에 없는 칸(`hidden`·`chapter` 같은)은 실패한다. 칸을 더하려면 스키마·이 문서·읽는 쪽 코드를 함께 고친다.

| 파일 | 내용 |
|---|---|
| `level-NNN.json` | 단계 데이터 |
| `level-NNN.solution.java` | 모범 답안. 시험이 3별(놓친 별 없음)을 본다 |
| `level-NNN.naive.java` | 그 단계까지 배운 것만 쓴 순진한 풀이. 시험이 2별 이하를 본다 |

```json
{
  "schema": 1,
  "id": "level-001",
  "title": "첫 걸음",
  "map": ["#######", "#S...##", "####.##", "####E##", "#######"],
  "heroDir": "E",
  "turnLimit": 20,
  "stars": { "escape": true, "treasure": null, "code": null },
  "startCode": "public void run() {\n    \n}",
  "visible": "run",
  "api": ["hero.step", "hero.turnLeft", "hero.turnRight"]
}
```

| 칸 | 뜻 |
|---|---|
| `id` | 파일 이름 `level-NNN` 과 같아야 한다 |
| `map` | 줄마다 같은 길이. `#` 벽 · `.` 바닥 · `S` 모험가 시작(하나) · `E` 출구(하나) · `T` 보물(없거나 하나). 지도 밖은 벽 |
| `heroDir` | 시작 방향 `N`·`E`·`S`·`W` (기본 `E`) |
| `turnLimit` | 턴 한도. 넘으면 `timeout` (기본 100) |
| `sight` | 시야(칸, 기본 3). 가로+세로 거리가 이 안인 몬스터가 `hero.scan()`·`onEnemySeen` 에 보인다 |
| `monsters` · `doors` · `traps` | 움직이는 것들. 아래 「몬스터·문·함정」 (없으면 빈 단계) |
| `timeLimitMs` | 실행 시간 한도(밀리초, 기본 2000). 넘으면 `timeout` (`while(true) {}` 처럼 `hero` 를 안 부르는 코드도) |
| `stars` | 별 조건. 탈출은 늘 판정. 보물 별은 지도에 `T` 가 있으면 판정(보물 칸을 밟고 탈출). 코드 별은 `code` 가 `{"maxLines": N}`(`run()` 안 코드 줄 수 N 이하) 또는 `{"uses": ["for"]}`(개념을 쓴다) — 둘 다 적으면 하나만 맞아도 받는다. `null` 은 자리만(`pending`) |
| `api` | 열린 API·문법 id 목록([student-api.md](student-api.md)). 단계 시험이 모범 답안·순진한 풀이가 이 안의 것만 쓰는지, 그리고 id 가 이 단계 번호 이하에 열리는 것인지 본다. 꼭 적는다 |
| `startCode` · `visible` | 편집기가 쓴다(아래 「편집기 칸」). 엔진은 읽지 않는다 |
| `newApi` · `hints` | 편집기·힌트가 쓴다(아래 「편집기 칸」) |

## 몬스터·문·함정

모험가가 행동 하나를 끝낼 때마다 세계가 한 턴 나아간다(턴 수 `t`). `t = 0` 이 처음 모습이다. 아래 칸은 모두 선택이다.

```json
"monsters": [{ "id": "m1", "path": [[3,1],[4,1],[5,1]], "mode": "pingpong" }],
"doors":    [{ "id": "d1", "x": 2, "y": 1, "open": 2, "closed": 1, "phase": 0 }],
"traps":    [{ "id": "t1", "x": 4, "y": 2, "on": 1, "off": 2, "phase": 0 }]
```

| 칸 | 뜻 |
|---|---|
| `id` | 생략하면 `m1`·`d1`·`t1` 처럼 번호가 붙는다. Trace 가 이 id 로 부른다 |
| `monsters[].path` | 순찰 칸 목록 `[x, y]`. 이웃한 칸끼리 이어져야 하고 벽이면 안 된다. 칸이 하나면 제자리를 지킨다 |
| `monsters[].kind` | (선택) 몬스터 종류 글자, 학생의 `Enemy.getKind()` (기본 `monster`) |
| `monsters[].mode` | `pingpong`(기본) 끝에서 되돌아옴 · `loop` 끝에서 처음으로(끝과 처음도 이웃이어야 한다). 턴마다 한 칸 |
| `doors[]` | `x`·`y` 칸의 문. `open` 턴 열리고 `closed` 턴 닫히기를 되풀이. 닫힌 문은 벽처럼 막는다 |
| `traps[]` | `x`·`y` 칸의 함정. `on` 턴 켜지고 `off` 턴 꺼지기를 되풀이. 켜진 함정은 칸에 있는 모험가를 실패시킨다 |
| `phase` | 주기를 이만큼 앞서 시작한다(기본 0). 주기 = 열림+닫힘(켜짐+꺼짐), 처음엔 열림·켜짐부터 |

규칙(모험가가 행동한 뒤 한 번에 일어난다):
- 걸을 때 앞 칸이 닫힌 문인지는 행동 **전** 상태로 본다. 막히면 `blocked` 로 제자리에서 한 턴을 쓴다.
- 행동 뒤 세계가 한 턴 나아가고, 모험가가 몬스터와 같은 칸이거나(서로 자리를 맞바꿔도 같다), 켜진 함정 칸이거나, 닫힌 문 칸이면 `failed` 로 끝난다. 출구에 닿은 턴에도 이 검사가 먼저다.

## 학생 소스

`kr.sandcorp.dungeon.Adventure` 를 상속하고 `run()` 안에서 `hero` 를 부린다. 클래스 이름은 파일마다 자유(`public class` 하나).

```java
import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(3);
        hero.turn(Direction.RIGHT);
    }
}
```

`hero` 의 메서드·형·이벤트와 처음 열리는 단계는 [student-api.md](student-api.md) 가 정본이다(`step(int n)`·`turn(Direction d)` 처럼 인자 넣어 부르기는 1단계부터). 학생 파일은 `import kr.sandcorp.dungeon.*;` 로 시작한다.

## 코드 별의 개념 이름

`for` `foreach` `while` `do` `if` `else` `switch` `method`(run 밖 메서드 정의) `variable`(지역 변수) `array` `return`(값 반환) `lambda` `class`(클래스 추가). 소스를 구문 분석해 판정하므로 주석·문자열 속 낱말은 세지 않는다. 줄 수는 빈 줄·주석만 있는 줄·`run()` 바깥 `{ }` 를 뺀 코드 줄이다.

## 편집기 칸

| 칸 | 뜻 |
|---|---|
| `visible` | 보이는 범위. `run`(run() 안쪽만) · `method`(메서드 정의들) · `class`(클래스 전체) · `file`(파일 전체). 보이는 글 가운데 클래스 머리·`run()` 머리·`import kr.sandcorp.dungeon.*;`(141단계부터 `import java.util.*;` 도) 줄은 잠겨 고칠 수 없다 |
| `api` | 열린 API. 멤버는 `hero.step`, 뼈대 항목은 `for` 처럼 적는다. 자동완성 목록은 이 가운데 학생 API 표(`student-api.json`)에 snippet 이 있는 것만 보인다 |
| `newApi` | (선택) `api` 중 이 단계에서 새로 열린 것. 목록에서 ✨ 로 위에 보인다 |
| `hints` | (선택) `{ line, skeleton }`. `line` 은 힌트 1단계(줄 짚기)에 막힌 줄과 함께 보이는 설명, `skeleton` 은 힌트 2단계(답안 뼈대) 글(▮ 가 빈칸). 챕터 1–3(1–60단계)은 모두 `skeleton` 이 있다 |
| `startCode` | 시작 코드. 담는 법은 `visible` 별로 아래 표 |

`startCode` 를 담는 법(`LevelSchemaTest` 가 본다. 편집기 `buildSource` 가 틀을 씌운다):

| `visible` | `startCode` 에 담는 것 |
|---|---|
| `run` | `public void run() { … }` 메서드 하나(`@Override` 는 쓰지 않아도 된다). import·클래스 머리 없음 |
| `method` · `class` | 클래스 안쪽 멤버들(메서드·필드·`@Override` 이벤트 메서드)과 `run()`. import·클래스 머리 없음. 주석만 있어도 된다 |
| `file` | 파일 전체 — `import kr.sandcorp.dungeon.*;` 로 시작해 클래스 머리까지(클래스를 더 둘 수 있다) |

모든 `startCode` 에 `void run()` 이 있다.

### 힌트 단계 `hints`

`{ "line": …, "skeleton": … }` 둘 다 선택이고 모르는 칸은 없다. 학생이 3번 실패하면 열리는 힌트가 이 순서로 보인다: ① 줄 짚기 — 막힌 줄과 `line` ② 답안 뼈대 — `skeleton`(▮ 가 빈칸) ③ 강사 호출. 읽는 곳은 `web/src/app/hints.ts`.

### 시작 코드 겹침

`StartCodeOverlapTest` 가 단계마다 모범 답안의 뼈대 아닌 줄(import·클래스 머리·`@Override`·`run()` 머리·괄호만 있는 줄 제외, 공백 접음) 가운데 시작 코드에도 있는 줄의 비율을 재서, 기준값 **0.85** 이상인 단계를 목록(출력과 `engine/build/start-code-overlap.txt`)으로만 남긴다 — 실패로 막지 않는다. 기준값 까닭: 모범 답안 줄 일곱 중 여섯 이상을 이미 보여 주면 학생이 고칠 한두 줄만 남아 풀이를 읽는 일에 그치기 때문이다(챕터 6·7·10 에서 AI 가 1번에 3별을 받은 단계가 이 선 위에 있었다).

### 숨은 던전

챕터 `c` 의 숨은 던전은 `level-(900+c)` 하나다(`level-901`~`level-910`). 일반 단계와 같은 형식이고 숨은 던전임을 알리는 칸은 없다 — 이름 규칙만이 표시다(진행 규칙 `rules.ts`·서버 `UnlockRules` 가 번호로 안다). 챕터 목록에는 두지 않는다.

화면 시험: `cd web && npm run e2e` (Playwright, 키 입력만). 시험용 단계는 `web/e2e/fixtures/`(`/?level=<id>`). 만들어 둔 Trace 를 단계 화면에서 재생하는 개발 서버 전용 주소는 `/?replay=level-001|world|world-fail`.

## 진행 규칙

`web/src/app/rules.ts`(순수 함수, 진도 → 열림 상태)가 정본이다. 서버(`UnlockRules`)가 같은 열림 규칙으로 잠긴 단계 제출을 거절하며(`docs/progress.md`), 둘은 같은 표 `levels/unlock-cases.json` 을 시험으로 돈다 — 규칙을 바꾸면 표부터 고친다.

- 보스방(챕터 20번째): 챕터 별이 60%(36개)에 닿으면 열린다.
- 숨은 던전: 챕터 20단계를 모두 3별로 끝내면 `level-(900+챕터)`(챕터 1 = `level-901`)가 열리고, 같은 조건으로 챕터 완주 배지를 받는다. 챕터 목록 화면에는 두지 않고 결과 화면(열림 알림, `D` 키)에서만 들어간다.
- 힌트: 같은 단계에서 3번 실패하면 열리고, 단계마다 줄 짚기 → 답안 뼈대 → 강사 호출 순으로 연다. 별은 깎이지 않는다. 강사 호출은 `dungeon:teacher-call` 사건만 낸다. AI 힌트 제공자(`HintProvider`)는 자리만 있고 기본은 꺼져 있다.
