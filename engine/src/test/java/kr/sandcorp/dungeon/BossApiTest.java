package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.lang.reflect.Modifier;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import org.junit.jupiter.api.Test;

/**
 * 5층(두 문 상태 {@code isDoorOpen}·외친 수 {@code getShout})과 7층({@code ask}·{@code answer}) 학생 API.
 * 작은 손 지도로 각 API 의 결과·턴 규칙·세계 변형을 보고, 열리는 단계(표 {@code since}·단계 {@code api})와 서버 재판정을 본다.
 */
class BossApiTest {
    private static final String CORRIDOR = "[\"#######\",\"#S...E#\",\"#######\"]";

    private static String level(String map, String extra) {
        return "{\"id\":\"t\",\"map\":" + map + ",\"turnLimit\":60" + extra + "}";
    }

    private static String src(String members, String run) {
        return "import kr.sandcorp.dungeon.*;\npublic class S extends Adventure {\n" + members
                + "\n    @Override public void run() {\n" + run + "\n    }\n}\n";
    }

    private static Trace run(String lvl, String source) throws Exception {
        return Simulation.run(Level.parse(lvl), JavaSource.factory(source), source);
    }

    // ---- 5층: 두 문 상태 ----

    /** 문 1 은 짝수 턴에 열림(열림 1·닫힘 1), 문 2 는 3 으로 나눠 0 인 턴에 열림(열림 1·닫힘 2). 모험가는 문 칸에 서지 않는다. */
    private static final String TWO_DOORS = level("[\"#######\",\"#S..#E#\",\"#######\"]",
            ",\"doors\":[{\"id\":\"A\",\"x\":2,\"y\":1,\"open\":1,\"closed\":1},{\"id\":\"B\",\"x\":3,\"y\":1,\"open\":1,\"closed\":2}]");

    @Test
    void isDoorOpenReadsEachDoorAtTheCurrentTurnAndCostsNoTurn() throws Exception {
        // t=0: 둘 다 열림. 읽기는 턴을 쓰지 않는다.
        Trace now = run(TWO_DOORS, src("", "if (hero.isDoorOpen(1) && hero.isDoorOpen(2)) { hero.turnLeft(); }"));
        assertEquals(1, now.turns.size(), now.toJson());
        assertEquals("turnLeft", now.turns.get(0).action());
        // 문 1 닫힘·문 2 열림 인 첫 턴 = 3(홀수이고 3 의 배수).
        Trace wait = run(TWO_DOORS, src("", "while (!(!hero.isDoorOpen(1) && hero.isDoorOpen(2))) { hero.rest(); }"));
        assertEquals(3, wait.turns.size(), wait.toJson());
        // 둘 다 열린 다음 턴 = 6. 한 번 쉬고 기다린다.
        Trace both = run(TWO_DOORS, src("", "hero.rest(); while (!(hero.isDoorOpen(1) && hero.isDoorOpen(2))) { hero.rest(); }"));
        assertEquals(6, both.turns.size(), both.toJson());
    }

    @Test
    void isDoorOpenCountsDoorsInTheLevelOrderFromOne() throws Exception {
        // 목록 순서가 번호다: 문 2(= 목록 둘째)가 3 의 배수 턴에 열린다.
        Trace t = run(TWO_DOORS, src("", "hero.rest(); hero.rest(); if (!hero.isDoorOpen(2)) { hero.rest(); } if (hero.isDoorOpen(2)) { hero.turnLeft(); }"));
        assertEquals(4, t.turns.size(), t.toJson());
        assertEquals("turnLeft", t.turns.get(3).action());
    }

    @Test
    void isDoorOpenWithoutThatDoorIsAnException() throws Exception {
        for (String code : List.of("hero.isDoorOpen(0);", "hero.isDoorOpen(3);")) {
            Trace t = run(TWO_DOORS, src("", code));
            assertEquals(Trace.End.EXCEPTION, t.end);
            assertTrue(t.message.contains("문 번호"), t.message);
        }
        // 문이 하나뿐이면 「1 이상 1 이하」가 아니라 「문 번호 1 만 넣는다」 꼴로 말한다(#204 4·#206 5)
        Trace one = run(level("[\"#######\",\"#S..#E#\",\"#######\"]", ",\"doors\":[{\"id\":\"A\",\"x\":2,\"y\":1,\"open\":1,\"closed\":1}]"), src("", "hero.isDoorOpen(2);"));
        assertEquals(Trace.End.EXCEPTION, one.end);
        assertTrue(one.message.contains("isDoorOpen 에는 문 번호 1 만 넣는다: 2"), one.message);
        assertFalse(one.message.contains("1 이상"), one.message);
        assertFalse(one.message.contains("하나뿐"), one.message);
        Trace none = run(level(CORRIDOR, ""), src("", "hero.isDoorOpen(1);"));
        assertEquals(Trace.End.EXCEPTION, none.end);
        assertTrue(none.message.contains("문이 없다"), none.message);
    }

