package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

/** 인자 받는 hero API·감지기·이벤트 핸들러를 「단계 + 학생 코드 → Trace」 입출력으로 본다. */
class StudentApiTest {
    private static String level(String map, String extra) {
        return "{\"id\":\"t\",\"map\":" + map + ",\"turnLimit\":60" + extra + "}";
    }

    private static final String CORRIDOR = "[\"#######\",\"#S...E#\",\"#######\"]";

    private static String src(String members, String run) {
        return "import kr.sandcorp.dungeon.*;\nimport java.util.*;\npublic class S extends Adventure {\n" + members
                + "\n    @Override public void run() {\n" + run + "\n    }\n}\n";
    }

    private static Trace run(String lvl, String source) throws Exception {
        return Simulation.run(Level.parse(lvl), JavaSource.load(source), source);
    }

    private static final String ENUM_SWITCH = "switch (hero.getFacing()) { case NORTH: hero.step(); break; case EAST: hero.step(4); break; default: hero.step(); }";

    @Test
    void enumSwitchOnFacingCompilesAndRuns() throws Exception {
        Trace t = run(level(CORRIDOR, ""), src("", ENUM_SWITCH));
        assertEquals(Trace.End.ESCAPED, t.end, t.message);
    }

    @Test
    void enumSwitchPassesApiCheck() {
        var api = java.util.List.of("hero.step", "hero.getFacing", "Compass", "Compass.NORTH", "Compass.EAST", "switch", "break");
        assertEquals(java.util.List.of(), ApiCheck.check(src("", ENUM_SWITCH), api));
    }

    @Test
    void stepWithCountIsThatManyTurnsAndStepWithoutIsOne() throws Exception {
        Trace t = run(level(CORRIDOR, ""), src("", "hero.step(2); hero.step(); hero.step(1);"));
        assertEquals(Trace.End.ESCAPED, t.end, t.message);
        assertEquals(4, t.turns.size());
        assertEquals("step", t.turns.get(0).action());
    }

    @Test
    void stepZeroIsNoTurnAndNegativeIsAnException() throws Exception {
        Trace ok = run(level(CORRIDOR, ""), src("", "hero.step(0); hero.step(4);"));
        assertEquals(Trace.End.ESCAPED, ok.end, ok.message);
        assertEquals(4, ok.turns.size());
        Trace bad = run(level(CORRIDOR, ""), src("", "hero.step(-1);"));
        assertEquals(Trace.End.EXCEPTION, bad.end);
        assertTrue(bad.message.contains("step"), bad.message);
    }

    @Test
    void turnTakesDirection() throws Exception {
        Trace t = run(level("[\"####\",\"#SE#\",\"####\"]", ""), src("", "hero.turn(Direction.LEFT); hero.turn(Direction.RIGHT); hero.step();"));
        assertEquals("turnLeft", t.turns.get(0).action());
        assertEquals("turnRight", t.turns.get(1).action());
        assertEquals(Trace.End.ESCAPED, t.end, t.message);
    }

    @Test
    void restSpendsTurnsInPlaceWhileWorldMovesOn() throws Exception {
        // 함정 on=2 off=1: 지금(t=0)은 한 턴 뒤(t=1)에도 켜져 있어 isTrapAhead() 가 true. 한 턴 쉬면 t=1 → 한 턴 뒤(t=2)는 꺼져 있다.
        String trap = level("[\"#####\",\"#S.E#\",\"#####\"]", ",\"traps\":[{\"x\":2,\"y\":1,\"on\":2,\"off\":1}]");
        Trace t = run(trap, src("", "if (hero.isTrapAhead()) { hero.rest(); } if (!hero.isTrapAhead()) { hero.step(2); }"));
        assertEquals(Trace.End.ESCAPED, t.end, t.message);
        assertEquals(3, t.turns.size());
        assertEquals("rest", t.turns.get(0).action());
        assertEquals(t.turns.get(0).heroPos(), Level.parse(trap).start);
    }

