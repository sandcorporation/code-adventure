# 학생 API 정본 표

학생이 쓰는 `hero` 메서드·형·이벤트·문법이 **어느 단계에서 처음 열리는지**의 정본. 단계 제작(챕터 1–10)은 이 표만 보고 단계의 `api` 목록과 모범 답안을 만든다.

- 기계가 읽는 원본: `engine/src/main/resources/kr/sandcorp/dungeon/student-api.json` (편집기 자동완성은 이 파일을 읽는다)
- 아래 표는 그 JSON 에서 만든다(`./gradlew :engine:apiDocs`). 표를 고치려면 JSON 을 고치고 명령을 다시 돌린다. `ApiDocsTest` 가 둘이 다르면 막는다.
- 단계 시험(`LevelsTest`)이 모범 답안·순진한 풀이가 단계 `api` 에 적힌 것만 쓰는지(`ApiCheck`), 그리고 `api` 에 적힌 것이 그 단계 번호보다 먼저 열리는 것인지 본다.

## JSON 칸

```json
{ "id": "hero.step", "kind": "method", "owner": "hero", "label": "step(int n)",
  "detail": "n칸 앞으로 간다 (n: 걸음 수, 한 칸이 한 턴)", "snippet": "step(▮);", "since": 1,
  "params": [{ "name": "n", "type": "int", "meaning": "걸음 수" }], "returns": "void" }
```

| 칸 | 뜻 |
|---|---|
| `id` | 단계 데이터 `api` 에 적는 이름. 멤버는 `owner.이름`(`hero.step`, `Enemy.getX`), 형·문법·이벤트는 이름 그대로(`Direction`, `for`, `onEnemySeen`). 겹쳐 쓴 메서드(`step()`·`step(int n)`)는 줄이 둘이고 id 는 같다 — 하나를 열면 둘 다 열린다 |
| `kind` | `method` · `type` · `constant`(enum 상수) · `syntax`(문법) · `event`(Adventure 의 핸들러) · `override`(구현할 인터페이스 메서드) |
| `owner` | `.` 앞 이름. 자동완성은 `hero.` 뒤에 `owner` 가 `hero` 인 줄을 보인다. 변수에 `.` 을 찍을 때는 그 변수의 형이 `owner` 인 줄 |
| `label` · `detail` · `snippet` | 목록에 보이는 모양 · 설명 한 줄(매개변수 이름과 뜻이 들어 있다) · 고르면 들어가는 글(`▮` 는 커서 자리, 많아야 하나). `snippet` 이 `null` 이면 자동완성에 안 보이는 문법(변수·연산자 같은 것) |
| `since` | 처음 열리는 단계 번호. `null` 은 어느 단계에도 아직 안 열렸다 |
| `params` · `returns` | 매개변수(이름·형·뜻)와 돌려주는 형. `detail` 에 매개변수 이름이 꼭 들어 있다(시험이 본다) |
| `free` | `true` 면 `owner` 형이 열려 있을 때 `api` 에 따로 안 적어도 열린다(`Direction.LEFT`, `List.size`, `String.equals` 같은 것) |
| `package` | 형의 패키지(import 용) |

## 단계 데이터의 `api`

단계의 `api` 는 그 단계에서 쓸 수 있는 표 id 의 목록이다(앞 단계에서 열린 것도 다시 적는다 — 단계 하나만 보고도 무엇이 열렸는지 읽히게). `newApi` 는 그 단계에서 새로 열린 것(✨). 규칙:

- 열린 것의 `since` 는 그 단계 번호 이하여야 한다. 챕터 안에서 더 늦게 여는 것은 제작자 몫이다(예: 챕터 6 의 101단계는 `method` 만, 103단계에 `params`).
- 문법 id(`for` `if` …)도 같은 목록에 적는다. 모범 답안에 쓴 문법이 목록에 없으면 시험이 실패한다. `for (int i = 0; i < 3; i++)` 의 머리 부분(`int i = 0`·`i < 3`·`i++`)은 `for` 만 열려 있으면 쓸 수 있다. 그 밖의 변수·연산·비교는 챕터 5(`variable` `operator` `compare` `logic`).
- 표에 없는 형·대문자 이름(`System`, `Math`, `Integer` …)은 어느 단계에서도 못 쓴다. 필요하면 표에 줄을 더한다.
- 검사는 구문 트리로 하며 변수의 형은 알아내지 않는다: `hero.` 호출은 정확히, 그 밖의 `x.get()` 같은 호출은 이름이 표에 있는 메서드(`List.get`, `Map.get`)와 같으면 그중 하나가 열려 있어야 통과한다.