    // ---- 5층: 외친 수 ----

    /** 복도 아래 곁방에 보물 T 가 있고 곁방 입구는 모험가에서 「외친 수」칸 앞이다. 출구는 복도 끝. */
    private static String shoutCorridor(int shout) {
        StringBuilder row = new StringBuilder("#S");
        for (int i = 1; i < 9; i++) row.append('.');
        row.append("E#");
        StringBuilder pocket = new StringBuilder();
        for (int x = 0; x < row.length(); x++) pocket.append(x == 1 + shout ? 'T' : '#');
        String top = "#".repeat(row.length());
        return "[\"" + top + "\",\"" + row + "\",\"" + pocket + "\",\"" + top + "\"]";
    }

    private static String shoutLevel() {
        return "{\"id\":\"t\",\"map\":" + shoutCorridor(3) + ",\"turnLimit\":60,\"shout\":3,\"variants\":["
                + "{\"name\":\"한 마디\",\"map\":" + shoutCorridor(1) + ",\"shout\":1},"
                + "{\"name\":\"다섯 마디\",\"map\":" + shoutCorridor(5) + ",\"shout\":5}]}";
    }

    private static String fetch(String count) {
        return "hero.step(" + count + "); hero.turnRight(); hero.step(); hero.turnRight(); hero.turnRight(); hero.step(); hero.turnRight();"
                + " while (hero.canStep()) { hero.step(); }";
    }

    private static final String SHOUT_SOLUTION = src("", fetch("hero.getShout()"));
    private static final String SHOUT_NAIVE = src("", fetch("3"));

    @Test
    void getShoutIsThisWorldsNumberAndCostsNoTurn() throws Exception {
        Trace t = run(level(CORRIDOR, ",\"shout\":4"), src("", "if (hero.getShout() == 4) { hero.turnLeft(); }"));
        assertEquals(1, t.turns.size());
        // 외치는 이가 없는 판은 0.
        Trace none = run(level(CORRIDOR, ""), src("", "if (hero.getShout() == 0) { hero.turnLeft(); }"));
        assertEquals(1, none.turns.size());
    }

    @Test
    void shoutDiffersPerWorldSoTheSolutionWinsEverywhereAndAFixedCountMissesOne() throws Exception {
        Trace good = run(shoutLevel(), SHOUT_SOLUTION);
        assertEquals(Trace.End.ESCAPED, good.end, good.toJson());
        assertEquals(Trace.StarState.EARNED, good.star(Trace.Star.TREASURE), good.toJson());
        assertEquals(List.of(), good.missedWorlds);

        Trace naive = run(shoutLevel(), SHOUT_NAIVE);
        assertEquals(Trace.End.ESCAPED, naive.end);
        assertEquals(Trace.StarState.MISSED, naive.star(Trace.Star.TREASURE));
        assertEquals(List.of("한 마디", "다섯 마디"), naive.missedWorlds);
    }

    @Test
    void shoutIsFixedPerWorldAndRepeatable() throws Exception {
        // 씨앗 고정: 같은 단계·같은 코드는 몇 번을 돌려도 같은 Trace.
        assertEquals(run(shoutLevel(), SHOUT_SOLUTION).toJson(), run(shoutLevel(), SHOUT_SOLUTION).toJson());
        Level l = Level.parse(shoutLevel());
        assertEquals(3, l.shout);
        assertEquals(List.of(1, 5), l.variants.stream().map(v -> v.shout).toList());
    }

    // ---- 7층: ask() · answer() ----

    private static final String SQUARE = "int square(int n) { return n * n; }";
    private static final String ASK_36 = ",\"ask\":{\"question\":6,\"answer\":36}";

    @Test
    void askReadsTheQuestionAndAnswerCostsOneTurnAndOpensTheExit() throws Exception {
        Trace t = run(level(CORRIDOR, ASK_36), src(SQUARE, "int q = hero.ask(); hero.answer(square(q)); hero.step(4);"));
        assertEquals(Trace.End.ESCAPED, t.end, t.toJson());
        assertEquals(5, t.turns.size()); // 답하기 한 턴 + 걸음 네 턴(ask 는 턴이 아니다)
        Trace.Turn first = t.turns.get(0);
        assertEquals("answer", first.action());
        assertEquals(t.turns.get(0).heroPos(), Level.parse(level(CORRIDOR, ASK_36)).start); // 제자리
        Trace.Change c = first.changes().get(0);
        assertEquals("answer", c.type());
        assertEquals("right", c.state());
        assertEquals(36, c.value());
        assertTrue(t.toJson().contains("\"type\":\"answer\",\"state\":\"right\",\"value\":36"), t.toJson());
        assertEquals(Trace.StarState.EARNED, t.star(Trace.Star.ESCAPE));
    }

