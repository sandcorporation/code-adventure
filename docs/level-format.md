# 단계 데이터 형식

단계 하나 = 파일 셋. 모두 `levels/` 에 둔다. 파일을 더하면 `LevelsTest` 가 저절로 시험한다. 칸의 정본은 `levels/level.schema.json` 이고 `LevelSchemaTest` 가 모든 단계를 그것으로 검사한다 — 문서·스키마에 없는 칸(`hidden`·`chapter` 같은)은 실패한다. 칸을 더하려면 스키마·이 문서·읽는 쪽 코드를 함께 고친다.

## 단계를 바꾸는 길

- 개발 스택에서 **단계 JSON 을 고치면 백엔드를 다시 띄운다.** 화면(`npm run dev`)은 파일을 바로 읽지만 서버 판정은 시작 때 jar 리소스로 복사한 옛 단계를 쓴다(`backend/build.gradle.kts` 의 `bundleLevels`).

- 단계 수는 고정이다: 층(챕터) `c` 는 `level-(20(c-1)+1)`~`level-(20c)` 스무 개이고 스무 번째가 보스방이다(1–10층 = `level-001`~`level-200`). 숨은 던전은 층마다 하나, `level-(900+c)`(`level-901`~`level-910`). 번호를 더하거나 빼지 않고 있는 단계의 파일 셋을 고친다 — 번호가 난이도 곡선·API 열림 표·진행 규칙의 열쇠다.
- **단계를 더하는 길은 없다(막혀 있는 까닭)**: 한 층이 정확히 스무 개라는 가정이 한 곳에 있지 않고 여럿에 걸려 있다 — 완주 배지(층의 20단계가 모두 3별)·보스방 관문(층 별의 60%)·숨은 던전 열쇠(`web/src/app/rules.ts`·`web/src/app/levels.ts` 의 `LEVELS_PER_CHAPTER`·`CHAPTER_COUNT`, 서버의 같은 상수 `UnlockRules`), 난이도 곡선(`DifficultyCurveTest`)·변형 범위(`LevelsTest` 의 `LAST_VARIANT_LEVEL`). 파일 하나(`level-201.json`)만 더하면 어느 층에도 속하지 않아 어디서도 열리지 않는다 — `LevelsTest.levelFilesBelongToAFloorOrHiddenDungeon` 이 층·숨은 던전 번호 밖의 단계 파일(과 빠진 단계)을 빨강으로 막는다. 층을 늘리거나 층마다 단계 수를 바꿔야 하면 위 규칙 파일과 곡선·변형 시험의 상수를 함께 고치는 별도 작업이다 — 그 전에는 새 내용을 넣을 단계를 골라 위 「갈아 끼우는 차례」로 새로 짠다.
- 단계를 갈아 끼우는 차례(번호는 그대로 두고 내용만 새로 짠다). 한 단계의 파일 셋을 모두 맞춘다:
  1. `level-NNN.json` — `map`(그 층의 `levels/map-grammar.json` 범위 안: 가로·세로·방·갈림·턴 한도)·`turnLimit`·`stars`·`api`/`newApi`(표의 `since` 가 이 번호 이하, 앞 단계의 `api` 가 이어짐)·`startCode`·`hints`(챕터 1–3 은 `skeleton` 필수)·`variants`(41–200단계)·`boss`/`bossConcept`(3–10층 보스방)·`ask`/`shout`/`keys` 같은 그 층의 칸.
  2. `level-NNN.solution.java` — 열린 API 만 쓰고 모든 판에서 3별.
  3. `level-NNN.naive.java` — 그 단계까지 배운 것만 쓴 풀이, 2별 이하이고 코드 별을 놓친다.
  4. 단계 JSON 의 `naiveExpect` — 순진한 풀이를 돌려 엔진이 낸 값을 받아 적고 설계 의도와 맞는지 본다(아래 「순진한 풀이 기대」).
  5. 지도 곡선·문법: `./gradlew :engine:test` 가 `MapGrammarTest`·`DifficultyCurveTest` 로 본다. 단계를 바꾸면 `docs/level-map-baseline.md` 의 단계별 행(판 크기·방·갈림·점수)이 바뀌므로 곡선 위반 수가 0 그대로여도 `./gradlew :engine:levelBaseline` 으로 다시 쓰고 같이 커밋한다(`LevelBaselineDocTest` 가 지금 단계와 어긋난 문서를 빨강으로 잡는다).
  6. 시작 코드는 일부러 덜 된 초안이어야 한다 — 그대로 돌려 ★★★ 이면 `StartCodeStarsTest` 가 실패한다.
  7. 학생 API·시작 코드·변형을 바꿨으면 `cd web && npm run test:runner`.
  8. 단계에 묶인 화면 시험 기록(`web/fixtures/` 아래 — 실마리·보스방 기록 `first-floor/`·`boss-fail/`·`door-fail/`·`exception/`·`clue*/`·`world/`, 그리고 `level-NNN.trace.json` 같은 Trace)을 다시 만든다. 엔진 시험은 초록인데 이 기록에 박힌 옛 Trace 때문에 화면 시험(`hint-point.test.ts`·`first-floor-fail.test.ts`·`boss-fail-notes.test.ts` …)만 빨개지는 일을 막는다(예: 1-4 를 바꾸면 `first-floor/l04-*.json` 이 옛 지도로 남아 `hint-point.test.ts` 가 빨강). 실마리 기록: `./gradlew :engine:testClasses` 뒤 `cd web && node --experimental-strip-types scripts/rerecord-fail.ts level-004`(그 단계에 묶인 기록의 코드 `body` 를 지금 엔진으로 다시 돌려 같은 자리에 덮어쓴다. 새 기록은 `scripts/record-fail.ts`). Trace 기록: `UPDATE_FIXTURES=1 ./gradlew :engine:test --tests "*TraceFixtureTest"`. 다시 만든 기록이 달라졌으면 그 차이가 단계를 바꾼 뜻과 맞는지 보고 같이 커밋한 뒤, `web/fixtures/` 를 읽는 시험 전부를 돈다: `cd web && node --experimental-strip-types --test $(grep -rl fixtures test)`(시험 이름을 이 문서에 늘어놓지 않는다 — 목록이 이 명령 하나다. 경로를 `../fixtures` 가 아니라 `join(root, "web/fixtures/…")` 꼴로 적은 `layout-source.test.ts` 도 잡히게 글자 `fixtures` 만 찾는다). 같은 Trace 기록(`level-NNN.trace.json`)을 화면에서 재생하는 `web/e2e/step.spec.ts` 도 단계를 바꾼 뒤 같이 돈다: `cd web && npm run e2e -- e2e/step.spec.ts`. 1층(1–19단계)을 바꿨으면 1층 문장을 박은 `fail-note.test.ts` 도 같이 돈다 — 이 시험은 기록도 단계 파일도 읽지 않고 단계 번호(`level-001`·`level-005`)와 쉬운 말 문장만 박아 두어, 1층 문장(`EASY_SENTENCES`)·한도(`EASY_MAX_CHARS`)·힌트 여는 때를 건드리는 일이면 빨개진다.
