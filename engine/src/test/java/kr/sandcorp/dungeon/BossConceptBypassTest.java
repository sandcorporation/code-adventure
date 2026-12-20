package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;

/**
 * 보스 탈출 별은 그 층 개념을 실제로 써야 받는다(#189). 모든 판에서 출구에 닿아도 개념이 걸음에 쓰이지 않으면 탈출 별이 없다.
 * 아래 풀이는 모두 모든 판을 탈출한다(그 점을 먼저 확인한다) — 개념 판정만이 막는다.
 */
class BossConceptBypassTest {
    private static final Path LEVELS = Path.of(System.getProperty("levels.dir"));

    private static Level load(String id) throws Exception {
        return Level.parse(Files.readString(LEVELS.resolve(id + ".json")));
    }

    private static String solution(String id) throws Exception {
        return Files.readString(LEVELS.resolve(id + ".solution.java"));
    }

    private static Trace run(String levelId, String source) throws Exception {
        return Simulation.run(load(levelId), JavaSource.factory(source), source);
    }

    /** 모든 판에서 출구에 닿는데도 탈출 별이 없고, 안내 글이 그 층 개념 이름을 말한다. */
    private static void assertNoEscapeStar(String levelId, String source, String conceptName) throws Exception {
        Trace t = run(levelId, source);
        assertEquals(Trace.End.ESCAPED, t.end, levelId + ": 이 풀이는 기본 판을 탈출해야 시험이 된다 — " + t.message);
        assertTrue(t.missedEscapeWorlds.isEmpty(), levelId + ": 이 풀이는 모든 판을 탈출해야 시험이 된다 — 놓친 판 " + t.missedEscapeWorlds);
        assertEquals(Trace.StarState.MISSED, t.star(Trace.Star.ESCAPE), levelId + ": 개념 없이 받은 탈출 별");
        String why = t.starReason(Trace.Star.ESCAPE);
        assertNotNull(why);
        // 안내 글은 개념 이름만 말한다: 답(코드·명령 이름)을 알려 주지 않는다
        assertEquals("출구에는 닿았지만 이 층의 힘 「" + conceptName + "」 을 쓰지 않았다 — 「" + conceptName + "」 을 써서 모든 판에서 출구에 닿으면 ⭐ 하나 더", why);
        assertFalse(why.matches("(?s).*(hero|[(){};=]).*"), "안내 글에 코드 조각이 있다: " + why);
    }

    // ───────── 우회 넷 ─────────

    /** 4층: 3층 모범 답의 반복 횟수만 늘리면 while 없이 모든 판을 탈출한다. */
    @Test
    void floor4_floor3AnswerWithMoreRepeats() throws Exception {
        String s = solution("level-060");
        assertTrue(s.contains("i < 120"));
        assertNoEscapeStar("level-080", s.replace("i < 120", "i < 300"), "while");
    }

    /** 6층: 모범 답의 메서드를 run() 안에 풀어 쓴다. */
    @Test
    void floor6_methodsWrittenOutInsideRun() throws Exception {
        assertNoEscapeStar("level-120", FLOOR6_UNROLLED, "메서드");
    }

    /** 7층: 모범 답의 반환값 메서드 dive() 를 run() 안에 풀어 쓴다. */
    @Test
    void floor7_returnMethodWrittenOutInsideRun() throws Exception {
        assertNoEscapeStar("level-140", FLOOR7_UNROLLED, "반환값");
    }

    /** 9층: 이벤트 메서드 없이 run() 의 반복문이 막힘·몬스터를 살핀다. */
    @Test
    void floor9_loopPretendingToBeEvents() throws Exception {
        assertNoEscapeStar("level-180", FLOOR9_LOOP, "이벤트 메서드");
    }

    // ───────── 덧붙이기 둘 ─────────

    /** 쓰지 않는 while 을 덧붙인다(4층에서 3층 답 + 한 번도 안 도는 while). */
    @Test
    void floor4_unusedWhileAppended() throws Exception {
        String s = solution("level-060").replace("i < 120", "i < 300")
                .replace("public void run() {\n", "public void run() {\n        int z = 0;\n        while (z > 0) {\n            z--;\n        }\n");
        assertTrue(s.contains("while (z > 0)"));
        assertNoEscapeStar("level-080", s, "while");
    }