    @Test
    void exitStaysClosedUntilARightAnswer() throws Exception {
        // 답 없이는 출구가 막힌다(isBlocked, blocked 변화) — 출구 앞에서 멈춘다.
        Trace none = run(level(CORRIDOR, ASK_36), src("", "hero.step(3); if (hero.isBlocked()) { hero.step(); }"));
        assertEquals(Trace.End.FAILED, none.end, none.toJson());
        assertEquals(4, none.turns.size());
        assertEquals("blocked", none.turns.get(3).changes().get(0).type());
        // 틀린 답은 한 턴만 쓰고 다시 답할 수 있다. 맞으면 열린 채로 남는다(그 뒤 틀린 답을 해도 닫히지 않는다).
        Trace retry = run(level(CORRIDOR, ASK_36),
                src("", "hero.step(3); hero.answer(1); hero.answer(36); hero.answer(2); hero.step();"));
        assertEquals(Trace.End.ESCAPED, retry.end, retry.toJson());
        assertEquals("wrong", retry.turns.get(3).changes().get(0).state());
        assertEquals(1, retry.turns.get(3).changes().get(0).value());
        assertEquals("right", retry.turns.get(4).changes().get(0).state());
        assertEquals("wrong", retry.turns.get(5).changes().get(0).state());
        assertEquals(7, retry.turns.size());
    }

    @Test
    void askAndAnswerWithoutAnAsker() throws Exception {
        Trace q = run(level(CORRIDOR, ""), src("", "if (hero.ask() == 0) { hero.turnLeft(); }"));
        assertEquals(1, q.turns.size());
        Trace a = run(level(CORRIDOR, ""), src("", "hero.answer(1);"));
        assertEquals(Trace.End.EXCEPTION, a.end);
        assertTrue(a.message.contains("묻는 이가 없다"), a.message);
        assertEquals(0, a.turns.size());
    }

    @Test
    void theBlacksmithAsksADifferentThingPerWorld() throws Exception {
        String map = "[\"#######\",\"#S.T.E#\",\"#######\"]";
        String lvl = "{\"id\":\"t\",\"map\":" + map + ",\"turnLimit\":60" + ASK_36 + ",\"variants\":["
                + "{\"name\":\"작은 수\",\"map\":" + map + ",\"ask\":{\"question\":3,\"answer\":9}},"
                + "{\"name\":\"큰 수\",\"map\":" + map + ",\"ask\":{\"question\":11,\"answer\":121}}]}";
        Level l = Level.parse(lvl);
        String mine = src(SQUARE, "hero.answer(square(hero.ask())); hero.step(4);");
        String memorized = src("", "hero.answer(36); hero.step(4);");
        List<Level> worlds = new ArrayList<>();
        worlds.add(l);
        worlds.addAll(l.variants);
        for (Level w : worlds) {
            assertEquals(Trace.End.ESCAPED, Simulation.run(w, JavaSource.factory(mine), mine).end, w.variantName);
        }
        // 기본 판 답(36)만 외운 풀이는 기본 판에서만 탈출한다.
        List<Trace.End> ends = new ArrayList<>();
        for (Level w : worlds) ends.add(Simulation.run(w, JavaSource.factory(memorized), memorized).end);
        assertEquals(List.of(Trace.End.ESCAPED, Trace.End.FAILED, Trace.End.FAILED), ends);
    }

    // ---- 단계 데이터 읽기 ----

    @Test
    void levelDataRejectsMalformedShoutAndAsk() {
        for (String extra : List.of(",\"shout\":-1", ",\"shout\":\"셋\"", ",\"ask\":3", ",\"ask\":{\"question\":1}",
                ",\"ask\":{\"question\":1,\"answer\":2,\"extra\":3}")) {
            assertThrows(IllegalArgumentException.class, () -> Level.parse(level(CORRIDOR, extra)), extra);
        }
        Level ok = Level.parse(level(CORRIDOR, ASK_36 + ",\"shout\":0"));
        assertEquals(new Level.Ask(6, 36), ok.ask);
        assertEquals(0, ok.shout);
        assertEquals(null, Level.parse(level(CORRIDOR, "")).ask);
        assertEquals(null, Level.parse(level(CORRIDOR, "")).shout);
    }