## 파일 틀

편집기가 씌우는 학생 파일의 머리는 모든 단계가 같다: `import kr.sandcorp.dungeon.*;`(`Direction`·`Enemy` 같은 형이 들어 있다)와 `import java.util.*;`. 정본은 `engine/src/main/resources/kr/sandcorp/dungeon/student-source.json` 한 곳이다(편집기 `buildSource`·엔진 `StudentSource` 가 같은 파일을 읽는다). 모범 답안 `.java` 는 `import kr.sandcorp.dungeon.*;` 를 직접 적고, `import java.util.*;` 는 컬렉션을 쓰는 답안만 적는다(시험은 쓴 그대로 컴파일한다). (편집기가 잠그는 줄은 이 import 줄들이다.) 한 번 열린 API 는 뒤 단계에서도 열려 있다(`ApiStaysOpenTest` 가 단계마다 앞 단계의 `api` 가 이어지는지, `newApi` 가 이미 열린 것을 다시 적지 않았는지 본다).

## 몇 가지 정한 것

- **인자 넣어 부르기는 챕터 1 부터.** `hero.step(int n)`·`hero.turn(Direction d)`. `step()` 은 남기고 `step(1)` 과 같다. `step(n)` 은 한 칸마다 한 턴이다(몬스터·문·함정이 칸마다 나아간다). `n` 이 0 이면 아무 일 없고, 음수면 예외(`exception` 으로 끝난다). `turn` 은 `Direction.LEFT`·`Direction.RIGHT` 만 있고 한 번에 한 턴이다. `turnLeft()`·`turnRight()` 도 그대로 남는다.
- **매개변수를 직접 정의하는 문법은 챕터 6(101단계)부터**(`params`). 메서드 정의(`method`)도 챕터 6 이다.
- **조건은 반대를 따로 둔다.** `!` 는 챕터 5 라서, 챕터 3–4 에서 `while (…)` 을 쓰도록 `hero.canStep()`(`isBlocked()` 의 반대)을 챕터 3 에 같이 연다.
- **함정·몬스터 앞 검사**: `isTrapAhead()`·`isEnemyAhead()` 는 「한 칸 앞으로 가면(= 세계가 한 턴 나아간 뒤) 실패하나」를 본다. 앞이 막혀 있으면 둘 다 `false`. 닫히는 문은 보지 않는다(턴 수 `hero.getTurn()` 으로 계산하게 한다).
- **함정·문의 시각(「지금」과 「한 턴 뒤」)**: 지금까지 쓴 턴 수를 `t`(= `hero.getTurn()`)라 하면 주기 `켜짐+꺼짐`(문은 `열림+닫힘`)에서 `(t + phase) % 주기 < 켜짐`(열림)일 때 켜진(열린) 상태다. `phase` 가 클수록 주기를 그만큼 앞서 시작한다(`phase` 0 이면 `t` 가 0 일 때 켜짐·열림 처음). 보는 시각이 둘로 갈린다.
  - **`isTrapAhead()`** 는 `t + 1`(이 행동 뒤 세계가 한 턴 나아간 상태)의 앞 칸 함정을 본다. 지금 꺼져 있어도 다음 턴에 켜지면 `true`, 지금 켜져 있어도 다음 턴에 꺼지면 `false` 다. 앞 칸이 지금 닫힌 문·벽이면 `false`.
  - **`isBlocked()`·`canStep()` 과 `step()` 의 막힘**은 `t`(행동 **전**, 지금) 상태의 닫힌 문·벽으로 본다. 막히면 그 `step` 은 제자리에서 한 턴을 쓴다(`blocked`).
  - **실패 판정**은 행동 뒤 `t + 1` 상태에서 모험가가 선 칸이 켜진 함정·닫힌 문·몬스터면 `failed` 다. 그래서 서 있는 칸 위에서 쉬어도(`rest`·`turn`) 그 칸이 다음 턴에 켜지면 걸린다.
