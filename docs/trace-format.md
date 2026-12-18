# Trace 형식

규칙 엔진(`engine`)이 한 번 실행하고 내보내는 기록. 화면·되감기·한 턴 실행·결과 화면은 이것만 읽는다. 뒤 티켓이 칸을 더한다 — 모르는 칸은 무시한다.

```json
{
  "schema": 1,
  "level": "level-001",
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
  "stars": { "escape": "earned", "treasure": "pending", "code": "pending" }
}
```

| 칸 | 뜻 |
|---|---|
| `schema` | 형식 판. 지금 1 |
| `level` | 단계 `id` |
| `turns[].n` | 턴 번호, 1부터 |
| `turns[].line` | 이 턴을 일으킨 학생 소스 줄 번호(1부터). 모르면 `-1` |
| `turns[].action` | `step` · `turnLeft` · `turnRight` |
| `turns[].hero` | 이 턴이 끝난 뒤 모험가의 칸 `x`(오른쪽 +)·`y`(아래쪽 +)와 방향 `N`·`E`·`S`·`W` |
| `turns[].changes[]` | 세계 변화. `type` 별 칸이 다르다 |
| `end.reason` | `escaped` 탈출 · `failed` 출구에 못 닿고 코드가 끝남 · `timeout` 턴 한도 초과 · `exception` 학생 코드 예외 |
| `end.turns` | 쓴 턴 수 |
| `end.message` | 사람이 읽을 보충(없으면 `null`) |
| `stars` | 별마다 `earned` 받음 · `missed` 놓침 · `pending` 판정 규칙이 아직 없는 자리 |

`changes[].type`:

| type | 칸 |
|---|---|
| `move` | `from`, `to` (칸) |
| `blocked` | `from`(서 있는 칸), `to`(막은 칸). 제자리에서 한 턴을 쓴다 |
| `turn` | `fromDir`, `toDir` |

벽 시간 한도(무한 루프로 `hero` 를 안 부르는 경우)는 실행기가 끊는다 — Trace 가 아니라 실행기 계약의 몫이다(뒤 티켓).
