package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

/**
 * 8층 열쇠 순서 배열({@code hero.getKeyOrder()})과 10층 주문 이름 Map({@code hero.getSpellBook()}·{@code getSpell()}·{@code cast})을
 * 작은 손 지도에서 「단계 + 학생 코드 → Trace」 입출력으로 본다. 실제 8·10층 지도는 따로 만든다.
 */
class KeysAndSpellsTest {
    private static final String HEAD = "import kr.sandcorp.dungeon.*;\nimport java.util.*;\n";

    private static String src(String members, String run) {
        return HEAD + "public class S extends Adventure {\n" + members + "\n    @Override public void run() {\n" + run + "\n    }\n}\n";
    }

    private static Trace run(String level, String source) throws Exception {
        return Simulation.run(Level.parse(level), JavaSource.factory(source), source);
    }

    private static List<String> changeIds(Trace t, String type) {
        return t.turns.stream().flatMap(x -> x.changes().stream()).filter(c -> c.type().equals(type)).map(Trace.Change::id)
                .collect(Collectors.toList());
    }

    // ---- 열쇠: 가로 복도. 열쇠 0·1·2 는 x=2·4·6, 보물 T 는 x=3, 출구 x=7 ----

    private static String corridor(String extra) {
        return "{\"id\":\"k\",\"map\":[\"#########\",\"#S.T...E#\",\"#########\"],\"turnLimit\":80,"
                + "\"keys\":[{\"x\":2,\"y\":1},{\"x\":4,\"y\":1},{\"x\":6,\"y\":1}]" + extra + "}";
    }

    /** x 칸까지 가로로 걸어간다(복도라 방향만 맞추면 된다). */
    private static final String GO_TO = "    void goTo(int x) {\n"
            + "        if (x == hero.getX()) return;\n"
            + "        Compass want = x > hero.getX() ? Compass.EAST : Compass.WEST;\n"
            + "        while (hero.getFacing() != want) hero.turnRight();\n"
            + "        hero.step(x > hero.getX() ? x - hero.getX() : hero.getX() - x);\n"
            + "    }";

    private static final String BY_ORDER = "int[] xs = {2, 4, 6}; for (int k : hero.getKeyOrder()) { goTo(xs[k]); } goTo(7);";

    @Test
    void keyOrderArrayGuidesThePickUpAndOpensTheExit() throws Exception {
        Trace t = run(corridor(",\"keyOrder\":[2,0,1]"), src(GO_TO, BY_ORDER));
        assertEquals(Trace.End.ESCAPED, t.end, t.toJson());
        assertEquals(List.of("2", "0", "1"), changeIds(t, "key"), t.toJson());
        assertEquals(List.of(), t.missedKeys);
        assertFalse(t.toJson().contains("missedKeys"));
    }

    @Test
    void keyOrderDefaultsToAscendingAndIsACopy() throws Exception {
        String code = "int[] o = hero.getKeyOrder(); o[0] = 9; if (hero.getKeyOrder()[0] == 0 && hero.getKeyOrder().length == 3 && o[0] == 9) { hero.step(6); hero.step(); }";
        Trace t = run(corridor(""), src("", code));
        assertEquals(Trace.End.ESCAPED, t.end, t.toJson());
        assertEquals(List.of("0", "1", "2"), changeIds(t, "key"));
    }

    @Test
    void withoutKeysTheOrderIsEmpty() throws Exception {
        String lvl = "{\"id\":\"k\",\"map\":[\"#####\",\"#S.E#\",\"#####\"],\"turnLimit\":10}";
        Trace t = run(lvl, src("", "if (hero.getKeyOrder().length == 0) { hero.step(2); }"));
        assertEquals(Trace.End.ESCAPED, t.end, t.toJson());
    }

    @Test
    void stepOnAKeyOutOfOrderTakesNothingAndTheExitStaysClosed() throws Exception {
        // 순서는 2 → 0 → 1. 곧장 걸으면 0·1 은 순서가 아니라 그대로 지나치고, 2 만 줍고, 출구에 닿아도 열리지 않는다.
        Trace t = run(corridor(",\"keyOrder\":[2,0,1]"), src("", "hero.step(7);"));
        assertEquals(Trace.End.FAILED, t.end, t.toJson());
        assertEquals(List.of("2"), changeIds(t, "key"));
        assertEquals(List.of(0, 1), t.missedKeys);
        assertTrue(t.message.contains("열쇠"), t.message);
        assertEquals(Trace.StarState.MISSED, t.star(Trace.Star.ESCAPE));
        assertTrue(t.toJson().contains("\"missedKeys\":[0,1]"), t.toJson());
    }