- **기다리기 `rest()`·`rest(int n)`(챕터 1 의 15단계부터)**: 제자리에서 한 턴(`rest(n)` 은 n턴) 쉰다. 모험가의 칸·방향은 그대로이고 세계(몬스터·문·함정)만 한 턴씩 나아간다. 한 번에 한 턴이라 `rest(2)` 는 `rest(); rest();` 와 같다. `n` 이 0 이면 아무 일 없고 음수면 예외. 돌기 두 번(`turnLeft(); turnRight();`)으로 시간을 벌던 꼼수는 `rest(2)` 로 쓴다.
- **5층의 두 문과 외친 수(81단계부터)**: `hero.isDoorOpen(int n)` 은 단계 데이터 `doors` 의 n번째 문(1부터, 목록 순서)이 **지금** 열려 있으면 `true` 다. 「지금」은 `isBlocked()` 와 같은 때 — 행동 전, 지금까지 쓴 턴 수 `t` 에서 열림 구간(`(t + phase) % 주기 < 열림`)이면 열린 것이다. 턴을 쓰지 않는다. 그 번호의 문이 없으면 예외(`exception`). 함께 열려야 지나는 두 문은 `if (hero.isDoorOpen(1) && hero.isDoorOpen(2))` 로 읽는다. `hero.getShout()` 은 5층 보스가 외친 수(`int`)다. 판마다 다르고(단계 데이터 `shout`, 변형 판마다 적는다) 난수가 아니라 단계 데이터에 적힌 고정값이라 같은 판은 늘 같은 수다. 외치는 이가 없는 판은 `0`. 턴을 쓰지 않는다.
- **7층의 `ask()`·`answer(int value)`(121단계부터)**: 7층 보스는 판마다 수 하나를 묻는다(단계 데이터 `ask: { question, answer }`, 변형 판마다 적는다). `hero.ask()` 가 그 물음(`int`)을 읽고(턴을 쓰지 않는다, 묻는 이가 없으면 `0`), 학생이 자기 메서드로 구한 값을 `hero.answer(value)` 로 답한다. 답하기는 제자리에서 한 턴을 쓴다(`rest()` 처럼 세계는 한 턴 나아간다). `value` 가 맞는 답(`answer`)이면 출구가 열리고 그 뒤로는 닫히지 않는다. 틀리면 턴만 쓰고 다시 답할 수 있다. 물음이 있는 판에서는 맞는 답을 하기 전까지 출구 칸이 벽처럼 막혀(`isBlocked()` 가 `true`, 걸으면 `blocked`) 닿지 못한다. 묻는 이가 없는 판에서 `answer` 를 부르면 턴을 쓰기 전에 예외.
- **8층의 열쇠 순서 `int[] hero.getKeyOrder()`(141단계부터)**: 8층 보스가 정한, 주워야 하는 열쇠 번호의 순서다. 열쇠 번호는 단계 데이터 `keys` 목록의 순서(0부터)이고, `keyOrder`(번호의 순열, 안 적으면 0, 1, 2 …)가 순서를 정한다. 판마다 다르고(변형 판마다 적는다) 난수가 아니라 고정값이다. 열쇠가 없는 판은 길이 0. 부를 때마다 새 배열을 준다(고쳐도 엔진 값은 그대로). 턴을 쓰지 않는다. 열쇠 칸에 **차례가 된 열쇠** 일 때 밟으면 주워지고(차례가 아닌 열쇠 칸은 그냥 지나친다), 열쇠를 다 줍기 전에는 출구 칸에 닿아도 탈출이 아니다(출구는 지나다니는 칸일 뿐이고 `isBlocked()` 는 `false`). 코드가 끝나도 열쇠가 남았으면 `failed`(`message`: 「열쇠를 순서대로 다 줍지 못해 출구가 열리지 않았다 (남은 열쇠 N개)」), Trace 의 `missedKeys` 에 못 주운 번호가 실린다.
- **10층의 주문 이름과 주문서 `String hero.getSpell()` · `Map<String, String> hero.getSpellBook()` · `void hero.cast(String spell)`(181단계부터)**: 10층 보스가 외친 주문 이름이 `getSpell()`(판마다 다르고 고정값, 공방 문이 없으면 `""`), 주문서가 `getSpellBook()`(주문 이름 → 그 주문이 여는 공방 문 이름, 공방 문이 없으면 빈 `Map`, 부를 때마다 새 `Map`)이다. 둘 다 턴을 쓰지 않는다. `cast(spell)` 은 제자리에서 한 턴을 쓰고(`rest()` 처럼 세계는 한 턴 나아간다), **바라보는 앞 칸이 닫힌 공방 문이고 `spell` 이 그 문을 여는 주문**(주문서에서 그 문 이름으로 이어진 이름)이면 문이 열려 걸을 수 있는 칸이 된다. 아니면 턴만 쓴다. 닫힌 공방 문은 벽처럼 막는다(`isBlocked()`·`canStep()` 이 막힘으로 읽는다). `null` 을 넘기면 턴을 쓰기 전에 예외.
- **시야**: 단계 데이터 `sight`(칸, 기본 3). 가로 칸 수 + 세로 칸 수가 `sight` 이하인 몬스터가 보인다(벽은 무시). `hero.scan()`·`scanList()`·`scanMap()` 과 `onEnemySeen` 이 같은 시야를 쓴다. 가까운 순(같으면 `id` 순).
- **`Enemy`**: 그 순간의 모습(바뀌지 않는다). `getX()` `getY()` `getDistance()`(챕터 8), `getId()` `getKind()`(`String`, 챕터 10). 단계 데이터 몬스터의 `kind`(선택, 기본 `"monster"`) 가 `getKind()` 다.
- **훑어보기 결과의 형**: 배열 `Enemy[] hero.scan()`(챕터 8) · `List<Enemy> hero.scanList()`(챕터 8) · `Map<String, Enemy> hero.scanMap()`(챕터 10, 키는 `id`).
- **이벤트 핸들러(챕터 9)**: `Adventure` 의 `onEnemySeen(Enemy e)` · `onBlocked()` · `onTreasure()` 를 `@Override` 로 덮어쓴다. 학생이 안 덮어쓰면 아무 일도 없다.
  - 모험가가 행동 하나를 끝내고 세계가 한 턴 나아간 **그 턴 끝**에 엔진이 부른다. 그 턴에 탈출·실패·시간 초과로 끝났으면 부르지 않는다.
  - 같은 턴에 여럿이면 순서는 `onBlocked` → `onTreasure` → `onEnemySeen`(가까운 순). `onEnemySeen` 은 시야에 **새로** 들어온 몬스터마다 한 번 — 계속 보이는 동안은 다시 안 부르고, 시야를 벗어났다 다시 들어오면 또 부른다. 실행이 시작될 때 이미 보이는 몬스터는 `run()` 이 시작되기 직전에 부른다.
  - 핸들러 안에서 `hero` 를 부르면 평소와 같은 턴이다(Trace 의 `line` 은 핸들러 안 줄). 핸들러 안에서 일어난 막힘·보물은 핸들러를 다시 부르지 않고, 핸들러가 끝나면 시야만 다시 살펴 새로 보이는 몬스터가 있으면 이어서 부른다.
  - 핸들러가 값을 `run()` 에 알리려면 클래스 필드(`field`, 챕터 9)를 쓴다. 핸들러가 끝나지 않으면 실행 시간 한도로 `timeout`. 예외는 `exception`.
