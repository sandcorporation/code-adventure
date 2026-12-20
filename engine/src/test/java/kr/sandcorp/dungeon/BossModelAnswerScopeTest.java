package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Stream;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestFactory;

/**
 * 3–10층 보스방 모범 답은 「그 층까지 배운 개념만」 쓰고, 그 보스의 모든 판(기본 판 + 변형 판)에서 탈출한다(#198 7).
 * 층별 개념은 보스 개념 판정의 표({@link ConceptUse#IDS}: 3 if · 4 while · 5 변수 · 6 메서드 · 7 반환값 · 8 배열·리스트 · 9 이벤트 메서드 · 10 클래스)를 그대로 쓴다.
 * 1·2층 기본 명령은 늘 허용한다. 뒤 층 개념이 모범 답에 쓰이면 빨갛다(5층 답에 배열을 쓰면 빨강).
 * 쓰였는지는 {@link ConceptUse} 로 가린다: 걸음이 일어난 줄을 모든 줄로 두어(소스에 나오는 구조 안의 걸음은 다 센다) 가장 넓게 본다.
 * 판마다 따로 단언하고, 실패하면 시험 이름에 판 이름이 나온다. 보스별 「쓴 개념 · 판 수 · 통과」 표는 {@code engine/build/boss-answer-scope.md}.
 */
class BossModelAnswerScopeTest {
    private static final Path LEVELS = Path.of(System.getProperty("levels.dir"));
    private static final String BASE_WORLD = "기본 판";

    private static String id(int floor) {
        return String.format("level-%03d", floor * 20);
    }

    private static Level load(String id) throws IOException {
        return Level.parse(Files.readString(LEVELS.resolve(id + ".json")));
    }

    private static String solution(String id) throws IOException {
        return Files.readString(LEVELS.resolve(id + ".solution.java"));
    }

    /** 그 층 개념의 자리(3층 = 0 … 10층 = 7). */
    private static int rank(int floor) {
        return floor - 3;
    }

    /** 소스에서 이 개념이 쓰인 것으로 읽히나. 이벤트 메서드는 소스에 이벤트 메서드가 있으면 쓰인 것으로 센다(엔진은 불린 턴 수로 가린다). */
    static boolean uses(String concept, String source) {
        Set<Integer> every = new HashSet<>();
        int lines = source.split("\n", -1).length;
        for (int i = 1; i <= lines; i++) every.add(i);
        boolean handlers = source.contains("onBlocked") || source.contains("onEnemySeen") || source.contains("onTreasure");
        return ConceptUse.used(concept, source, every, every, handlers ? 1 : 0);
    }

    /** 이 층 개념보다 뒤 개념 가운데 소스가 쓰는 것들. */
    static List<String> laterConceptsUsed(int floor, String source) {
        List<String> out = new ArrayList<>();
        for (int k = rank(floor) + 1; k < ConceptUse.IDS.size(); k++) if (uses(ConceptUse.IDS.get(k), source)) out.add(ConceptUse.IDS.get(k));
        return out;
    }

    /** 이 층까지 배운 개념 가운데 소스가 쓰는 것들(표용). */
    static List<String> learnedConceptsUsed(int floor, String source) {
        List<String> out = new ArrayList<>();
        for (int k = 0; k <= rank(floor); k++) if (uses(ConceptUse.IDS.get(k), source)) out.add(ConceptUse.nameOf(ConceptUse.IDS.get(k)));
        return out;
    }

    @Test
    void everyBossConceptMatchesItsFloor() throws IOException {
        for (int floor = 3; floor <= 10; floor++) {
            assertEquals(ConceptUse.IDS.get(rank(floor)), load(id(floor)).bossConcept, id(floor) + " 의 보스 개념이 층별 표와 다르다");
        }
    }

    @Test
    void floorModelAnswersUseNoConceptFromALaterFloor() throws IOException {
        for (int floor = 3; floor <= 10; floor++) {
            List<String> later = laterConceptsUsed(floor, solution(id(floor)));
            assertTrue(later.isEmpty(), id(floor) + " 모범 답이 " + floor + "층 뒤의 개념을 쓴다: " + later);
        }
    }