    @Test
    void traceInitialListsTheKeys() throws Exception {
        Trace t = run(corridor(""), src("", "hero.step(7);"));
        assertTrue(t.toJson().contains("\"keys\":[{\"no\":0,\"x\":2,\"y\":1},{\"no\":1,\"x\":4,\"y\":1},{\"no\":2,\"x\":6,\"y\":1}]"), t.toJson());
    }

    @Test
    void variantWorldWithAnotherOrderBreaksTheMemorizedWalk() throws Exception {
        String variants = ",\"variants\":[{\"name\":\"거꾸로\",\"keyOrder\":[2,1,0]}]";
        // 기본 판은 0 → 1 → 2 라서 곧장 걷는 풀이도 받는다. 다른 순서의 판에서는 열쇠를 못 모아 놓친 판이 된다.
        Trace naive = run(corridor(variants), src("", "hero.step(7);"));
        assertEquals(Trace.End.ESCAPED, naive.end, naive.toJson());
        assertEquals(List.of("거꾸로"), naive.missedWorlds, naive.toJson());
        assertEquals(Trace.StarState.MISSED, naive.star(Trace.Star.TREASURE));
        assertEquals(List.of(), naive.missedKeys, "기본 판에서는 다 주웠다");
        Trace good = run(corridor(variants), src(GO_TO, BY_ORDER));
        assertEquals(List.of(), good.missedWorlds, good.toJson());
        assertEquals(Trace.StarState.EARNED, good.star(Trace.Star.TREASURE));
    }

    @Test
    void badKeyDataIsRejected() {
        assertThrows(IllegalArgumentException.class, () -> Level.parse(corridor(",\"keyOrder\":[0,1]")));
        assertThrows(IllegalArgumentException.class, () -> Level.parse(corridor(",\"keyOrder\":[0,1,1]")));
        assertThrows(IllegalArgumentException.class, () -> Level.parse(corridor(",\"keyOrder\":[0,1,3]")));
        assertThrows(IllegalArgumentException.class, () -> Level.parse("{\"id\":\"k\",\"map\":[\"#S.E#\"],\"keyOrder\":[0]}"));
        assertThrows(IllegalArgumentException.class, () -> Level.parse("{\"id\":\"k\",\"map\":[\"#S.E#\"],\"keys\":[{\"x\":0,\"y\":0}]}"), "벽 위");
        assertThrows(IllegalArgumentException.class, () -> Level.parse("{\"id\":\"k\",\"map\":[\"#S.E#\"],\"keys\":[{\"x\":1,\"y\":0}]}"), "시작 칸");
        assertThrows(IllegalArgumentException.class,
                () -> Level.parse("{\"id\":\"k\",\"map\":[\"#S..E#\"],\"keys\":[{\"x\":2,\"y\":0},{\"x\":2,\"y\":0}]}"), "같은 칸 열쇠 둘");
    }

    // ---- 주문: 아래 홀(y=3)에서 위 복도(y=1)로 가는 공방 문 셋(y=2). 출구는 위 복도 오른쪽 ----

    private static final String HALL = "[\"#######\",\"#....E#\",\"#.#.#.#\",\"#..S..#\",\"#######\"]";

    private static String workshop(String extra) {
        return "{\"id\":\"w\",\"map\":" + HALL + ",\"heroDir\":\"N\",\"turnLimit\":80,"
                + "\"gates\":[{\"name\":\"왼문\",\"x\":1,\"y\":2},{\"name\":\"가운뎃문\",\"x\":3,\"y\":2},{\"name\":\"오른문\",\"x\":5,\"y\":2}],"
                + "\"spellBook\":{\"불꽃\":\"가운뎃문\",\"얼음\":\"왼문\",\"번개\":\"오른문\"},\"spell\":\"불꽃\"" + extra + "}";
    }