- **인터페이스(챕터 10)**: `Strategy { void act(Hero hero); }` — 학생이 만드는 클래스가 구현한다(`class GoStraight implements Strategy`). `run()` 이 그 객체를 만들어 `s.act(hero)` 로 부른다. 상속·`extends` 는 학생이 만든 클래스끼리다(`Adventure` 상속은 늘 한다).
- **JDK 형**: `List` `ArrayList`(챕터 8), `Map` `HashMap` `String`(챕터 10)만 연다. 그 멤버 중 표에 있는 것(`size` `get` `add` / `put` `get` `containsKey` `size` `keySet` / `length` `equals` `charAt`)은 형이 열리면 같이 열린다.
- **문법 id → 처음 열리는 단계**는 아래 표의 `syntax` 줄. `nested`(반복 안의 반복)는 챕터 4. `switch`·`do`·`break`·`continue` 는 커리큘럼 표에 없어서 가까운 챕터에 붙였다(제작자가 단계에서 더 늦춰도 된다). `try`·`throw` 는 아직 어느 단계에도 안 열렸다.

## 코드 입구 글자 제한

학생 코드를 받는 모든 입구(서버 제출 `POST /api/progress/levels/{id}/submissions`·서버 실행 `POST /api/runner/run`·브라우저 실행)는 원문을 컴파일하기 전에 같은 규칙으로 거절한다. javac 와 판정기의 낱말 나누기가 같은 소스를 다르게 읽는 길(식별자 안 무시 글자·결합 부호·서로게이트 글자·역슬래시 + u)을 셈이 아니라 입구에서 막는 규칙이다.