    @Test
    void restWithCountIsThatManyTurnsAndNegativeIsAnException() throws Exception {
        Trace t = run(level(CORRIDOR, ""), src("", "hero.rest(0); hero.rest(2); hero.step(4);"));
        assertEquals(Trace.End.ESCAPED, t.end, t.message);
        assertEquals(6, t.turns.size());
        Trace bad = run(level(CORRIDOR, ""), src("", "hero.rest(-1);"));
        assertEquals(Trace.End.EXCEPTION, bad.end);
        assertTrue(bad.message.contains("rest"), bad.message);
    }

    @Test
    void sensorsAndGetters() throws Exception {
        String lvl = level("[\"#####\",\"#S.E#\",\"#####\"]", "");
        String code = "int x = hero.getX(); int y = hero.getY(); Compass f = hero.getFacing();"
                + " if (x == 1 && y == 1 && f == Compass.EAST && hero.canStep() && !hero.isBlocked() && hero.getTurn() == 0) { hero.step(2); }";
        assertEquals(Trace.End.ESCAPED, run(lvl, src("", code)).end);
    }

    @Test
    void trapAndEnemyAhead() throws Exception {
        // 함정 on=1(처음 한 턴 켜짐) 이라 한 칸 앞으로 가면(t+1=1) 꺼져 있다. on=2 면 켜져 있다.
        String trap = level("[\"#####\",\"#S.E#\",\"#####\"]", ",\"traps\":[{\"x\":2,\"y\":1,\"on\":2,\"off\":1}]");
        Trace t = run(trap, src("", "if (hero.isTrapAhead()) { hero.turnLeft(); }"));
        assertEquals("turnLeft", t.turns.get(0).action());
        String mon = level("[\"#####\",\"#S.E#\",\"#####\"]", ",\"monsters\":[{\"path\":[[3,1],[2,1]]}]");
        Trace m = run(mon, src("", "if (hero.isEnemyAhead()) { hero.turnLeft(); } else { hero.step(); }"));
        assertEquals("turnLeft", m.turns.get(0).action()); // 몬스터가 한 턴 뒤 (2,1) 에 온다 = 모험가의 앞 칸
    }

    @Test
    void scanGivesArrayListAndMapNearestFirst() throws Exception {
        String lvl = level("[\"#########\",\"#S.....E#\",\"#########\"]",
                ",\"sight\":5,\"monsters\":[{\"id\":\"far\",\"kind\":\"skeleton\",\"path\":[[6,1]]},{\"id\":\"near\",\"path\":[[2,1]]}]");
        String code = "Enemy[] a = hero.scan(); List<Enemy> l = hero.scanList(); Map<String, Enemy> m = hero.scanMap();"
                + " if (a.length == 2 && l.size() == 2 && m.size() == 2 && a[0].getId().equals(\"near\") && l.get(1).getKind().equals(\"skeleton\")"
                + " && m.get(\"far\").getDistance() == 5 && a[0].getX() == 2 && a[0].getY() == 1) { hero.turnLeft(); }";
        Trace t = run(lvl, src("", code));
        assertEquals("turnLeft", t.turns.get(0).action(), t.toJson());
    }

    @Test
    void enemyOutsideSightIsNotScanned() throws Exception {
        String lvl = level("[\"#########\",\"#S.....E#\",\"#########\"]", ",\"monsters\":[{\"path\":[[7,1]]}]");
        Trace t = run(lvl, src("", "if (hero.scan().length == 0) { hero.turnLeft(); }"));
        assertEquals("turnLeft", t.turns.get(0).action());
    }

    // ---- 이벤트 핸들러 ----

    private static final String CHASE_MAP = "[\"#########\",\"#S.....E#\",\"#########\"]";

    @Test
    void onEnemySeenFiresOnceWhenEnemyEntersSightAndHandlerActionsAreTurns() throws Exception {
        // 몬스터는 (4,1) 에 서 있다. 시야 2: 모험가가 (2,1) 에 오면(두 번째 step 뒤) 보인다.
        String lvl = level(CHASE_MAP, ",\"sight\":2,\"monsters\":[{\"id\":\"m1\",\"path\":[[4,1]]}]");
        String members = "    int seen = 0;\n    @Override public void onEnemySeen(Enemy e) { seen++; hero.turnLeft(); hero.turnRight(); }";
        Trace t = run(lvl, src(members, "hero.step(); hero.step(); hero.step();"));
        // 첫 step 으로 (2,1) 에 서면 몬스터(4,1)가 시야 2 안에 든다 → 핸들러의 turnLeft·turnRight. 계속 보이는 동안은 다시 알리지 않는다
        assertEquals(java.util.List.of("step", "turnLeft", "turnRight", "step", "step"),
                t.turns.stream().map(Trace.Turn::action).toList(), t.toJson());
    }

