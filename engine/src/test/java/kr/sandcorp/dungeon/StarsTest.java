package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Set;
import org.junit.jupiter.api.Test;

/** 별 판정·빠진 이유·시간 한도를 입출력으로 본다. */
class StarsTest {
    // 한 줄 복도: S . T . E
    private static String level(String codeStar, long timeMs) {
        return "{\"id\":\"t\",\"map\":[\"######\",\"#S.TE#\",\"######\"],\"turnLimit\":50,\"timeLimitMs\":" + timeMs
                + ",\"stars\":{\"escape\":true,\"treasure\":true,\"code\":" + codeStar + "}}";
    }

    private static final String WALK = """
            import kr.sandcorp.dungeon.Adventure;
            public class S extends Adventure {
                public void run() {
                    hero.step();
                    hero.step();
                    hero.step();
                }
            }
            """;

    private static Trace run(String level, String source) throws Exception {
        return Simulation.run(Level.parse(level), JavaSource.load(source), source);
    }

    @Test
    void allThreeStars() throws Exception {
        Trace t = run(level("{\"maxLines\":3}", 2000), WALK);
        assertEquals(3, t.earnedStars(), t.toJson());
        assertNull(t.starReason(Trace.Star.CODE));
    }

    @Test
    void missingTheTreasureGivesAReason() throws Exception {
        // 보물(3,1)을 지나지 않는 지도: 출구가 보물보다 앞
        String lvl = "{\"id\":\"t\",\"map\":[\"#####\",\"#SET#\",\"#####\"],\"stars\":{\"escape\":true,\"treasure\":true}}";
        Trace t = run(lvl, WALK.replace("hero.step();\n        hero.step();", "hero.step();"));
        assertEquals(Trace.StarState.EARNED, t.star(Trace.Star.ESCAPE));
        assertEquals(Trace.StarState.MISSED, t.star(Trace.Star.TREASURE));
        assertEquals("보물을 밟고 출구에 닿으면 ⭐ 하나 더", t.starReason(Trace.Star.TREASURE));
    }

    @Test
    void tooManyLinesMissesTheCodeStarWithTheLineCountInTheReason() throws Exception {
        Trace t = run(level("{\"maxLines\":2}", 2000), WALK);
        assertEquals(Trace.StarState.MISSED, t.star(Trace.Star.CODE));
        assertEquals("2줄 이하로 줄이면 ⭐ 하나 더", t.starReason(Trace.Star.CODE));
        assertEquals(2, t.earnedStars());
    }

    @Test
    void blankLinesAndCommentsDoNotCountAsLines() throws Exception {
        String src = WALK.replace("hero.step();\n", "hero.step(); // 한 칸\n\n    /* 쉬는 줄 */\n");
        Trace t = run(level("{\"maxLines\":3}", 2000), src);
        assertEquals(Trace.StarState.EARNED, t.star(Trace.Star.CODE), t.toJson());
    }

    @Test
    void conceptStarNeedsTheRealConceptNotTheWord() throws Exception {
        String lvl = level("{\"uses\":[\"for\"]}", 2000);
        String fake = WALK.replaceFirst("hero.step\\(\\);", "// for while if\n        String s = \"for (;;)\";\n        hero.step();");
        Trace t = run(lvl, fake);
        assertEquals(Trace.StarState.MISSED, t.star(Trace.Star.CODE), t.toJson());
        assertEquals("for 를 쓰면 ⭐ 하나 더", t.starReason(Trace.Star.CODE));

        String real = WALK.replace("hero.step();\n        hero.step();\n        hero.step();",
                "for (int i = 0; i < 3; i++) {\n            hero.step();\n        }");
        assertEquals(Trace.StarState.EARNED, run(lvl, real).star(Trace.Star.CODE));
    }

    @Test
    void conceptsAreDetectedFromSyntax() {
        Concepts c = Concepts.analyze("""
                public class A extends kr.sandcorp.dungeon.Adventure {
                    void go() { }
                    public void run() {
                        int n = 2;
                        while (n > 0) { n--; }
                        if (n == 0) { go(); } else { go(); }
                    }
                }
                """);
        assertEquals(Set.of("while", "if", "else", "method", "variable"), c.used);
    }

    @Test
    void arrayInitializerCountsAsArray() {
        Concepts c = Concepts.analyze("""
                public class A extends kr.sandcorp.dungeon.Adventure {
                    public void run() {
                        int[] a = {2, 3};
                        for (int x : a) { hero.step(); }
                    }
                }
                """);
        assertTrue(c.used.contains("array"), c.used.toString());
    }

    @Test
    void emptyInfiniteLoopTimesOut() throws Exception {
        String src = "import kr.sandcorp.dungeon.Adventure;\npublic class L extends Adventure { public void run() { while (true) {} } }";
        long t0 = System.nanoTime();
        Trace t = run(level("null", 300), src);
        assertEquals(Trace.End.TIMEOUT, t.end);
        assertTrue((System.nanoTime() - t0) / 1_000_000 < 5000, "정해진 시간 안에 끝나야 한다");
        assertEquals(Trace.StarState.MISSED, t.star(Trace.Star.ESCAPE));
        assertTrue(t.starReason(Trace.Star.ESCAPE).startsWith("너무 오래 걸렸다"));
        assertTrue(t.message.startsWith("너무 오래 걸렸다"));
    }

    @Test
    void infiniteLoopThatKeepsTurningTimesOut() throws Exception {
        String src = "import kr.sandcorp.dungeon.Adventure;\npublic class L extends Adventure { public void run() { while (true) hero.turnLeft(); } }";
        Trace t = run(level("null", 300), src);
        assertEquals(Trace.End.TIMEOUT, t.end);
        assertEquals(50, t.turns.size());
    }

    @Test
    void exceptionEndsWithExceptionAndAReason() throws Exception {
        String src = "import kr.sandcorp.dungeon.Adventure;\npublic class L extends Adventure { public void run() { int[] a = new int[1]; a[2] = 1; } }";
        Trace t = run(level("null", 2000), src);
        assertEquals(Trace.End.EXCEPTION, t.end);
        assertTrue(t.starReason(Trace.Star.ESCAPE).contains("예외"));
    }

    @Test
    void codeStarIsPendingWithoutASourceOrACondition() throws Exception {
        Trace noSource = Simulation.run(Level.parse(level("{\"maxLines\":3}", 2000)), JavaSource.load(WALK));
        assertEquals(Trace.StarState.PENDING, noSource.star(Trace.Star.CODE));
        Trace noRule = run(level("null", 2000), WALK);
        assertEquals(Trace.StarState.PENDING, noRule.star(Trace.Star.CODE));
        assertFalse(noRule.toJson().contains("\"code\":\"missed\""));
    }

    @Test
    void missedReasonsAreInTheJson() throws Exception {
        Trace t = run(level("{\"maxLines\":2}", 2000), WALK);
        assertTrue(t.toJson().contains("\"missed\":{\"code\":\"2줄 이하로 줄이면 ⭐ 하나 더\"}"), t.toJson());
    }

    private static final String ONE_LINE = """
            import kr.sandcorp.dungeon.Adventure;
            public class S extends Adventure {
                public void run() {
                    hero.step(); hero.step(); hero.step();
                }
            }
            """;

    @Test
    void statementsOnOneLineCountEach() throws Exception {
        Trace t = run(level("{\"maxLines\":2}", 2000), ONE_LINE);
        assertEquals(3, Concepts.analyze(ONE_LINE).lines);
        assertEquals(3, LexConcepts.analyze(ONE_LINE).lines);
        assertFalse(t.earnedStars() == 3, t.toJson());
    }
}