- **허용 글자**: 인쇄 가능한 ASCII(U+0020–007E) · 탭 · 줄바꿈(LF) · 한글(음절 U+AC00–D7A3, 자모 U+1100–115E·1161–11FF·3131–3163·3165–318E·A960–A97C·D7B0–D7C6·D7CB–D7FB; 아무것도 안 그려지는 한글 채움 글자 U+115F·1160·3164 와 아직 배정되지 않은 자리는 뺀다). 한글 식별자·글(`"…"`) 안 한글·주석 속 한글은 그대로 된다.
- **거절**: 그 밖의 글자가 글·주석 안을 가리지 않고 원문 어디든 하나라도 있으면 거절한다 — javac 가 빼고 읽는 무시 글자(U+00AD·U+200B·U+FEFF …), 결합 부호, 서로게이트 글자(이모지), 제어 글자·CR·전각·따옴표 모양 글자(`“ ”`)·`·`·`—` 등.
- **역슬래시 + `u`**: javac 가 글 어디서든 먼저 글자로 풀어 버리므로(JLS §3.3) 원문에 `\u` 가 한 번이라도 있으면 거절한다(허용 글자 안이지만 따로 본다).
- **응답**: 서버는 HTTP 422 `{"message": …}`, 서버 제출 횟수도 세지 않는다. 브라우저는 컴파일 오류처럼 첫 줄 번호와 같은 문장을 보이고, 컴파일 오류 실행과 같게 `compile-errors` 로 한 번 센다(강사 화면의 실패·막힘 셈에만 들고 힌트 셈에는 안 든다 — `docs/progress.md`). 문장 둘(역슬래시 + `u` · 쓸 수 없는 글자)과 허용 구간은 엔진 리소스 `student-code-rules.json` 한 곳이 정본이다 — 브라우저(`web/src/runner/student-code.ts`)가 그 파일을 읽고, 서버·엔진(`SourceChars`)이 같은 값을 가졌는지 `SourceCharsTest` 가 본다.
- **엔진**: 입구를 비켜 `Simulation` 까지 온 그런 글은 코드를 읽는 별(보스 탈출 별·코드 별)을 주지 않는다.
- 단계 파일(모범 답·순진한 풀이·시작 코드·변형 시작 코드·힌트 뼈대의 빈칸 `▮` 을 뺀 글)은 모두 허용 글자 안이어야 한다(`SourceCharsTest`·`web/test/student-code.test.ts`) — 시작 코드를 그대로 내도 거절당하지 않는다.

## 챕터별 새 API·문법

<!-- api-table:begin (student-api.json 에서 생성. 손으로 고치지 않는다) -->

### 열리지 않음

| 종류 | id | 모양 | 단계 | 설명 |
|---|---|---|---|---|
| syntax | `try` | `try` | — | (어느 단계에도 아직 열리지 않았다) 예외를 잡는다 |
| syntax | `throw` | `throw` | — | (어느 단계에도 아직 열리지 않았다) 예외를 던진다 |

### 챕터 1 (1단계부터)