    // ---- 여는 단계와 API 표 ----

    private static final List<String> NEW_IDS = List.of("hero.isDoorOpen", "hero.getShout", "hero.ask", "hero.answer");

    @Test
    void tableOpensChapterFiveApiAt81AndSevenAt121() {
        ApiTable t = ApiTable.load();
        assertEquals(81, t.byId("hero.isDoorOpen").get(0).since());
        assertEquals(81, t.byId("hero.getShout").get(0).since());
        assertEquals(121, t.byId("hero.ask").get(0).since());
        assertEquals(121, t.byId("hero.answer").get(0).since());
        assertEquals("boolean", t.byId("hero.isDoorOpen").get(0).returns());
        assertEquals("int", t.byId("hero.getShout").get(0).returns());
        assertEquals("int", t.byId("hero.ask").get(0).returns());
        assertEquals("void", t.byId("hero.answer").get(0).returns());
    }

    @Test
    void heroMethodsAndTableAreTheSameList() {
        Set<String> inCode = new TreeSet<>();
        for (var m : Hero.class.getDeclaredMethods()) {
            if (Modifier.isPublic(m.getModifiers()) && !Modifier.isStatic(m.getModifiers())) inCode.add("hero." + m.getName());
        }
        Set<String> inTable = new TreeSet<>();
        for (ApiTable.Entry e : ApiTable.load().entries) if ("hero".equals(e.owner())) inTable.add(e.id());
        assertEquals(inCode, inTable, "Hero 의 공개 메서드와 학생 API 표(student-api.json 의 hero.*)가 다르다");
    }

    @Test
    void usingTheNewApiBeforeItOpensIsRefused() {
        String doors = src("", "if (hero.isDoorOpen(1) && hero.getShout() > 0) { hero.step(); }");
        String smith = src("", "hero.answer(hero.ask());");
        List<String> ch5 = List.of("hero.step", "if", "variable", "operator", "compare", "logic");
        Set<String> got = new TreeSet<>();
        ApiCheck.check(doors, ch5).forEach(v -> got.add(v.id()));
        assertEquals(Set.of("hero.isDoorOpen", "hero.getShout"), got);
        assertEquals(List.of(), ApiCheck.check(doors, concat(ch5, "hero.isDoorOpen", "hero.getShout")));
        // 5층 API 를 연 단계에서도 7층 API 는 아직 못 쓴다.
        got.clear();
        ApiCheck.check(smith, concat(ch5, "hero.isDoorOpen", "hero.getShout")).forEach(v -> got.add(v.id()));
        assertEquals(Set.of("hero.ask", "hero.answer"), got);
        assertEquals(List.of(), ApiCheck.check(smith, concat(ch5, "hero.ask", "hero.answer")));
        // 표의 since 보다 이른 단계의 api 목록에 넣는 일은 LevelsTest.apiListMatchesTheTable 이 막는다: 여기서는 ids 가 표에 있는지만.
        for (String id : NEW_IDS) assertTrue(ApiTable.load().has(id), id);
    }

    private static List<String> concat(List<String> a, String... more) {
        List<String> out = new ArrayList<>(a);
        out.addAll(List.of(more));
        return out;
    }

    // ---- 서버 재판정 ----

    @Test
    void serverRejudgeGivesTheSameStarsAsTheScreenRun() throws Exception {
        record Case(String level, String source) {}
        String smithLevel = "{\"id\":\"t\",\"map\":" + CORRIDOR + ",\"turnLimit\":60" + ASK_36 + "}";
        List<Case> cases = List.of(
                new Case(shoutLevel(), SHOUT_SOLUTION),
                new Case(shoutLevel(), SHOUT_NAIVE),
                new Case(TWO_DOORS, src("", "hero.rest(); while (!(hero.isDoorOpen(1) && hero.isDoorOpen(2))) { hero.rest(); }")),
                new Case(smithLevel, src(SQUARE, "hero.answer(square(hero.ask())); hero.step(4);")),
                new Case(smithLevel, src("", "hero.step(3); hero.answer(7); hero.step();")));
        for (Case c : cases) {
            Trace direct = run(c.level(), c.source());
            String judged = JudgeCli.judge(c.level(), c.source());
            assertTrue(judged.startsWith("{\"status\":\"judged\",\"trace\":"), judged);
            assertEquals("{\"status\":\"judged\",\"trace\":" + direct.toJson() + "}", judged);
        }
    }
}