    /** 옛 동작 확인: 모범 답에 뒤 층 개념을 하나 넣으면 이 검사가 잡는다. */
    @Test
    void detectsALaterConceptInAModelAnswer() throws IOException {
        String s5 = solution(id(5));
        assertFalse(laterConceptsUsed(5, s5).contains("array"));
        String withArray = s5.replaceFirst("(public void run\\(\\) \\{\n)", "$1        int[] xs = {1};\n        hero.step(xs[0]);\n");
        assertTrue(laterConceptsUsed(5, withArray).contains("array"), "5층 답에 배열을 쓰면 빨강이어야 한다");
        String s4 = solution(id(4));
        String withMethod = s4.replaceFirst("(public void run\\(\\) \\{\n)", "$1        go();\n").replaceFirst("(@Override\n)", "    void go() {\n        hero.step();\n    }\n\n$1");
        assertTrue(laterConceptsUsed(4, withMethod).contains("method"), "4층 답에 내 메서드를 쓰면 빨강이어야 한다");
        String s6 = solution(id(6));
        String withEvent = s6.replaceFirst("(@Override\n    public void run)", "    @Override\n    public void onBlocked() {\n        hero.turnRight();\n    }\n\n$1");
        assertTrue(laterConceptsUsed(6, withEvent).contains("event"), "6층 답에 이벤트 메서드를 쓰면 빨강이어야 한다");
    }

    /** 보스마다 기본 판과 변형 판을 판별로 돌려 각각 탈출을 단언한다(시험 이름에 판 이름). 마지막에 표를 쓴다. */
    @TestFactory
    Stream<DynamicTest> modelAnswerEscapesEveryWorldOfEveryBoss() throws Exception {
        List<DynamicTest> tests = new ArrayList<>();
        StringBuilder table = new StringBuilder("| 보스 | 쓴 개념 | 판 수 | 통과 |\n|---|---|---|---|\n");
        for (int floor = 3; floor <= 10; floor++) {
            String levelId = id(floor);
            Level boss = load(levelId);
            String source = solution(levelId);
            List<Level> worlds = new ArrayList<>();
            worlds.add(boss);
            worlds.addAll(boss.variants);
            assertTrue(!boss.variants.isEmpty(), levelId + ": 보스방에 변형 판이 없다");
            int passed = 0;
            for (Level w : worlds) {
                String name = w == boss ? BASE_WORLD : w.variantName;
                // 변형 판은 보스 규칙을 이어받지 않으므로 그 판만 따로 돌려 출구에 닿았는지 본다. 기본 판은 보스 전체 판정(모든 판 탈출 + 개념)을 받는다.
                Trace t = Simulation.run(w, JavaSource.factory(source), source);
                boolean ok = t.end == Trace.End.ESCAPED
                        && (w != boss || (t.missedEscapeWorlds.isEmpty() && t.star(Trace.Star.ESCAPE) == Trace.StarState.EARNED));
                if (ok) passed++;
                tests.add(DynamicTest.dynamicTest(levelId + " · " + name + " 에서 모범 답이 탈출한다", () -> {
                    assertEquals(Trace.End.ESCAPED, t.end, levelId + " · " + name + ": " + t.message);
                    if (w == boss) {
                        assertTrue(t.missedEscapeWorlds.isEmpty(), levelId + ": 놓친 판 " + t.missedEscapeWorlds);
                        assertEquals(Trace.StarState.EARNED, t.star(Trace.Star.ESCAPE), levelId + ": " + t.starReason(Trace.Star.ESCAPE));
                    }
                }));
            }
            table.append("| ").append(floor).append("-20 | ").append(String.join("·", learnedConceptsUsed(floor, source)))
                    .append(" | ").append(worlds.size()).append(" | ").append(passed).append("/").append(worlds.size()).append(" |\n");
        }
        Path out = Path.of("build", "boss-answer-scope.md");
        Files.createDirectories(out.getParent());
        Files.writeString(out, table.toString());
        System.out.println(table);
        return tests.stream();
    }
}