    private static final String FACE_AND_GO = "    void face(Compass c) { while (hero.getFacing() != c) hero.turnRight(); }\n"
            + "    void goTo(int x) {\n"
            + "        if (x == hero.getX()) return;\n"
            + "        face(x > hero.getX() ? Compass.EAST : Compass.WEST);\n"
            + "        hero.step(x > hero.getX() ? x - hero.getX() : hero.getX() - x);\n"
            + "    }";

    /** 외친 주문을 주문서에서 찾아 그 문 앞으로 가서 외친다. */
    private static final String BY_BOOK = "String spell = hero.getSpell(); Map<String, String> book = hero.getSpellBook();\n"
            + "String gate = book.get(spell); int x = gate.equals(\"왼문\") ? 1 : gate.equals(\"가운뎃문\") ? 3 : 5;\n"
            + "goTo(x); face(Compass.NORTH); hero.cast(spell); hero.step(2); goTo(5);";

    @Test
    void spellBookLookupOpensTheRightGate() throws Exception {
        Trace t = run(workshop(""), src(FACE_AND_GO, BY_BOOK));
        assertEquals(Trace.End.ESCAPED, t.end, t.toJson());
        assertEquals(List.of("가운뎃문"), changeIds(t, "gate"), t.toJson());
        assertTrue(t.toJson().contains("\"gates\":[{\"id\":\"왼문\",\"x\":1,\"y\":2,\"state\":\"closed\"}"), t.toJson());
        assertEquals("cast", t.turns.stream().filter(x -> x.action().equals("cast")).findFirst().orElseThrow().action());
    }

    @Test
    void anotherSpellOpensAnotherGate() throws Exception {
        Trace t = run(workshop(",\"spell\":\"번개\""), src(FACE_AND_GO, BY_BOOK));
        assertEquals(Trace.End.ESCAPED, t.end, t.toJson());
        assertEquals(List.of("오른문"), changeIds(t, "gate"));
    }

    @Test
    void wrongSpellOrWrongGateOnlySpendsATurn() throws Exception {
        // 모험가는 (3,3) 에서 북쪽을 본다: 앞은 가운뎃문. 얼음(왼문의 주문)을 외쳐도 안 열리고 step 은 막힌다.
        Trace t = run(workshop(""), src("", "hero.cast(\"얼음\"); hero.step(); hero.cast(\"없는 주문\");"));
        assertEquals(List.of("cast", "step", "cast"), t.turns.stream().map(Trace.Turn::action).toList());
        assertEquals(List.of(), changeIds(t, "gate"));
        assertEquals("blocked", t.turns.get(1).changes().get(0).type());
        // 맞는 주문이면 같은 자리에서 열리고 그 칸으로 걸어 들어간다
        Trace ok = run(workshop(""), src("", "hero.cast(hero.getSpell()); hero.step();"));
        assertEquals(List.of("가운뎃문"), changeIds(ok, "gate"));
        assertEquals("move", ok.turns.get(1).changes().get(0).type());
        // 벽 앞·문이 아닌 칸 앞에서 외치면 아무 일 없이 한 턴
        Trace wall = run(workshop(""), src("", "hero.turnLeft(); hero.cast(\"불꽃\");"));
        assertEquals(List.of(), changeIds(wall, "gate"));
        // 이미 열린 문에 다시 외쳐도 변화 없음
        Trace again = run(workshop(""), src("", "hero.cast(\"불꽃\"); hero.cast(\"불꽃\");"));
        assertEquals(List.of("가운뎃문"), changeIds(again, "gate"));
    }

    @Test
    void closedGateBlocksSensorsLikeAWall() throws Exception {
        String code = "if (hero.isBlocked() && !hero.canStep()) { hero.cast(\"불꽃\"); if (hero.canStep()) { hero.step(); } }";
        Trace t = run(workshop(""), src("", code));
        assertEquals(List.of("cast", "step"), t.turns.stream().map(Trace.Turn::action).toList(), t.toJson());
    }

    @Test
    void castNeedsASpellName() throws Exception {
        Trace t = run(workshop(""), src("", "hero.cast(null);"));
        assertEquals(Trace.End.EXCEPTION, t.end);
        assertTrue(t.message.contains("cast"), t.message);
    }