    @Test
    void onEnemySeenFiresAgainAfterItLeavesSight() throws Exception {
        // 몬스터가 (3,1)→(4,1)→(5,1)→(4,1)→(3,1) 로 오간다. 시야 2, 모험가는 (1,1) 에서 제자리 회전.
        String lvl = level(CHASE_MAP, ",\"sight\":2,\"monsters\":[{\"id\":\"m1\",\"path\":[[3,1],[4,1],[5,1]]}]");
        String members = "    @Override public void onEnemySeen(Enemy e) { hero.turnRight(); }";
        Trace t = run(lvl, src(members, "for (int i = 0; i < 6; i++) { hero.turnLeft(); }"));
        // 시작 때 보임 → turnRight, 멀어졌다가 4턴째에 다시 들어옴 → turnRight
        assertEquals(java.util.List.of("turnRight", "turnLeft", "turnLeft", "turnLeft", "turnRight"),
                t.turns.stream().limit(5).map(Trace.Turn::action).toList(), t.toJson());
    }

    @Test
    void startingSightIsReportedBeforeRun() throws Exception {
        String lvl = level(CHASE_MAP, ",\"sight\":9,\"monsters\":[{\"id\":\"m1\",\"path\":[[6,1]]}]");
        String members = "    @Override public void onEnemySeen(Enemy e) { hero.turnLeft(); }";
        Trace t = run(lvl, src(members, "hero.step(); hero.step(); hero.step(); hero.step(); hero.step(); hero.step(); hero.step();"));
        assertEquals("turnLeft", t.turns.get(0).action(), "run() 이 시작되기 전에 불린다: " + t.toJson());
    }

    @Test
    void onBlockedAndOnTreasure() throws Exception {
        String lvl = level("[\"######\",\"#ST.E#\",\"######\"]", ",\"stars\":{\"escape\":true,\"treasure\":true}");
        String members = "    @Override public void onTreasure() { hero.turnLeft(); hero.turnRight(); }";
        Trace t = run(lvl, src(members, "hero.step(3);"));
        assertEquals(java.util.List.of("step", "turnLeft", "turnRight", "step", "step"),
                t.turns.stream().map(Trace.Turn::action).toList(), t.toJson());
        assertEquals(Trace.End.ESCAPED, t.end);

        String wall = level("[\"#####\",\"#S#E#\",\"#####\"]", "");
        String blocked = "    @Override public void onBlocked() { hero.turnRight(); hero.turnRight(); hero.turnRight(); }";
        Trace b = run(wall, src(blocked, "hero.turnLeft(); hero.step();"));
        assertEquals(java.util.List.of("turnLeft", "step", "turnRight", "turnRight", "turnRight"),
                b.turns.stream().map(Trace.Turn::action).toList(), b.toJson());
    }

    @Test
    void handlerLineNumbersPointAtTheHandler() throws Exception {
        String lvl = level(CHASE_MAP, ",\"sight\":9,\"monsters\":[{\"id\":\"m1\",\"path\":[[6,1]]}]");
        String members = "    @Override public void onEnemySeen(Enemy e) { hero.turnLeft(); }";
        Trace t = run(lvl, src(members, "hero.step(7);"));
        assertEquals(4, t.turns.get(0).line(), t.toJson()); // src() 의 members 줄 = 4번째 줄
    }

    @Test
    void handlerThatNeverReturnsTimesOut() throws Exception {
        String lvl = level(CHASE_MAP, ",\"sight\":9,\"timeLimitMs\":300,\"monsters\":[{\"id\":\"m1\",\"path\":[[6,1]]}]");
        String members = "    @Override public void onEnemySeen(Enemy e) { while (true) { } }";
        Trace t = run(lvl, src(members, "hero.step();"));
        assertEquals(Trace.End.TIMEOUT, t.end, t.toJson());
    }
}