- 화면에서 보기: `cd web && npm ci && npm run prepare:runner` 로 실행기를 만든 뒤(처음 한 번, 엔진·단계를 고치면 다시) `npm run dev` 를 띄우고 `http://localhost:5173/#/level/level-121` 을 연다. 옛 주소 `/?level=level-121` 도 읽는다. 학생(손님 포함)은 앞 단계를 풀지 않은 단계·보스방(스무 번째)·숨은 던전을 주소로 못 열어 지도로 돌아가므로, 새로 짠 단계는 **강사·관리자 계정으로 로그인해 여는 것**이 가장 빠르다(백엔드와 함께 띄운 설치본·개발 스택에서 잠금 예외). 개발 스택의 계정은 백엔드를 `DUNGEON_ADMIN_USERNAME`·`DUNGEON_ADMIN_PASSWORD`(8자 이상)를 정해 띄우면 첫 관리자로 생기고(README 「로그인·진도 서버」), 설치본은 `.env` 의 같은 값이다. 8080 이 쓰이면 `SERVER_PORT` 를 바꾸고 `DUNGEON_API` 를 같은 주소로 맞춘다. 로그인 없이 개발 서버만 쓸 때는 앞 단계(보스방·숨은 던전은 별·완주)를 진도에 채워 두거나, 잠금과 무관한 시험용 번호(`/?level=<id>` 의 `web/e2e/fixtures/` 단계)로 본다.
- 고친 뒤: `./gradlew :engine:test --tests 'kr.sandcorp.dungeon.LevelsTest'`(아래 「변형을 만들 때」의 확인 명령 참고). 시작 코드·모범 답안·API 목록·변형을 바꿨으면 `cd web && npm run test:runner` 도 돈다.

