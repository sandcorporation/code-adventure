# 단계 데이터 형식

단계 하나 = 파일 셋. 모두 `levels/` 에 둔다. 파일을 더하면 `LevelsTest` 가 저절로 시험한다. 뒤 티켓이 칸을 더한다 — 엔진은 모르는 칸을 무시한다.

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
| `map` | 줄마다 같은 길이. `#` 벽 · `.` 바닥 · `S` 모험가 시작(하나) · `E` 출구(하나). 지도 밖은 벽 |
| `heroDir` | 시작 방향 `N`·`E`·`S`·`W` (기본 `E`) |
| `turnLimit` | 턴 한도. 넘으면 `timeout` (기본 100) |
| `stars` | 별 조건. 지금은 `escape` 만 판정한다. `null` 은 자리만 |
| `startCode` · `visible` · `api` | 편집기가 쓴다(뒤 티켓). 엔진은 읽지 않는다 |

## 학생 소스

`kr.sandcorp.dungeon.Adventure` 를 상속하고 `run()` 안에서 `hero` 를 부린다. 클래스 이름은 파일마다 자유(`public class` 하나).

```java
import kr.sandcorp.dungeon.Adventure;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step();
    }
}
```

`hero` 의 메서드: `step()` 한 칸 앞(벽이면 제자리에서 한 턴) · `turnLeft()` · `turnRight()`. 한 번 부르면 한 턴이다.
