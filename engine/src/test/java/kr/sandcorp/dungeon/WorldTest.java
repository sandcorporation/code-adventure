package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;
import org.junit.jupiter.api.Test;

/** 몬스터 순찰·문과 함정 주기·충돌. 「단계 + 학생 코드 → Trace」 입출력만 본다. */
class WorldTest {
    private static Trace run(String level, Consumer<Hero> body) {
        return Simulation.run(Level.parse(level), new Adventure() {
            @Override
            public void run() {
                body.accept(hero);
            }
        });
    }

    private static List<Trace.Change> changes(Trace t, String type) {
        List<Trace.Change> out = new ArrayList<>();
        for (Trace.Turn turn : t.turns) for (Trace.Change c : turn.changes()) if (c.type().equals(type)) out.add(c);
        return out;
    }

    private static final String ROW = "\"map\":[\"#######\",\"#S....E\",\"#######\"],\"heroDir\":\"E\",\"turnLimit\":30";

    @Test
    void monsterPatrolsOneFullLapAndComesBack() {
        // 한 줄 복도 위 왕복: x=3,4,5 를 오간다. 모험가는 제자리 회전만 한다.
        String lv = "{\"id\":\"p\"," + ROW + ",\"monsters\":[{\"path\":[[2,1],[3,1]],\"mode\":\"pingpong\"}]}";
        // 모험가는 (1,1). 몬스터는 (2,1)→(3,1)→(2,1)... 닿지 않는 위치에서 돈다.
        Trace t = run(lv, h -> {
            for (int i = 0; i < 4; i++) h.turnLeft();
        });
        List<Trace.Change> m = changes(t, "monster");
        assertEquals(4, m.size());
        assertEquals(new Pos(2, 1), m.get(0).from());
        assertEquals(new Pos(3, 1), m.get(0).to());
        assertEquals(new Pos(3, 1), m.get(1).from());
        assertEquals(new Pos(2, 1), m.get(1).to());
        assertEquals("m1", m.get(0).id());
    }

    @Test
    void loopPatrolWrapsAround() {
        String lv = "{\"id\":\"p\",\"map\":[\"####\",\"#S.#\",\"#..#\",\"###E\"],\"turnLimit\":30,"
                + "\"monsters\":[{\"path\":[[2,1],[2,2],[1,2]],\"mode\":\"loop\"}]}";
        // 길이 3 이어지지 않는 경로 (1,2)→(2,1) 은 대각선이라 거부
        assertThrows(IllegalArgumentException.class, () -> Level.parse(lv));
        String ok = "{\"id\":\"p\",\"map\":[\"####\",\"#S.#\",\"#..#\",\"###E\"],\"turnLimit\":30,"
                + "\"monsters\":[{\"path\":[[2,1],[2,2],[1,2],[1,1]],\"mode\":\"loop\"}]}";
        World.Monster m = Level.parse(ok).world.monsters.get(0);
        assertEquals(m.at(0), m.at(4));
        assertEquals(new Pos(1, 1), m.at(3));
    }

    @Test
    void doorOpensAndClosesOnSchedule() {
        // 문 (3,1): 처음 1턴 열림, 2턴 닫힘. t=0 열림, t=1,2 닫힘, t=3 열림
        String lv = "{\"id\":\"d\"," + ROW + ",\"doors\":[{\"x\":3,\"y\":1,\"open\":1,\"closed\":2}]}";
        Trace t = run(lv, h -> {
            for (int i = 0; i < 4; i++) h.turnLeft();
        });
        List<Trace.Change> d = changes(t, "door");
        assertEquals(List.of("closed", "open", "closed"), d.stream().map(Trace.Change::state).toList());
        assertEquals(new Pos(3, 1), d.get(0).to());
        assertEquals("d1", d.get(0).id());
        // 변화는 바뀐 턴에만 담긴다: 1턴째 닫힘, 3턴째 열림, 4턴째 닫힘
        assertEquals(1, t.turns.get(0).changes().stream().filter(c -> c.type().equals("door")).count());
        assertEquals(0, t.turns.get(1).changes().stream().filter(c -> c.type().equals("door")).count());
    }