| 종류 | id | 모양 | 단계 | 설명 |
|---|---|---|---|---|
| method | `hero.step` | `hero.step()` | 1 | 앞으로 한 칸 간다 (step(1) 과 같다) |
| method | `hero.step` | `hero.step(int n)` | 1 | n칸 앞으로 간다 (n: 걸음 수, 한 칸이 한 턴). 앞이 막혀 있으면 그 자리에서 기다리고, 그 걸음도 n 에 센다 |
| method | `hero.turn` | `hero.turn(Direction d)` | 1 | d 쪽으로 돈다 (d: Direction.LEFT 또는 Direction.RIGHT) |
| method | `hero.turnLeft` | `hero.turnLeft()` | 1 | 왼쪽으로 돈다 |
| method | `hero.turnRight` | `hero.turnRight()` | 1 | 오른쪽으로 돈다 |
| method | `hero.rest` | `hero.rest()` | 15 | 제자리에서 한 턴 쉰다 (rest(1) 과 같다). 모험가는 그대로, 세계(몬스터·문·함정)만 한 턴 나아간다 |
| method | `hero.rest` | `hero.rest(int n)` | 15 | 제자리에서 n턴 쉰다 (n: 쉬는 턴 수, 한 턴마다 세계가 한 턴 나아간다) |
| type | `Direction` | `Direction` | 1 | 돌 방향 (LEFT·RIGHT) |
| constant | `Direction.LEFT` | `Direction.LEFT` | 1 | 왼쪽 (형이 열리면 같이) |
| constant | `Direction.RIGHT` | `Direction.RIGHT` | 1 | 오른쪽 (형이 열리면 같이) |

### 챕터 2 (21단계부터)

| 종류 | id | 모양 | 단계 | 설명 |
|---|---|---|---|---|
| syntax | `for` | `for` | 21 | 정해진 횟수만큼 반복 |

### 챕터 3 (41단계부터)

| 종류 | id | 모양 | 단계 | 설명 |
|---|---|---|---|---|
| syntax | `if` | `if` | 41 | 조건이 참이면 실행 |
| syntax | `else` | `else` | 41 | if 의 조건이 거짓일 때 실행 |
| method | `hero.isBlocked` | `hero.isBlocked()` | 41 | 앞 칸이 벽이거나 닫힌 문이면 true (턴을 쓰지 않는다) |
| method | `hero.canStep` | `hero.canStep()` | 41 | 앞 칸으로 갈 수 있으면 true (isBlocked() 의 반대) |
| method | `hero.isTrapAhead` | `hero.isTrapAhead()` | 41 | 한 칸 앞으로 가면 켜진 함정을 밟게 되면 true (지금 상태가 아니라 한 턴 뒤 상태로 본다) |
| method | `hero.isEnemyAhead` | `hero.isEnemyAhead()` | 41 | 한 칸 앞으로 가면 몬스터와 부딪히면 true |

### 챕터 4 (61단계부터)

| 종류 | id | 모양 | 단계 | 설명 |
|---|---|---|---|---|
| syntax | `while` | `while` | 61 | 조건이 참인 동안 반복 |
| syntax | `do` | `do` | 61 | 한 번 하고 조건이 참인 동안 반복 (do-while) |
| syntax | `nested` | `반복 안의 반복` | 61 | 반복문 안에 반복문을 넣는다 |
| syntax | `break` | `break` | 61 | 반복을 끝낸다 |
| syntax | `continue` | `continue` | 61 | 이번 바퀴를 건너뛰고 다음 바퀴로 간다 |

### 챕터 5 (81단계부터)

| 종류 | id | 모양 | 단계 | 설명 |
|---|---|---|---|---|
| syntax | `variable` | `변수` | 81 | 지역 변수를 만든다 (int n = 3;) |
| syntax | `operator` | `연산자` | 81 | + - * / % 와 대입·++·-- 로 계산한다 |
| syntax | `compare` | `비교` | 81 | < > <= >= == != 로 비교한다 (for 머리의 i < n 은 제외) |
| syntax | `logic` | `&& || !` | 81 | 그리고·또는·아니다로 조건을 묶는다 |
| syntax | `switch` | `switch` | 81 | 값에 따라 갈래를 나눈다 |
| method | `hero.getX` | `hero.getX()` | 81 | 지금 서 있는 칸의 가로 번호 (왼쪽이 0) |
| method | `hero.getY` | `hero.getY()` | 81 | 지금 서 있는 칸의 세로 번호 (위쪽이 0) |
| method | `hero.getFacing` | `hero.getFacing()` | 81 | 바라보는 방향 (Compass.NORTH·EAST·SOUTH·WEST) |
| method | `hero.getTurn` | `hero.getTurn()` | 81 | 지금까지 쓴 턴 수 |
| method | `hero.isDoorOpen` | `hero.isDoorOpen(int n)` | 81 | n번째 문이 지금 열려 있으면 true (n: 문 번호, 1부터 — 문이 하나뿐인 판은 1. 한 턴 뒤가 아니라 지금 열린 문만 본다. 턴을 쓰지 않는다) |
| method | `hero.getShout` | `hero.getShout()` | 81 | 5층 보스가 외친 수 (판마다 다르다. 턴을 쓰지 않는다) |
| type | `Compass` | `Compass` | 81 | 바라보는 방향 (NORTH·EAST·SOUTH·WEST) |
| constant | `Compass.NORTH` | `Compass.NORTH` | 81 | 위쪽 (형이 열리면 같이) |
| constant | `Compass.EAST` | `Compass.EAST` | 81 | 오른쪽 (형이 열리면 같이) |
| constant | `Compass.SOUTH` | `Compass.SOUTH` | 81 | 아래쪽 (형이 열리면 같이) |
| constant | `Compass.WEST` | `Compass.WEST` | 81 | 왼쪽 (형이 열리면 같이) |