    /** 아무것도 안 하는 메서드를 덧붙이고 부른다(6층에서 풀어 쓴 답 + 빈 메서드). */
    @Test
    void floor6_emptyMethodAppended() throws Exception {
        String s = FLOOR6_UNROLLED.replace("public void run() {\n", "public void run() {\n        idle();\n")
                .replace("@Override", "void idle() {\n    }\n\n    @Override");
        assertTrue(s.contains("void idle()"));
        assertNoEscapeStar("level-120", s, "메서드");
    }

    // ───────── 구조 안에 이름만 적은 메서드(#193 2) ─────────

    /** 3층 모범 답의 한 번 몫(걸음 하나)을 메서드로 뺀다. 안에는 if 가 없다 — 갈림은 for 의 횟수(0 이나 1)로 한다. */
    private static final String FLOOR3_TICK_WITHOUT_IF = """
                void tick() {
                    boolean wait = hero.isTrapAhead() || hero.isEnemyAhead();
                    hero.rest(wait ? 2 : 0);
                    boolean b = hero.isBlocked();
                    hero.step(wait || b ? 0 : 1);
                    for (int q = 0; q < (!wait && b ? 1 : 0); q++) {
                        hero.turnRight();
                    }
                    int twice = !wait && b && hero.isBlocked() ? 2 : 0;
                    for (int q = 0; q < twice; q++) {
                        hero.turnLeft();
                    }
                }

            """;

    private static String withTick(String tickBody, String runBody) {
        return "import kr.sandcorp.dungeon.*;\n\npublic class Solution extends Adventure {\n" + tickBody
                + "    @Override\n    public void run() {\n" + runBody + "    }\n}\n";
    }

    /** 4층: 안 도는 while 몸에 tick() 이름만 적어 두고, 진짜 걸음은 for 로 부른다. */
    @Test
    void floor4_neverLoopNamesTheMethodThatTheForLoopCalls() throws Exception {
        String s = withTick(FLOOR3_TICK_WITHOUT_IF, """
                        boolean never = false;
                        while (never) {
                            tick();
                        }
                        for (int i = 0; i < 300; i++) {
                            tick();
                        }
                """);
        assertNoEscapeStar("level-080", s, "while");
    }

    /** 3층: 거짓인 if 몸에 tick() 이름만 적어 둔다(갈림은 진짜로 쓰지 않는다). */
    @Test
    void floor3_falseIfNamesTheMethodThatTheForLoopCalls() throws Exception {
        String s = withTick(FLOOR3_TICK_WITHOUT_IF, """
                        int n = 0;
                        if (n > 9) tick();
                        for (int i = 0; i < 300; i++) {
                            tick();
                        }
                """);
        assertNoEscapeStar("level-060", s, "if");
    }

    /** 걸음이 정말 그 구조 안에서 일어나는 코드는 그대로 받는다: 한 번만 도는 while · 항상 참인 if. */
    @Test
    void methodCalledForRealInsideTheStructureStillCounts() throws Exception {
        String whileOnce = withTick(FLOOR3_TICK_WITHOUT_IF, """
                        int left = 300;
                        while (left > 0) {
                            tick();
                            left--;
                        }
                """);
        Trace w = run("level-080", whileOnce);
        assertEquals(Trace.StarState.EARNED, w.star(Trace.Star.ESCAPE), String.valueOf(w.starReason(Trace.Star.ESCAPE)));
        String ifTrue = withTick(FLOOR3_TICK_WITHOUT_IF, """
                        int n = 0;
                        for (int i = 0; i < 300; i++) {
                            if (n < 9) tick();
                        }
                """);
        Trace i = run("level-060", ifTrue);
        assertEquals(Trace.StarState.EARNED, i.star(Trace.Star.ESCAPE), String.valueOf(i.starReason(Trace.Star.ESCAPE)));
    }