    @Test
    void isBlockedSeesWallsAndClosedDoorsButCostsNoTurn() {
        String lv = "{\"id\":\"d\"," + ROW + ",\"doors\":[{\"x\":2,\"y\":1,\"open\":1,\"closed\":1}]}";
        boolean[] seen = new boolean[4];
        Trace t = run(lv, h -> {
            seen[0] = h.isBlocked(); // t=0 문 열림 → 안 막힘
            h.turnLeft();            // t=1 문 닫힘, 모험가는 북쪽
            seen[1] = h.isBlocked(); // 북쪽 벽
            h.turnRight();           // t=2 문 열림, 다시 동쪽
            h.turnLeft();            // t=3 문 닫힘, 북쪽
            h.turnRight();           // t=4 문 열림... 동쪽
            h.turnLeft();
            h.turnRight();           // t=6 열림 → 5번째 turn 끝 닫힘, 6번째 끝 열림
            seen[2] = h.isBlocked();
            h.turnLeft();            // t=7 닫힘, 북쪽
            h.turnRight();           // t=8 열림. 동쪽
            h.turnLeft();            // t=9 닫힘
            h.turnRight();           // t=10 열림
        });
        assertFalse(seen[0]);
        assertTrue(seen[1]);
        assertFalse(seen[2]);
        assertEquals(10, t.turns.size());
    }

    @Test
    void closedDoorBlocksStepAndUsesATurn() {
        // 문은 2턴 열림·1턴 닫힘. 2턴째가 끝나면 닫혀 있다 → 걸으면 막힘
        String lv = "{\"id\":\"d\",\"map\":[\"#####\",\"#S..E\",\"#####\"],\"turnLimit\":30,"
                + "\"doors\":[{\"x\":2,\"y\":1,\"open\":2,\"closed\":1}]}";
        boolean[] blocked = new boolean[1];
        Trace t = run(lv, h -> {
            h.turnLeft();             // t=1 열림
            h.turnRight();            // t=2 닫힘
            blocked[0] = h.isBlocked();
            h.step();                 // 막힘. t=3 열림
            h.step();                 // 이동 (2,1)
            h.step();
            h.step();
        });
        assertTrue(blocked[0]);
        assertEquals("blocked", t.turns.get(2).changes().get(0).type());
        assertEquals(new Pos(1, 1), t.turns.get(2).heroPos());
        assertEquals(Trace.End.ESCAPED, t.end);
    }

    @Test
    void trapOnIsFatalAndTrapOffIsSafe() {
        // 함정 (2,1): 1턴 꺼짐 → 1턴 켜짐. 1턴째 끝 켜짐.
        String lv = "{\"id\":\"t\"," + ROW + ",\"traps\":[{\"x\":2,\"y\":1,\"on\":1,\"off\":1,\"phase\":1}]}";
        // phase 1: t=0 꺼짐, t=1 켜짐, t=2 꺼짐
        Trace bad = run(lv, h -> h.step()); // 1턴 끝에 (2,1) 에 서고 함정 켜짐
        assertEquals(Trace.End.FAILED, bad.end);
        assertEquals("켜진 함정을 밟았다", bad.message);
        assertEquals("collision", changes(bad, "collision").get(0).type());
        assertEquals(Trace.StarState.MISSED, bad.star(Trace.Star.ESCAPE));

        Trace good = run(lv, h -> {
            h.turnLeft();   // t=1 켜짐, 모험가는 (1,1)
            h.turnRight();  // t=2 꺼짐
            h.step();       // t=3 켜짐, 모험가 (2,1) → 실패
        });
        assertEquals(Trace.End.FAILED, good.end);

        Trace safe = run(lv, h -> {
            h.turnLeft();   // t=1 켜짐
            h.turnRight();  // t=2 꺼짐
            h.turnLeft();   // t=3 켜짐
            h.turnRight();  // t=4 꺼짐
            h.step();       // t=5 켜짐 → (2,1) 에서 실패... 
        });
        assertEquals(Trace.End.FAILED, safe.end);

        // 꺼진 순간에 밟고 지나가기: 홀수 턴에 켜지므로 2턴째에 (2,1)에 들어서고 3턴째에 벗어난다
        Trace pass = run(lv, h -> {
            h.turnLeft();   // t=1 켜짐
            h.step();       // 북쪽 벽: blocked, t=2 꺼짐
            h.turnRight();  // t=3 켜짐
            h.turnRight();  // 남쪽, t=4 꺼짐
            h.turnLeft();   // 동쪽, t=5 켜짐 (1,1)
        });
        assertEquals(Trace.End.FAILED, pass.end); // 출구에 못 닿고 끝
        assertEquals("trap", changes(pass, "trap").get(0).type());
        assertEquals("on", changes(pass, "trap").get(0).state());
    }

    @Test
    void walkingThroughASafeTrapPhaseEscapes() {
        // 함정 (2,1): 켜짐 1 · 꺼짐 2, 처음 켜짐. t=1,2 꺼짐 → 1턴째에 올라서면 안전, 곧 벗어난다
        String lv = "{\"id\":\"t\"," + ROW + ",\"traps\":[{\"x\":2,\"y\":1,\"on\":1,\"off\":2}]}";
        Trace t = run(lv, h -> {
            for (int i = 0; i < 5; i++) h.step();
        });
        assertEquals(Trace.End.ESCAPED, t.end);
        assertEquals(5, t.turns.size());
    }