### 챕터 6 (101단계부터)

| 종류 | id | 모양 | 단계 | 설명 |
|---|---|---|---|---|
| syntax | `method` | `메서드 정의` | 101 | run() 밖에 내 메서드를 만든다 (void walk() { }) |
| syntax | `params` | `매개변수` | 101 | 메서드가 값을 받게 한다 (void walk(int n) { }) |

### 챕터 7 (121단계부터)

| 종류 | id | 모양 | 단계 | 설명 |
|---|---|---|---|---|
| syntax | `return` | `return` | 121 | 메서드가 값을 돌려준다 (return n;) |
| method | `hero.ask` | `hero.ask()` | 121 | 7층 보스가 낸 물음의 수 (판마다 다르다. 턴을 쓰지 않는다) |
| method | `hero.answer` | `hero.answer(int value)` | 121 | 7층 보스에게 value 로 답한다 (value: 답하는 수, 한 턴을 쓴다. 맞으면 출구가 열린다) |

### 챕터 8 (141단계부터)

| 종류 | id | 모양 | 단계 | 설명 |
|---|---|---|---|---|
| syntax | `array` | `배열` | 141 | 같은 형의 값 여러 개를 줄 세운다 (int[] a = new int[3];, a[0]) |
| syntax | `foreach` | `for-each` | 141 | 배열·리스트의 값을 하나씩 꺼내 반복 |
| type | `Enemy` | `Enemy` | 141 | 보이는 몬스터 한 마리의 그때 모습 |
| method | `Enemy.getX` | `Enemy.getX()` | 141 | 몬스터의 가로 칸 번호 |
| method | `Enemy.getY` | `Enemy.getY()` | 141 | 몬스터의 세로 칸 번호 |
| method | `Enemy.getDistance` | `Enemy.getDistance()` | 141 | 모험가까지 가로 칸 수 + 세로 칸 수 (벽은 무시) |
| method | `hero.scan` | `hero.scan()` | 141 | 시야 안 몬스터를 가까운 순의 Enemy[] 로 (없으면 길이 0) |
| method | `hero.scanList` | `hero.scanList()` | 141 | 시야 안 몬스터를 가까운 순의 List<Enemy> 로 |
| method | `hero.getKeyOrder` | `hero.getKeyOrder()` | 141 | 8층 보스가 정한 열쇠 순서: 주울 열쇠 번호를 차례대로 담은 int[] (판마다 다르다, 열쇠가 없으면 길이 0) |
| type | `List` | `List` | 141 | 순서 있는 값 목록 (List<Enemy>) |
| type | `ArrayList` | `ArrayList` | 141 | List 를 만드는 클래스 (new ArrayList<>()) |
| method | `List.size` | `List.size()` | 141 | 목록에 든 값의 개수 (형이 열리면 같이) |
| method | `List.get` | `List.get(int index)` | 141 | index 번째 값 (index: 0부터 센 자리) (형이 열리면 같이) |
| method | `List.add` | `List.add(E value)` | 141 | 목록 끝에 value 를 더한다 (value: 더할 값) (형이 열리면 같이) |

### 챕터 9 (161단계부터)