    // ───────── 판정기를 속이는 글 꼴 ─────────

    /**
     * 4층: 유니코드 이스케이프로 판정기가 보는 글과 javac 가 보는 글을 다르게 만든다(#193 1).
     * {@code /*\\u002a/} 는 풀리면 빈 주석 {@code /**&#47;} 라 곧바로 닫힌다 — 그 뒤의 {@code hero.turnLeft(); hero.turnRight();} 는 진짜 코드인데
     * 낱말 나누기가 풀지 않으면 주석으로만 읽혀, 줄에 남은 {@code while} 몸의 {@code hero.step()} 만 걸음으로 보인다.
     */
    @Test
    void floor4_unicodeEscapedCommentCloseHidesRealSteps() throws Exception {
        String s = solution("level-060").replace("i < 120", "i < 300");
        String hide = "        while (hero.getTurn() < 0) { hero.step(); } /*\\u002a/ hero.turnLeft(); hero.turnRight(); /**/\n";
        s = s.replace("        for (int i", hide + "        for (int i");
        assertTrue(s.contains("\\u002a/"));
        assertNoEscapeStar("level-080", s, "while");
    }

    /**
     * 4층: 이스케이프가 풀려 나온 {@code \\} 는 바로 뒤 이스케이프의 시작에 세지 않는다(JLS §3.3, #196 1).
     * {@code /*\\u005c\\u002a/} 는 풀리면 {@code /*\\*&#47;} 로 곧바로 닫히는 주석이다.
     */
    @Test
    void floor4_unescapedBackslashDoesNotBlockTheNextEscape() throws Exception {
        String s = solution("level-060").replace("i < 120", "i < 300");
        String hide = "        while (hero.getTurn() < 0) { hero.step(); } /*\\u005c\\u002a/ hero.turnLeft(); hero.turnRight(); /**/\n";
        s = s.replace("        for (int i", hide + "        for (int i");
        assertTrue(s.contains("\\u005c\\u002a/"));
        assertNoEscapeStar("level-080", s, "while");
    }

    /** 이스케이프로 쓴 글자도 javac 와 같이 읽는다: {@code wh\\u0069le} 은 while 이다(풀이가 진짜 while 을 쓴 것). */
    @Test
    void escapedKeywordCountsAsTheKeyword() throws Exception {
        String s = solution("level-080").replace("while (", "wh\\u0069le (");
        assertTrue(s.contains("wh\\u0069le"));
        Trace t = run("level-080", s);
        assertEquals(Trace.StarState.EARNED, t.star(Trace.Star.ESCAPE), String.valueOf(t.starReason(Trace.Star.ESCAPE)));
    }

    // ───────── 모범 답과 같은 층의 쓰임은 그대로 받는다 ─────────

    /** 개념이 걸음에 쓰인 모범 답은 받는다(모든 3–10층 보스는 LevelsTest·계약 시험도 같이 본다). */
    @Test
    void realUseStillEarnsTheEscapeStar() throws Exception {
        for (int floor = 3; floor <= 10; floor++) {
            String id = String.format("level-%03d", floor * 20);
            Trace t = run(id, solution(id));
            assertEquals(Trace.StarState.EARNED, t.star(Trace.Star.ESCAPE), id + ": " + t.starReason(Trace.Star.ESCAPE));
        }
    }

