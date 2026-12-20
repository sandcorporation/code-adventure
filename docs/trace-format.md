# Trace 형식

규칙 엔진(`engine`)이 한 번 실행하고 내보내는 기록. 화면·되감기·한 턴 실행·결과 화면은 이것만 읽는다. 뒤 티켓이 칸을 더한다 — 모르는 칸은 무시한다.

```json
{
  "schema": 1,
  "level": "level-001",
  "initial": {
    "monsters": [{ "id": "m1", "x": 3, "y": 1 }],
    "doors": [{ "id": "d1", "x": 2, "y": 1, "state": "open" }],
    "traps": [{ "id": "t1", "x": 4, "y": 2, "state": "off" }]
  },
  "turns": [
    {
      "n": 1,
      "line": 6,
      "action": "step",
      "hero": { "x": 2, "y": 1, "dir": "E" },
      "changes": [{ "type": "move", "from": { "x": 1, "y": 1 }, "to": { "x": 2, "y": 1 } }]
    }
  ],
  "end": { "reason": "escaped", "turns": 5, "message": null },
  "stars": { "escape": "earned", "treasure": "pending", "code": "missed" },
  "missed": { "code": "4줄 이하로 줄이면 ⭐ 하나 더" }
}
```

세계 변형이 있는 단계에서 다른 판의 보물을 놓치면:

```json
{
  "stars": { "escape": "earned", "treasure": "missed", "code": "earned" },
  "missed": { "treasure": "다른 판(긴 복도)에서는 보물을 못 주웠다 — 모든 판에서 보물을 주우면 ⭐ 하나 더" },
  "missedWorlds": ["긴 복도"]
}
```

보스방에서 다른 판의 출구에 못 닿으면:

```json
{
  "stars": { "escape": "missed", "treasure": "earned", "code": "earned" },
  "missed": { "escape": "다른 판(긴 복도)에서는 출구에 못 닿았다 — 모든 판에서 출구에 닿으면 ⭐ 하나 더" },
  "missedEscapeWorlds": ["긴 복도"]
}
```

| 칸 | 뜻 |
|---|---|
| `schema` | 형식 판. 지금 1 |
| `level` | 단계 `id` |
| `initial` | 첫 턴 전 몬스터(칸)·문·함정(칸, `state`: 문 `open`·`closed`, 함정 `on`·`off`). 없는 것은 빈 목록. 열쇠가 있는 판은 `keys`(`no` 번호·`x`·`y`), 공방 문이 있는 판은 `gates`(`id`·`x`·`y`·`state` `closed`)가 더 있다 |
| `turns[].n` | 턴 번호, 1부터 |
| `turns[].line` | 이 턴을 일으킨 학생 소스 줄 번호(1부터). 모르면 `-1` |
| `turns[].action` | `step` · `turnLeft` · `turnRight` · `rest`(제자리에서 한 턴, 모험가 변화 없음) · `answer`(7층 `hero.answer(v)`, 제자리에서 한 턴) · `cast`(10층 `hero.cast(주문)`, 제자리에서 한 턴) |
| `turns[].hero` | 이 턴이 끝난 뒤 모험가의 칸 `x`(오른쪽 +)·`y`(아래쪽 +)와 방향 `N`·`E`·`S`·`W` |
| `turns[].changes[]` | 세계 변화. `type` 별 칸이 다르다 |
| `end.reason` | `escaped` 탈출 · `failed` 출구에 못 닿고 코드가 끝남 또는 몬스터·함정·문에 닿음(`message` 에 이유) · `timeout` 턴 한도 또는 실행 시간 한도 초과 · `exception` 학생 코드 예외 |
| `end.turns` | 쓴 턴 수 |
| `end.message` | 사람이 읽을 보충(없으면 `null`). `timeout` 은 「너무 오래 걸렸다 …」 |
| `end.line` | (선택) `exception` 으로 끝났을 때 예외가 난 학생 소스 줄(1부터). 마지막으로 실행한 걸음의 줄(`turns[].line`)과 다를 수 있다. JVM 실행기는 예외의 호출 스택에서 읽고, 브라우저(TeaVM)는 스택 줄이 없어 모험가 명령(`hero.isDoorOpen` 의 틀린 번호 등)이 던진 예외만 안다. 모르면 칸 자체가 없다 |
| `stars` | 별마다 `earned` 받음 · `missed` 놓침 · `pending` 판정 규칙이 아직 없는 자리 |
| `missed` | 놓친(`missed`) 별마다 빠진 이유 한 줄. 놓치지 않은 별은 없다 |
| `missedKeys` | (선택) 순서대로 줍지 못한 열쇠 번호 목록(기본 판 기준, 차례 순). 열쇠를 다 주웠거나 열쇠가 없으면 칸 자체가 없다 |
| `worldRuns` | (선택) `missedWorlds`·`missedEscapeWorlds` 의 판마다 그 판에서 돌린 기록(두 목록에 다 있는 판도 한 번, 변형 판 차례): `{ "name", "initial", "turns", "end" }`(칸의 뜻은 위 `initial`·`turns`·`end` 와 같다. 별·`missed` 는 없다). 지도·장치는 단계 파일의 변형 칸이 정본이다(기본 판 위에 덮어쓴 것). 두 목록이 다 없으면 이 칸도 없다 |
| `missedWorlds` | (선택) 보물을 못 주운 세계 변형 판의 이름 목록([level-format.md](level-format.md) 「세계 변형」). 변형이 없거나 모든 판에서 주웠거나 기본 판에서 이미 보물 별을 놓쳤으면 칸 자체가 없다. 있으면 `stars.treasure` 는 `missed` |
| `missedEscapeWorlds` | (선택) 보스방(`"boss": true`)에서 출구에 못 닿은 세계 변형 판의 이름 목록([level-format.md](level-format.md) 「세계 변형」). 보스방이 아니거나 모든 판에서 탈출했거나 기본 판에서 탈출하지 못했으면 칸 자체가 없다. 있으면 `stars.escape` 는 `missed` |

`changes[].type`:

| type | 칸 |
|---|---|
| `move` | `from`, `to` (칸) |
| `blocked` | `from`(서 있는 칸), `to`(막은 칸). 제자리에서 한 턴을 쓴다 |
| `turn` | `fromDir`, `toDir` |
| `monster` | `id`, `from`, `to`. 몬스터가 움직인 턴에만 |
| `door` | `id`, `to`(문 칸), `state`(`open`·`closed`). 상태가 바뀐 턴에만 |
| `trap` | `id`, `to`(함정 칸), `state`(`on`·`off`). 상태가 바뀐 턴에만 |
| `collision` | `id`(부딪힌 몬스터·함정·문), `to`(모험가 칸). 이 턴에 `failed` 로 끝난다 |
| `answer` | `state`(`right`·`wrong`), `value`(학생이 답한 수). `answer` 턴에만. `right` 이면 이 판의 출구가 열린다 |
| `key` | `id`(열쇠 번호), `to`(열쇠 칸), `state`(`taken`). 줍는 턴에만 |
| `gate` | `id`(공방 문 이름), `to`(문 칸), `state`(`open`). 열리는 턴에만 |

세계 변화는 모험가 자신의 변화(`move`·`blocked`·`turn`) 뒤에 이어 담긴다.

실행 시간 한도는 엔진이 JVM 실행에서 직접 건다(`Simulation.run`, 단계의 `timeLimitMs`). 브라우저 실행기는 Worker 를 끊어 같은 `timeout` 으로 끝낸다(뒤 티켓).