| 종류 | id | 모양 | 단계 | 설명 |
|---|---|---|---|---|
| syntax | `field` | `필드` | 161 | 클래스 안에 값을 보관한다 (boolean seen = false;) |
| event | `onEnemySeen` | `onEnemySeen(Enemy e)` | 161 | 몬스터가 시야에 새로 들어오면 불린다 (e: 그 몬스터) |
| event | `onBlocked` | `onBlocked()` | 161 | 벽·닫힌 문에 막혀 제자리에서 한 턴을 쓰면 불린다 |
| event | `onTreasure` | `onTreasure()` | 161 | 보물 칸을 처음 밟으면 불린다 |

### 챕터 10 (181단계부터)

| 종류 | id | 모양 | 단계 | 설명 |
|---|---|---|---|---|
| syntax | `class` | `클래스 정의` | 181 | 내 클래스를 만든다 (필드·생성자·메서드를 묶는다) |
| syntax | `extends` | `extends` | 181 | 다른 클래스를 이어받는다 (상속) |
| syntax | `interface` | `interface` | 181 | 인터페이스를 만들거나 implements 로 구현한다 |
| syntax | `string` | `문자열` | 181 | "글" 과 String 으로 글자를 다룬다 |
| method | `hero.scanMap` | `hero.scanMap()` | 181 | 시야 안 몬스터를 id → Enemy 의 Map<String, Enemy> 로 (가까운 순) |
| method | `hero.getSpell` | `hero.getSpell()` | 181 | 10층 보스가 외친 주문의 이름 — 문 이름이 아니다 (판마다 다르다) |
| method | `hero.getSpellBook` | `hero.getSpellBook()` | 181 | 주문서: 주문 이름 → 그 주문이 여는 공방 문 이름의 Map<String, String> (판마다 다르다) |
| method | `hero.cast` | `hero.cast(String spell)` | 181 | 앞 칸의 닫힌 공방 문에 주문을 외친다 (spell: 주문 이름, 한 턴). 그 문을 여는 주문이면 문이 열린다 |
| method | `Enemy.getId` | `Enemy.getId()` | 181 | 몬스터 이름표 (예: "m1") |
| method | `Enemy.getKind` | `Enemy.getKind()` | 181 | 몬스터 종류 (예: "skeleton") |
| type | `Hero` | `Hero` | 181 | 모험가의 형 (메서드가 hero 를 받을 때) |
| type | `Strategy` | `Strategy` | 181 | 모험가를 받아 행동하는 클래스가 구현하는 인터페이스 |
| override | `Strategy.act` | `Strategy.act(Hero hero)` | 181 | Strategy 를 구현하는 클래스가 채우는 메서드 (hero: 조종할 모험가) |
| type | `Map` | `Map` | 181 | 이름표 → 값 짝 모음 (Map<String, Enemy>) |
| type | `HashMap` | `HashMap` | 181 | Map 을 만드는 클래스 (new HashMap<>()) |
| method | `Map.put` | `Map.put(K key, V value)` | 181 | key 에 value 를 짝지어 넣는다 (key: 이름표, value: 값) (형이 열리면 같이) |
| method | `Map.get` | `Map.get(K key)` | 181 | key 에 짝지은 값 (key: 이름표, 없으면 null) (형이 열리면 같이) |
| method | `Map.containsKey` | `Map.containsKey(K key)` | 181 | key 가 들어 있으면 true (key: 이름표) (형이 열리면 같이) |
| method | `Map.size` | `Map.size()` | 181 | 들어 있는 짝의 개수 (형이 열리면 같이) |
| method | `Map.keySet` | `Map.keySet()` | 181 | 들어 있는 이름표를 모두 모은 것 (for 로 하나씩 꺼낸다) (형이 열리면 같이) |
| type | `String` | `String` | 181 | 글자 묶음 |
| method | `String.length` | `String.length()` | 181 | 글자 수 (형이 열리면 같이) |
| method | `String.equals` | `String.equals(String other)` | 181 | other 와 글이 같으면 true (other: 견줄 글) (형이 열리면 같이) |
| method | `String.charAt` | `String.charAt(int index)` | 181 | index 번째 글자 (index: 0부터 센 자리) (형이 열리면 같이) |

<!-- api-table:end -->