    @Test
    void walkingIntoAMonsterFails() {
        String lv = "{\"id\":\"m\"," + ROW + ",\"monsters\":[{\"path\":[[3,1]]}]}";
        Trace t = run(lv, h -> {
            for (int i = 0; i < 5; i++) h.step();
        });
        assertEquals(Trace.End.FAILED, t.end);
        assertEquals("몬스터와 부딪혔다", t.message);
        assertEquals(2, t.turns.size());
        assertEquals(new Pos(3, 1), t.turns.get(1).heroPos());
    }

    @Test
    void monsterWalkingIntoTheHeroFails() {
        // 몬스터 (3,1)↔(2,1) 왕복. 모험가는 (1,1) 에서 제자리 회전: 몬스터가 (2,1) 에 오면 이웃일 뿐 닿지 않는다.
        String lv = "{\"id\":\"m\",\"map\":[\"######\",\"#S...E\",\"######\"],\"turnLimit\":30,"
                + "\"monsters\":[{\"path\":[[3,1],[2,1],[1,1]]}]}";
        Trace t = run(lv, h -> {
            for (int i = 0; i < 6; i++) h.turnLeft();
        });
        assertEquals(Trace.End.FAILED, t.end);
        assertEquals(2, t.turns.size()); // t=2 에 몬스터가 (1,1) 에 닿는다
    }

    @Test
    void headOnSwapCountsAsACollision() {
        // 몬스터 (2,1)→(1,1)... 서로 자리를 맞바꾸는 경우
        String lv = "{\"id\":\"m\",\"map\":[\"#####\",\"#S..E\",\"#####\"],\"turnLimit\":30,"
                + "\"monsters\":[{\"path\":[[2,1],[1,1]]}]}";
        Trace t = run(lv, h -> h.step());
        assertEquals(Trace.End.FAILED, t.end);
    }

    @Test
    void doorClosingOnTheHeroFails() {
        String lv = "{\"id\":\"d\",\"map\":[\"#####\",\"#S..E\",\"#####\"],\"turnLimit\":30,"
                + "\"doors\":[{\"x\":2,\"y\":1,\"open\":1,\"closed\":2}]}";
        Trace t = run(lv, h -> h.step()); // (2,1) 에 서는 순간 문이 닫힌다
        assertEquals(Trace.End.FAILED, t.end);
        assertEquals("닫히는 문에 끼었다", t.message);
    }

    @Test
    void traceJsonCarriesInitialWorldAndChanges() {
        String lv = "{\"id\":\"w\"," + ROW + ",\"monsters\":[{\"path\":[[4,1],[5,1]]}],"
                + "\"doors\":[{\"x\":3,\"y\":1,\"open\":1,\"closed\":1}],\"traps\":[{\"x\":2,\"y\":1,\"on\":1,\"off\":1}]}";
        Trace t = run(lv, h -> h.turnLeft());
        @SuppressWarnings("unchecked")
        java.util.Map<String, Object> j = (java.util.Map<String, Object>) Json.parse(t.toJson());
        @SuppressWarnings("unchecked")
        java.util.Map<String, Object> init = (java.util.Map<String, Object>) j.get("initial");
        assertEquals(1, ((List<?>) init.get("monsters")).size());
        assertEquals(1, ((List<?>) init.get("doors")).size());
        assertEquals(1, ((List<?>) init.get("traps")).size());
        String json = t.toJson();
        assertTrue(json.contains("\"type\":\"monster\""), json);
        assertTrue(json.contains("\"type\":\"door\",\"id\":\"d1\",\"state\":\"closed\""), json);
        assertTrue(json.contains("\"type\":\"trap\""), json);
    }

    @Test
    void levelWithoutWorldIsUnaffected() {
        Level l = Level.parse("{\"id\":\"x\",\"map\":[\"#S.E#\"]}");
        assertTrue(l.world.monsters.isEmpty() && l.world.doors.isEmpty() && l.world.traps.isEmpty());
    }

    @Test
    void badWorldDataIsRejected() {
        assertThrows(IllegalArgumentException.class, () -> Level.parse(
                "{\"id\":\"x\",\"map\":[\"#S.E#\"],\"doors\":[{\"x\":0,\"y\":0,\"open\":1,\"closed\":1}]}")); // 벽
        assertThrows(IllegalArgumentException.class, () -> Level.parse(
                "{\"id\":\"x\",\"map\":[\"#S.E#\"],\"traps\":[{\"x\":2,\"y\":0,\"on\":0,\"off\":1}]}"));
    }
}