| 파일 | 내용 |
|---|---|
| `level-NNN.json` | 단계 데이터 |
| `level-NNN.solution.java` | 모범 답안. 시험이 3별(놓친 별 없음)을 본다 |
| `level-NNN.naive.java` | 그 단계까지 배운 것만 쓴 순진한 풀이. 시험이 2별 이하이고, 단계 JSON 의 `naiveExpect` 와 같은 별·판을 받고 놓치는지 본다 |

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
| `map` | 줄마다 같은 길이. `#` 벽 · `P` 장식 막힘 칸(책상·통·기둥, 아래 「장식 막힘 칸」) · `.` 바닥 · `S` 모험가 시작(하나) · `E` 출구(하나) · `T` 보물(없거나 하나). 지도 밖은 벽 |
| `heroDir` | 시작 방향 `N`·`E`·`S`·`W` (기본 `E`) |
| `turnLimit` | 턴 한도. 넘으면 `timeout` (기본 100) |
| `sight` | 시야(칸, 기본 3). 가로+세로 거리가 이 안인 몬스터가 `hero.scan()`·`onEnemySeen` 에 보인다 |
| `variants` | (선택, 챕터 3–10 = 41–200단계만) 세계 변형 목록. 아래 「세계 변형」. 없으면 지금과 같다 |
| `columnNote` | (선택, 5-20 만) `true` 만 적는다. 결과 카드가 못 푼 판에서 문·출구 칸의 가로 번호(`hero.getX()` 와 견줄 값)를 말한다. 변형 판마다 문·출구 칸이 다르면 기본 판 값을 박게 이끌므로, 모든 변형 판의 칸이 기본 판과 같을 때만 켠다(화면이 한 번 더 확인한다) |
| `boss` | (선택, 3–10층의 20번째 보스방) `true` 만 적는다(보스방이 아니면 칸을 두지 않는다). 있으면 `variants` 가 꼭 있어야 하고, 탈출 별이 모든 변형 판에서 출구에 닿아야 받는 별이 된다. 아래 「세계 변형」 |
| `bossConcept` | (`boss` 와 함께, 보스방엔 꼭) 그 층 개념: `if`(3층) · `while`(4층) · `variable`(5층) · `method`(6층) · `return`(7층) · `array`(8층) · `event`(9층) · `class`(10층). 모든 판에서 출구에 닿아도 이 개념이 걸음에 쓰이지 않았으면 탈출 별이 없다. 아래 「보스 개념 판정」 |
| `keys` | (선택, 8층) `[{ "x": 열, "y": 줄 }, …]` 열쇠 칸. 번호는 목록 순서(0부터). 벽·`S`·`E`·`T`·다른 열쇠·공방 문과 겹치지 않는다. 있으면 열쇠를 `keyOrder` 순서대로 다 주워야 출구에서 탈출한다. 아래 「열쇠와 공방 문」 |
| `keyOrder` | (선택) 열쇠 번호의 순열(`0 … n-1` 을 한 번씩). 안 적으면 `0, 1, 2 …`. `hero.getKeyOrder()` 가 읽는다. `keys` 없이 적으면 거절 |
| `gates` | (선택, 10층) `[{ "name": 이름, "x": 열, "y": 줄 }, …]` 공방 문. 열리기 전에는 벽처럼 막는다. 이름은 겹치지 않는다 |
| `spell` | (선택, 10층) 10층 보스가 외친 주문 이름. `hero.getSpell()` 이 읽는다. `gates` 가 있으면 `spellBook` 의 주문이어야 한다 |
| `spellBook` | (선택, 10층) `{ 주문 이름: 공방 문 이름 }`. `hero.getSpellBook()` 이 읽는다. 값은 모두 `gates` 의 이름 |
| `shout` | (선택, 5층 보스) 외친 수. 0 이상의 정수. `hero.getShout()` 이 읽는다. 없으면 `getShout()` 은 0. 아래 「외친 수와 물음」 |
| `ask` | (선택, 7층 보스) `{ "question": 정수, "answer": 정수 }` 보스의 물음과 맞는 답. `hero.ask()`·`hero.answer(v)` 가 쓴다. 있으면 맞는 답을 하기 전까지 출구가 닫혀 있다 |
| `monsters` · `doors` · `traps` | 움직이는 것들. 아래 「몬스터·문·함정」 (없으면 빈 단계) |
| `timeLimitMs` | 실행 시간 한도(밀리초, 기본 2000). 넘으면 `timeout` (`while(true) {}` 처럼 `hero` 를 안 부르는 코드도) |
| `stars` | 별 조건. 탈출은 늘 판정. 보물 별은 지도에 `T` 가 있으면 판정(보물 칸을 밟고 탈출 — `variants` 가 있으면 모든 변형 판에서도 보물을 주워야 한다). 코드 별은 `code` 가 `{"maxLines": N}`(`run()` 안 코드 줄 수 N 이하) 또는 `{"uses": ["for"]}`(개념을 쓴다) — 둘 다 적으면 하나만 맞아도 받는다. `null` 은 자리만(`pending`) |
| `api` | 열린 API·문법 id 목록([student-api.md](student-api.md)). 단계 시험이 모범 답안·순진한 풀이가 이 안의 것만 쓰는지, 그리고 id 가 이 단계 번호 이하에 열리는 것인지 본다. 꼭 적는다 |
| `startCode` · `visible` | 편집기가 쓴다(아래 「편집기 칸」). 엔진은 읽지 않는다 |
| `newApi` · `hints` | 편집기·힌트가 쓴다(아래 「편집기 칸」) |
| `naiveExpect` | (필수) 순진한 풀이가 받는 별·놓치는 별·보물을 못 줍는 판·(보스방) 출구에 못 닿는 판. 아래 「순진한 풀이 기대」. 엔진은 읽지 않고 시험만 읽는다 |

## 장식 막힘 칸

`P` 는 엔진에서 `#` 과 한 글자도 다르지 않은 벽이다 — 걷기는 막히고(`blocked`), `hero.isBlocked()`·`canStep()` 도 벽으로 본다. 열쇠·공방 문·몬스터 길도 벽처럼 거절한다. 측정기(`MapStats`·`MapGrammar`)는 엔진이 벽으로 읽는 칸(`Level.isWall`)을 세므로 `#` 를 `P` 로 바꿔도 판 크기·방 수·갈림 수·난이도 점수는 그대로다. 규칙은 소품 모형을 모른다(`Level.isDecor` 는 화면이 읽는다).