    /** 7층: 답하기 인자 안에서 걷는 풀이도 반환값을 쓴 것이다(#193 3). 브라우저 실행기와 같은 판정은 web 의 실행기 계약 시험이 본다. */
    @Test
    void floor7_walkingInsideTheAnswerArgumentEarnsTheEscapeStar() throws Exception {
        String s = solution("level-140")
                .replace("        int total = 0;\n        while (hero.canStep()) {\n            hero.turnLeft();", "        return walkAll();\n    }\n\n    int walkAll() {\n        int total = 0;\n        while (hero.canStep()) {\n            hero.turnLeft();")
                .replace("        hero.answer(total * hero.ask());\n        hero.step();\n    }", "        return total;\n    }");
        s = s.replace("    @Override\n    public void run() {\n        return walkAll();", "    @Override\n    public void run() {\n        hero.answer(walkAll() * hero.ask());\n        hero.step();");
        assertTrue(s.contains("hero.answer(walkAll() * hero.ask())"), s);
        Trace t = run("level-140", s);
        assertEquals(Trace.StarState.EARNED, t.star(Trace.Star.ESCAPE), String.valueOf(t.starReason(Trace.Star.ESCAPE)));
        int answerLine = 0;
        String[] lines = s.split("\n");
        for (int i = 0; i < lines.length; i++) if (lines[i].contains("hero.answer(")) answerLine = i + 1;
        final int expect = answerLine;
        assertTrue(t.turns.stream().anyMatch(x -> x.action().equals("answer") && x.line() == expect), "answer 턴의 줄이 " + expect + " 이어야 한다");
    }

    /** 줄 표시({@code Hero.at})는 줄을 스택에서 읽지 못하는 브라우저 몫이다: JVM 에서는 학생이 줄을 꾸밀 수 없다. */
    @Test
    void forgedLineMarksAreIgnoredOnTheJvm() throws Exception {
        String s = solution("level-060").replace("i < 120", "i < 300").replace("hero.step();", "kr.sandcorp.dungeon.Hero.at(9999, hero).step();");
        assertTrue(s.contains("Hero.at(9999"));
        Trace t = run("level-060", s);
        assertTrue(t.turns.stream().noneMatch(x -> x.line() == 9999), "꾸민 줄이 Trace 에 들어갔다");
    }

    /** 이미 받은 별은 줄지 않는다: 개념 없음 안내는 탈출 별만 건드리고 다른 별은 그대로다. */
    @Test
    void otherStarsAreUntouched() throws Exception {
        String s = FLOOR7_UNROLLED;
        Trace t = run("level-140", s);
        assertFalse(t.star(Trace.Star.ESCAPE) == Trace.StarState.EARNED);
        assertEquals(Trace.StarState.EARNED, t.star(Trace.Star.TREASURE), "보물 별은 그대로");
    }

    private static final String FLOOR6_UNROLLED = """
            import kr.sandcorp.dungeon.*;

            public class Solution extends Adventure {
                @Override
                public void run() {
                    for (int i = 0; i < 3; i++) {
                        for (int side = 0; side < 2; side++) {
                            while (hero.canStep()) {
                                while (hero.isTrapAhead() || hero.isEnemyAhead()) {
                                    hero.rest(2);
                                }
                                hero.step();
                            }
                            hero.turn(side == 0 ? Direction.RIGHT : Direction.LEFT);
                        }
                    }
                    while (hero.canStep()) {
                        while (hero.isTrapAhead() || hero.isEnemyAhead()) {
                            hero.rest(2);
                        }
                        hero.step();
                    }
                }
            }
            """;

    private static final String FLOOR7_UNROLLED = """
            import kr.sandcorp.dungeon.*;

            public class Solution extends Adventure {
                @Override
                public void run() {
                    int total = 0;
                    while (hero.canStep()) {
                        hero.turnLeft();
                        if (hero.canStep()) {
                            int n = 0;
                            while (hero.canStep()) {
                                hero.step();
                                n++;
                            }
                            for (int i = 0; i < 2; i++) {
                                hero.turnLeft();
                            }
                            hero.step(n);
                            hero.turnLeft();
                            total += n;
                        } else {
                            hero.turnRight();
                        }
                        hero.step();
                    }
                    hero.answer(total * hero.ask());
                    hero.step();
                }
            }
            """;

    private static final String FLOOR9_LOOP = """
            import kr.sandcorp.dungeon.*;

            public class Solution extends Adventure {
                @Override
                public void run() {
                    for (int i = 0; i < 400; i++) {
                        if (hero.isEnemyAhead()) {
                            hero.rest(2);
                        } else if (hero.isBlocked()) {
                            hero.turnRight();
                            if (hero.isBlocked()) {
                                hero.turnLeft();
                                hero.turnLeft();
                            }
                        } else {
                            hero.step();
                        }
                    }
                }
            }
            """;
}