    @Test
    void spellBookIsACopyAndEmptyWithoutGates() throws Exception {
        String code = "Map<String, String> b = hero.getSpellBook(); b.clear(); if (hero.getSpellBook().size() == 3 && hero.getSpell().equals(\"불꽃\")) { hero.cast(hero.getSpell()); }";
        Trace t = run(workshop(""), src("", code));
        assertEquals(List.of("가운뎃문"), changeIds(t, "gate"));
        String plain = "{\"id\":\"k\",\"map\":[\"#####\",\"#S.E#\",\"#####\"],\"turnLimit\":10}";
        Trace e = run(plain, src("", "if (hero.getSpellBook().isEmpty() && hero.getSpell().isEmpty()) { hero.step(2); }"));
        assertEquals(Trace.End.ESCAPED, e.end, e.toJson());
    }

    @Test
    void variantWorldShoutsAnotherSpell() throws Exception {
        // 변형: 같은 주문이 다른 문을 연다. 기본 판의 가운뎃문 앞에서 외우는 풀이는 변형 판에서 문을 못 열어 보물까지 못 간다.
        String lvl = "{\"id\":\"w\",\"map\":[\"#######\",\"#...TE#\",\"#.#.#.#\",\"#..S..#\",\"#######\"],\"heroDir\":\"N\",\"turnLimit\":80,"
                + "\"gates\":[{\"name\":\"왼문\",\"x\":1,\"y\":2},{\"name\":\"가운뎃문\",\"x\":3,\"y\":2},{\"name\":\"오른문\",\"x\":5,\"y\":2}],"
                + "\"spellBook\":{\"불꽃\":\"가운뎃문\",\"얼음\":\"왼문\"},\"spell\":\"불꽃\","
                + "\"variants\":[{\"name\":\"주문서가 바뀐 판\",\"spell\":\"불꽃\",\"spellBook\":{\"불꽃\":\"왼문\",\"얼음\":\"가운뎃문\"}}]}";
        String memorized = "hero.cast(\"불꽃\"); hero.step(2); hero.turnRight(); hero.step(2);";
        Trace naive = run(lvl, src("", memorized));
        // 기본 판: 가운뎃문을 열고 위 복도 (3,1) 에서 오른쪽으로 보물 (4,1) 을 지나 출구 (5,1)
        assertEquals(Trace.End.ESCAPED, naive.end, naive.toJson());
        assertEquals(List.of("주문서가 바뀐 판"), naive.missedWorlds, naive.toJson());
        assertEquals(Trace.StarState.MISSED, naive.star(Trace.Star.TREASURE));
    }

    @Test
    void badGateDataIsRejected() {
        assertThrows(IllegalArgumentException.class, () -> Level.parse(workshop("").replace("\"spell\":\"불꽃\"", "\"spell\":\"없는 주문\"")), "주문서에 없는 주문");
        assertThrows(IllegalArgumentException.class, () -> Level.parse(workshop("").replace("\"오른문\"}", "\"없는문\"}")), "없는 문을 여는 주문");
        assertThrows(IllegalArgumentException.class, () -> Level.parse(workshop("").replace("\"x\":3,\"y\":2", "\"x\":2,\"y\":2")), "벽 위 문");
        assertThrows(IllegalArgumentException.class, () -> Level.parse(workshop("").replace("\"name\":\"오른문\"", "\"name\":\"왼문\"")), "겹친 문 이름");
        assertThrows(IllegalArgumentException.class, () -> Level.parse("{\"id\":\"k\",\"map\":[\"#S.E#\"],\"spell\":\"불꽃\"}"), "문 없이 주문");
    }

    // ---- 서버 재판정 ----

    @Test
    void serverJudgeGivesTheSameTraceAsTheDirectRun() throws Exception {
        String keyLevel = corridor(",\"keyOrder\":[2,0,1],\"variants\":[{\"name\":\"거꾸로\",\"keyOrder\":[2,1,0]}]");
        String keyCode = src(GO_TO, BY_ORDER);
        String spellLevel = workshop("");
        String spellCode = src(FACE_AND_GO, BY_BOOK);
        for (String[] c : new String[][] {{keyLevel, keyCode}, {keyLevel, src("", "hero.step(7);")}, {spellLevel, spellCode}}) {
            String direct = run(c[0], c[1]).toJson();
            String judged = JudgeCli.judge(c[0], c[1]);
            assertTrue(judged.startsWith("{\"status\":\"judged\",\"trace\":"), judged);
            assertEquals("{\"status\":\"judged\",\"trace\":" + direct + "}", judged);
        }
    }
}