화면은 `P` 칸마다 장소의 장식 소품(`web/regions.json` 의 `decor`: 책상·통·기둥 …) 하나를 바닥 위에 세운다. 장식 모형 높이는 벽(0.5, #63)을 넘지 않는다 — 시험(`web/test/props.test.ts`·`model-height.test.ts`)이 장소 표의 모든 장식 모형을 본다. 벽 칸 위의 소품과 달리 길 한가운데가 아니라 벽 줄 가까이에 두어 길을 좁히지 않게 그린다(맞닿는 길 칸이 하나인 벽 칸을 바꾼다).

## 세계 변형

챕터 3–10(41–200단계)의 보물은 처음부터 보이지만 그 단계의 개념(반복·조건·메서드 …)을 써야만 닿는다. 정해진 걸음 수를 세어 쓴 풀이(`hero.step(6)` …)가 보물 별을 못 받게, 단계마다 길이·보물 위치를 바꾼 판 2–3개를 `variants` 에 둔다. 챕터 1–2(1–40단계)에는 두지 않는다 — 감지가 없어 모든 풀이가 정해진 행동 줄과 같으므로 보물을 주우면 보물 별이다(`LevelsTest` 가 41 미만·200 초과 단계의 변형을 거절한다).

```json
"variants": [
  { "name": "짧은 복도", "map": ["######", "#S...#", "####.#", "####.#", "####T#", "####E#", "######"] },
  { "name": "긴 복도", "map": ["###########", "#S........#", "#########.#", "#########T#", "#########E#", "###########"] }
]
```

| 칸 | 뜻 |
|---|---|
| `name` | 판 이름(필수, 겹치지 않게). 결과에 「놓친 판」으로 보인다 |
| `map` | 이 판의 지도(필수). `S`·`E`·`T` 가 하나씩 — 보물 `T` 가 꼭 있어야 한다. 크기·시작·출구·보물 위치를 마음대로 바꾼다 |
| `heroDir` · `turnLimit` · `monsters` · `doors` · `traps` · `shout` · `ask` · `keys` · `keyOrder` · `gates` · `spell` · `spellBook` | (선택) 적으면 기본 판의 것을 덮어쓴다. 안 적으면 기본 판의 값을 그대로 쓴다. 몬스터 순찰 길은 이 판의 지도 위에서도 유효해야 한다 |

그 밖의 칸(별 조건·`api`·시작 코드·`sight`·`timeLimitMs` …)은 단계 하나에 하나뿐이다. 변형에 쓸 수 없는 칸을 적으면 `Level.parse` 가 거절한다. 기본 판 `map` 에도 `T` 가 있어야 한다.

판정(`Simulation.run`·`runInline`):
- 같은 학생 코드를 기본 판과 모든 변형 판에서 돌린다. 컴파일은 한 번이고 판마다 학생 클래스를 새로 만들어(`new`) 돌린다 — 필드 값이 판 사이에 남지 않는다.
- 화면에 보이고 되감기에 쓰이는 Trace 는 기본 판의 것이다. 코드 별은 기본 판 기준 그대로다. 탈출 별도 기본 판 기준이되, 보스방(`"boss": true`)만 아래처럼 모든 판을 본다.
- 보스방의 탈출 별 = 기본 판에서 탈출 **그리고** 모든 변형 판에서 출구에 닿음. 기본 판 하나만 외운 풀이가 보스를 이기지 못하게 한다. 출구에 못 닿은 판의 이름이 Trace 의 `missedEscapeWorlds` 에 실리고 `missed.escape` 에 「다른 판(…)에서는 출구에 못 닿았다 — 모든 판에서 출구에 닿으면 ⭐ 하나 더」로 나온다. 보스방은 기본 판에서 탈출했으면 변형 판을 돌린다(보물을 놓쳤어도). 보물 별 규칙은 아래 그대로다.
- 보물 별 = 기본 판에서 보물을 밟고 탈출 **그리고** 모든 변형 판에서 보물을 주움(변형 판은 탈출까지는 따지지 않는다. 다만 물음 `ask`·외침 `shout`·문 `doors` 가 있는 판은 읽은 값으로 길을 열어야 하므로 탈출까지 해야 깬 판으로 센다 — 기본 판의 물음 값을 상수로 답하는 풀이를 막는다). 못 주운 판의 이름이 Trace 의 `missedWorlds` 에 실리고 `missed.treasure` 에 한 줄로 나온다.
- 기본 판에서 이미 보물 별을 놓쳤으면 변형 판을 돌리지 않는다(결과가 같다. 멈추지 않는 코드가 판 수만큼 시간을 쓰지 않는다). 보스방은 기본 판에서 탈출하지 못했을 때만 돌리지 않는다. 이때 `missedWorlds` 는 기본 판에서 보물을 주웠을 때만 센다.

### 변형을 만들 때 (단계 채우는 법)

규칙: **변형은 순진한 풀이(`.naive.java`)를 깨고 모범 답안(`.solution.java`)은 통과해야 한다.**
- 모범 답안은 모든 판에서 보물을 줍는다 → 보물 별 포함 3별. 판이 달라도 그 단계의 개념으로 풀면 되게 만든다(걸음 수·방향 전환 위치만 바꾼다. 학생의 `startCode` 반복 횟수 같은 숫자 안에서 끝나는지도 확인한다).
- 순진한 풀이는 기본 판에서는 보물을 주워도 변형 판 중 하나 이상에서 놓친다 → 보물 별 `MISSED` 와 `missedWorlds` 가 비지 않음. 변형이 순진한 풀이를 못 깨면 시험이 실패한다.
- 변형마다 순진한 풀이가 놓치게 하되, 풀이를 못 깨는 변형은 두지 않는다(모든 변형이 일을 한다: 길이가 달라지는 판, 보물 위치가 달라지는 판 …).
- 보스방(`"boss": true`): 모범 답안은 모든 변형 판에서 출구에 닿는다(3별이라 저절로 시험된다). 순진한 풀이(기본 판 걸음을 외운 풀이)는 변형 판 하나 이상에서 출구에 못 닿게 만든다 → 탈출 별 `MISSED` 와 `missedEscapeWorlds` 가 비지 않음. 이것을 `naiveExpect.missedEscapeWorlds` 에 적는다.

후보 찾기 도구: `./gradlew -q :engine:variants --args='42-60 [apply]'`(`VariantLab`). 지도를 한 줄 늘이거나 줄이고·보물을 모범 답안이 걷는 길 위로 옮기고·함정·문 시각을 바꾼 후보를 만들어 위 두 규칙으로 거른 뒤 종류별로 2–3개를 보여 주고(`apply` 면 단계 파일에 넣는다), `check` 는 단계 파일에 이미 있는 변형을 하나씩 본다. 순진한 풀이가 기본 판에서 보물을 못 주우면(함정에 걸리는 풀이 등) `replay` 가 모범 답안의 행동(걸음 수·쉬는 턴)을 그대로 옮긴 풀이로 바꿔 쓴다. 후보가 없는 단계는 모범 답안이 판에 박힌 값을 쓰는 것이니 일반화해 고치거나 손으로 변형을 쓴다.

변형을 많이 채울 때는 `scripts/variants/` 를 쓴다: `variants.py`(복도 한 줄 지도를 걸음 수 목록으로 그리고 `variants` 를 단계 파일에 쓴다), `check.sh 121 124-130 [--worlds]`(엔진 클래스만으로 단계마다 모범 답안·순진한 풀이를 돌려 판별 규칙을 한 줄로 보인다), `tune.py`(변형 `turnLimit` 을 모범 답안 턴 수 + 여유로 맞춘다).

확인 명령(엔진 시험만으로 된다):

```sh
./gradlew :engine:test --tests 'kr.sandcorp.dungeon.LevelsTest' --tests 'kr.sandcorp.dungeon.LevelSchemaTest'
```

`LevelsTest` 의 「변형: 모범 답안은 모든 판에서 보물, 순진한 풀이는 보물 별 MISSED」가 변형이 있는 단계마다 위 두 규칙을 본다. 변형이 아직 없는 챕터 3–10 단계는 이 시험을 건너뛰고, 건너뛴 수를 출력(`변형 없는 챕터 3–10 단계 N/160 건너뜀`)과 `engine/build/levels-without-variants.txt`(단계 목록)에 남긴다 — 변형을 채우면 N 이 줄고 0 이 되면 끝이다. 한 판씩 직접 보려면 `./gradlew -q :engine:play --args='<단계 번호> <학생 코드 파일>'` (놓친 판이 「놓친 판:」 줄로 나온다). 단계를 더하거나 고치면 브라우저 쪽도 같은 판정인지 `cd web && npm run test:runner`(변형 단계는 표본에서 빠지지 않는다)를 돈다.

### 보스 개념 판정

보스방의 탈출 별은 변형 판 전부에서 출구에 닿는 것에 더해 `bossConcept` 의 개념이 **걸음에 쓰였을 때** 받는다(`ConceptUse`, 브라우저 TeaVM 과 서버 재판정이 같은 엔진 코드를 쓴다). 코드 모양(낱말)에 실행 기록(걸음 = hero 명령이 일어난 소스 줄)을 더해 본다:

| 개념 | 쓰였다고 보는 때 |
|---|---|
| `if` · `while` | 걸음이 if·else 갈래 / while·do 몸 안에서 일어났다(그 안에서 부른 내 메서드의 걸음 포함) |
| `variable` | 선언한 변수(반복문 머리의 셈 변수는 뺀다)가 일어난 걸음의 인자, 걸음이 일어난 갈림·반복문의 머리에 쓰였다 |
| `method` | 내가 만든 메서드(run·이벤트 메서드 제외) 몸 안에서 걸음이 일어났다 |
| `return` | 값을 돌려주는 내 메서드의 호출 결과가 걸음의 인자·갈림 조건에 쓰이거나, 그 결과를 담은 변수가 그렇게 쓰였다 |
| `array` | 배열·리스트(또는 foreach 가 도는 것)가 걸음의 인자·갈림 조건에 쓰였다 |
| `event` | 엔진이 부른 이벤트 메서드(`onBlocked`·`onEnemySeen`·`onTreasure`) 안에서 턴이 쓰였다 |
| `class` | main 클래스가 아닌 클래스 몸 안에서 걸음이 일어났다 |

쓰지 않는 while·빈 메서드를 덧붙이거나 메서드를 run() 안에 풀어 써서는 통과하지 못한다(`BossConceptBypassTest`, 서버 재판정은 `BossConceptApiTest`). 놓치면 탈출 별 안내 글이 개념 이름만 말한다(답을 알려 주지 않는다). 한 줄에 구조 안팎의 걸음이 섞이면 그 줄은 안으로 세지 않는다. 소스를 모르고 돌리는 경우(`Simulation.run(level, student)`)는 개념을 판정하지 않는다 — 화면·서버는 늘 소스를 준다.

서버(JVM)는 걸음마다 부른 쪽 줄 사슬도 기록해, 구조 안에서 부른 내 메서드는 그 호출 줄에서 걸음이 정말 일어났을 때만 구조 안의 걸음으로 센다(`while (never) { tick(); }` 처럼 죽은 구조 안에 이름만 적어서는 통과하지 못한다). 브라우저는 호출 사슬을 읽지 못해 이름이 닿는 범위로 본다 — 이 우회는 서버 재판정에서 걸러진다. 판정기는 원문을 그대로 읽는다 — javac 의 `\uXXXX` 글자 풀기를 흉내 내지 않는다. 입구(서버 제출·서버 실행·브라우저 실행)가 원문에 역슬래시 + `u` 가 한 번이라도 있거나 허용 글자(인쇄 가능한 ASCII·탭·줄바꿈·한글) 밖의 글자가 하나라도 있으면 거절하고(`docs/student-api.md` 「코드 입구 글자 제한」), 그래도 엔진까지 온 그런 글은 코드를 읽는 별(보스 탈출 별·코드 별)을 주지 않는다.

## 층별 지도 문법

`levels/map-grammar.json` 한 파일에 층 1–10 의 지도 문법과 상한이 있다. 측정기(`MapStats`)가 잰 값을 `MapGrammar.violations` 가 이 범위에 대 본다. 상한: 판 29×17, 턴 한도 112(변형 판 포함).

| 칸 | 뜻 |
|---|---|
| `floor` · `place` | 층 번호·장소 이름 |
| `width` · `height` · `rooms` · `forks` | `[최소, 최대]`. 판 가로·세로, 방 수(3×3 열린 덩어리), 갈림 수. 기본 판으로 잰다 |
| `device` | 그 층 고유 장치 한 줄(지도 설계 기준. 시험이 재지는 않는다) |
| `api` | 고유 장치가 기대는 학생 API `{id, since}`. 표(`student-api.json`)의 `since` 가 같고 그 층 안이며, 그 전 단계의 `api` 목록에 없어야 한다(시험, 어기면 실패) |
| `pending` | (선택) 아직 표에 없는 API 를 기다리는 티켓 |

`MapGrammarTest` 가 파일 자체(층 1–10, 상한 안, 범위 순서)를 실패로 시험하고, 지금 1–200단계를 문법에 대 본 위반 수·첫 사용 단계 `api` 목록 경고를 `engine/build/map-grammar-violations.txt` 에 남긴다(실패로 올린 층 밖은 경고만, 빌드는 안 깨진다). 같은 수가 `docs/level-map-baseline.md` 머리에 있다. 1–10층(층마다 20번째 보스방을 뺀 1–19·21–39 … 181–199단계)은 문법·난이도 곡선 어긋남이 시험을 깬다. `LevelMeasures.ENFORCED_FLOORS` 가 실패로 올린 층 수이고(지금 10 — 1–10층 전부), 아직 올리지 않은 층이 있으면 그 층은 경고로만 남는다. 층 지도를 새로 그린 티켓이 그 상수를 하나 올린다. 보스방(20번 자리)은 문법 시험 밖이다.

## 순진한 풀이 기대

`level-NNN.naive.java` 가 무엇을 받고 무엇을 놓치려고 만든 풀이인지 단계 JSON 에 적는다. `LevelsTest` 의 「순진한 풀이는 기대한 별만 받고…」가 순진한 풀이를 돌려 이 기대와 한 글자도 다르지 않은지 본다. 기대가 없거나 어긋나면 그 단계 시험이 실패한다(`LevelSchemaTest` 도 칸이 없으면 실패). 「2별 이하」만 보던 때는 순진한 풀이가 엉뚱한 별을 놓쳐도(보물 별을 받아야 하는데 탈출 별을 놓쳐도) 통과했다.

```json
"naiveExpect": { "earns": ["escape"], "misses": ["treasure", "code"], "missedWorlds": ["긴 복도"] }
```

| 칸 | 뜻 |
|---|---|
| `earns` | 순진한 풀이가 받는 별 종류(`escape`·`treasure`·`code`) |
| `misses` | 놓치는 별 종류. 어느 쪽에도 없는 종류는 판정 규칙이 없는 자리(`pending`)여야 한다 |
| `missedKeys` | 순서대로 줍지 못하는 열쇠 번호(Trace 의 `missedKeys`). 열쇠가 없는 단계는 빈 목록 |
| `missedWorlds` | 보물을 못 줍는 변형 판 이름(Trace 의 `missedWorlds`). 변형 판 이름이 보물의 id 다. 변형이 없는 단계는 빈 목록이고 보물 별을 놓치면 `misses` 의 `treasure` 로 적는다 |
| `missedEscapeWorlds` | (선택, 보스방) 출구에 못 닿는 변형 판 이름(Trace 의 `missedEscapeWorlds`). 칸이 없으면 빈 목록이다. 보스방의 순진한 풀이는 보통 비지 않고, 이때 `misses` 에 `escape` 가 들어간다 |

`missedEscapeWorlds` 를 뺀 네 칸은 모두 적는다(빈 목록도). `earns`·`misses` 는 서로 겹치지 않는다.

기대를 채울 때: 엔진이 지금 내는 값을 받아 적되, 그 값이 단계 설계 의도(이름·힌트·개념)와 맞는지 따로 본다. 챕터 1–2(1–40단계)는 코드 별만 놓치고, 챕터 3–10(41–200단계)은 변형 판에서 보물을 놓치고 코드 별을 놓치며, 탈출은 받는다. 보스방은 변형 판에서 출구에 못 닿아 탈출 별도 놓친다. 변형(`variants`)이나 순진한 풀이를 고치면 `missedWorlds`·`missedEscapeWorlds` 도 같이 고친다.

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

## 외친 수와 물음

5·7층 보스는 판마다 다른 수를 낸다. 수는 단계 데이터에 **적힌 고정값**이다(난수·실행 시각을 쓰지 않는다 — 같은 단계·같은 코드는 몇 번을 돌려도 같은 Trace). 기본 판의 값과 변형 판의 값을 `variants[].shout`·`variants[].ask` 로 따로 적으면 학생 코드가 그 판의 수를 읽어야(`hero.getShout()`·`hero.ask()`) 모든 판을 이긴다.

```json
"shout": 4,
"ask": { "question": 6, "answer": 36 },
"variants": [{ "name": "작은 수", "map": ["…"], "shout": 2, "ask": { "question": 3, "answer": 9 } }]
```

| 칸 | 규칙 |
|---|---|
| `shout` | `hero.getShout()` 이 그대로 돌려준다. 읽기는 턴을 쓰지 않는다. 지도·턴 규칙은 건드리지 않는다 — 수만큼 마디가 늘어나는 나선 같은 모양은 판(`map`)이 정한다 |
| `ask.question` | `hero.ask()` 가 돌려주는 수. 턴을 쓰지 않는다 |
| `ask.answer` | 맞는 답. `hero.answer(v)` 는 한 턴을 쓰고(`rest` 처럼 세계가 한 턴 나아간다) `v == answer` 이면 Trace 에 `answer`(`state` `right`)를 남기고 출구를 연다. 아니면 `wrong`. 한 번 열린 출구는 닫히지 않는다 |
| 출구 | `ask` 가 있는 판은 맞는 답 전까지 출구 칸이 벽처럼 막힌다(`hero.isBlocked()`, 걸으면 `blocked`) |

## 열쇠와 공방 문

8층 열쇠 판과 10층 공방 문 판은 단계 데이터에 **적힌 고정값**이다(난수 없음). 변형 판마다 `keys`·`keyOrder`·`gates`·`spell`·`spellBook` 을 따로 적을 수 있다.

```json
"keys": [{ "x": 2, "y": 1 }, { "x": 4, "y": 1 }, { "x": 6, "y": 1 }],
"keyOrder": [2, 0, 1],
"gates": [{ "name": "왼문", "x": 1, "y": 2 }, { "name": "가운뎃문", "x": 3, "y": 2 }],
"spellBook": { "불꽃": "가운뎃문", "얼음": "왼문" },
"spell": "불꽃"
```

| 칸 | 규칙 |
|---|---|
| 열쇠 | `keyOrder` 의 다음 번호 열쇠 칸에 서면(행동이 끝난 칸) 주워진다. Trace 에 `key`(`id` 번호, `state` `taken`). 차례가 아닌 열쇠 칸은 아무 일도 없다 |
| 출구 | 열쇠를 다 주워야 닿는 것이 탈출이다. 그 전에는 지나다니는 빈 칸이다 |
| 끝 | 열쇠가 남은 채 코드가 끝나면 `failed`, Trace `missedKeys` 에 남은 번호가 순서대로 실린다 |
| 변형 판 | 변형에서 보물을 못 줍거나 열쇠를 다 못 주우면 그 변형이 `missedWorlds`(보물 별은 놓침)에 들어간다 |
| 공방 문 | `hero.cast(주문)` 이 한 턴을 쓰고, 앞 칸이 닫힌 문이며 `spellBook[주문]` 이 그 문 이름이면 열린다(Trace `gate`, `state` `open`). 한 번 열린 문은 닫히지 않는다 |

`doors` 의 순서가 `hero.isDoorOpen(n)` 의 번호다(첫 문이 1). 5층의 「함께 열려야 지나는 두 문」은 `doors` 의 앞 두 개로 둔다.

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

`hero` 의 메서드·형·이벤트와 처음 열리는 단계는 [student-api.md](student-api.md) 가 정본이다(`step(int n)`·`turn(Direction d)` 처럼 인자 넣어 부르기는 1단계부터). 학생 파일의 머리(`import kr.sandcorp.dungeon.*;`·`import java.util.*;`)는 모든 단계가 같고 정본은 아래 「숨은 머리」가 가리키는 `student-source.json` 이다.

## 코드 별의 개념 이름

`for` `foreach` `while` `do` `if` `else` `switch` `method`(run 밖 메서드 정의) `variable`(지역 변수) `array` `return`(값 반환) `lambda` `class`(클래스 추가). 소스를 구문 분석해 판정하므로 주석·문자열 속 낱말은 세지 않는다. 줄 수는 빈 줄·주석만 있는 줄·`run()` 바깥 `{ }` 를 뺀 코드 줄이다.

## 편집기 칸

| 칸 | 뜻 |
|---|---|
| `visible` | 보이는 범위. `run`(run() 안쪽만) · `method`(메서드 정의들) · `class`(클래스 전체) · `file`(파일 전체). 보이는 글 가운데 클래스 머리·`run()` 머리·`import` 줄(숨은 머리의 `import kr.sandcorp.dungeon.*;`·`import java.util.*;`)은 잠겨 고칠 수 없다 |
| `api` | 열린 API. 멤버는 `hero.step`, 뼈대 항목은 `for` 처럼 적는다. 자동완성 목록은 이 가운데 학생 API 표(`student-api.json`)에 snippet 이 있는 것만 보인다 |
| `newApi` | (선택) `api` 중 이 단계에서 새로 열린 것. 목록에서 ✨ 로 위에 보인다 |
| `guide` | (선택) 문제 제목 아래에 보이는 안내 한 줄. 1-1·1-2 는 「시작 코드는 일부러 덜 된 초안이니 고쳐 보라」고 알린다. 새 칸·규칙이 처음 나오는 단계(깜박이는 문·함정·몬스터·여러 판·열쇠)에도 한 줄 둔다(`level-guides.test.ts` 가 본다) |
| `hints` | (선택) `{ line, read, skeleton }`. `line` 은 힌트 1단계(줄 짚기)에 막힌 줄과 함께 보이는 설명, `read`(선택) 는 힌트 2단계에서 뼈대 앞에 보이는 판 모양 읽는 법, `skeleton` 은 힌트 2단계(답안 뼈대) 글(▮ 가 빈칸). 챕터 1–3(1–60단계)은 모두 `skeleton` 이 있다. 3–10층 보스방은 셋 다 있고 `line` 은 `이 방의 개념: <개념 이름>` 한 줄이다 |
| `startCode` | 시작 코드. 담는 법은 `visible` 별로 아래 표 |
| `startCodeBroken` | (선택, `true` 만) 시작 코드가 일부러 컴파일되지 않는 단계(빈칸·고칠 곳·아직 없는 메서드를 부르는 곳). 없으면 시작 코드는 아무것도 안 고치고 실행해도 컴파일돼야 한다 — `StartCodeCompilesTest`(엔진)·`start-code.test.ts`(브라우저 TeaVM)가 본다. 표시된 단계는 컴파일 오류가 한국어 문구로 나오는지만 본다 |

`startCode` 를 담는 법(`LevelSchemaTest` 가 본다. 편집기 `buildSource` 가 틀을 씌운다):

| `visible` | `startCode` 에 담는 것 |
|---|---|
| `run` | `public void run() { … }` 메서드 하나(`@Override` 는 쓰지 않아도 된다). import·클래스 머리 없음 |
| `method` · `class` | 클래스 안쪽 멤버들(메서드·필드·`@Override` 이벤트 메서드)과 `run()`. import·클래스 머리 없음. 주석만 있어도 된다 |
| `file` | 파일 전체 — `import kr.sandcorp.dungeon.*;` 로 시작해 클래스 머리까지(클래스를 더 둘 수 있다) |

모든 `startCode` 에 `void run()` 이 있다.

숨은 머리(`run`·`method`·`class` 시작 코드에 씌우는 `import`·클래스 머리)의 정본은 `engine/src/main/resources/kr/sandcorp/dungeon/student-source.json` 한 곳이다. 편집기 `buildSource`(`web/src/layout.ts`)와 엔진 `StudentSource.wrap` 이 같은 JSON 을 읽고, `engine/src/test/resources/kr/sandcorp/dungeon/wrap-cases.json` 의 같은 입력·기대 글로 두 구현이 같은 글을 만드는지 단언한다. `@Override` 는 `run()` 앞에만 붙고, 이미 붙어 있으면 하나 더 붙이지 않는다.

### 힌트 단계 `hints`

`{ "line": …, "read": …, "skeleton": … }` 모두 선택이고 모르는 칸은 없다. 학생이 3번(보스방은 2번) 실패하면 열리는 힌트가 이 순서로 보인다: ① 줄 짚기 — 막힌 줄과 `line` ② 판 읽는 법 `read` 와 답안 뼈대 `skeleton`(▮ 가 빈칸) ③ 강사 호출. 보스방(3–10층)은 한 걸음씩 내려가도록 ①은 개념 이름만(`이 방의 개념: 이벤트 메서드`), ②의 `read` 는 판 모양·판마다 다른 점만 말하고 풀이 순서는 뼈대에 둔다(`web/test/boss-hints.test.ts` 가 본다). 읽는 곳은 `web/src/app/hints.ts`.

### 시작 코드 겹침·별

`StartCodeOverlapTest` 가 단계마다 모범 답안의 뼈대 아닌 줄(import·클래스 머리·`@Override`·`run()` 머리·괄호만 있는 줄 제외, 공백 접음) 가운데 시작 코드에도 있는 줄의 비율을 재서, 기준값 **0.85** 이상인 단계를 목록(출력과 `engine/build/start-code-overlap.txt`)으로만 남긴다 — 실패로 막지 않는다. 기준값 까닭: 모범 답안 줄 일곱 중 여섯 이상을 이미 보여 주면 학생이 고칠 한두 줄만 남아 풀이를 읽는 일에 그치기 때문이다(챕터 6·7·10 에서 AI 가 1번에 3별을 받은 단계가 이 선 위에 있었다).

### 숨은 던전

챕터 `c` 의 숨은 던전은 `level-(900+c)` 하나다(`level-901`~`level-910`). 일반 단계와 같은 형식이고 숨은 던전임을 알리는 칸은 없다 — 이름 규칙만이 표시다(진행 규칙 `rules.ts`·서버 `UnlockRules` 가 번호로 안다). 챕터 목록에는 두지 않는다.

화면 시험: `cd web && npm run e2e` (Playwright, 키 입력만). 시험용 단계는 `web/e2e/fixtures/`(`/?level=<id>`). 만들어 둔 Trace 를 단계 화면에서 재생하는 개발 서버 전용 주소는 `/?replay=level-001|world|world-fail`.

## 진행 규칙

`web/src/app/rules.ts`(순수 함수, 진도 → 열림 상태)가 정본이다. 서버(`UnlockRules`)가 같은 열림 규칙으로 잠긴 단계 제출을 거절하며(`docs/progress.md`), 둘은 같은 표 `levels/unlock-cases.json` 을 시험으로 돈다 — 규칙을 바꾸면 표부터 고친다.

- 일반 단계(챕터 1–10): 바로 앞 단계를 탈출 별로 풀면 열린다.
- 보스방(챕터 20번째): 챕터 별이 60%(36개)에 닿으면 열린다.
- 강사·관리자 계정은 잠금 예외: 위 잠김을 모두 건너뛰고 화면·서버 모두 연다(`canEnter`·`isOpenFor` 의 `role`, `UnlockRules.canSubmit` 의 역할 인자). 학생 진도·별은 그대로.
- 숨은 던전: 챕터 20단계를 모두 3별로 끝내면 `level-(900+챕터)`(챕터 1 = `level-901`)가 열리고, 같은 조건으로 챕터 완주 배지를 받는다. 챕터 목록 화면에는 두지 않고 결과 화면(열림 알림, `D` 키)에서만 들어간다.
- 힌트: 같은 단계에서 3번 실패하면(컴파일 오류로 끝난 실행은 세지 않는다. 보스방은 길이 길어 2번, `BOSS_HINT_AFTER_FAILS`) 열리고, 단계마다 줄 짚기 → 답안 뼈대 → 강사 호출 순으로 연다. 별은 깎이지 않는다. 강사 호출은 `dungeon:teacher-call` 사건만 낸다. AI 힌트 제공자(`HintProvider`)는 자리만 있고 기본은 꺼져 있다.
