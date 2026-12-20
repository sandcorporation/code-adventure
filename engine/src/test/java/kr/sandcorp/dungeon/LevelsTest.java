package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

/** levels/ 의 level-NNN.json 마다 모범 답안·순진한 풀이를 돌린다. 단계 파일을 더하면 시험이 저절로 는다. */
class LevelsTest {
    private static final Path LEVELS = Path.of(System.getProperty("levels.dir"));

    static Stream<String> levelIds() throws IOException {
        try (Stream<Path> files = Files.list(LEVELS)) {
            List<String> ids = files.map(p -> p.getFileName().toString())
                    .filter(n -> n.matches("level-\\d{3}\\.json"))
                    .map(n -> n.substring(0, n.length() - ".json".length()))
                    .sorted()
                    .toList();
            assertTrue(!ids.isEmpty(), "levels/ 에 단계가 하나도 없다");
            return ids.stream();
        }
    }

    /** 층(챕터) 수와 한 층의 단계 수. 같은 가정이 화면 규칙·서버 UnlockRules·곡선 시험에 걸려 있어 한 곳만 바꾸면 안 된다(docs/level-format.md). */
    private static final int CHAPTERS = 10;
    private static final int LEVELS_PER_CHAPTER = 20;

    /** 허락된 단계 번호: 1..200(층 c 는 20(c-1)+1..20c), 숨은 던전 층마다 하나 900+c. */
    private static boolean knownLevelNumber(int n) {
        return (n >= 1 && n <= CHAPTERS * LEVELS_PER_CHAPTER) || (n > 900 && n <= 900 + CHAPTERS);
    }

    @Test
    void levelFilesBelongToAFloorOrHiddenDungeon() throws IOException {
        List<String> stray = new java.util.ArrayList<>();
        java.util.Set<Integer> found = new java.util.TreeSet<>();
        try (Stream<Path> files = Files.list(LEVELS)) {
            for (String name : files.map(p -> p.getFileName().toString()).sorted().toList()) {
                java.util.regex.Matcher m = java.util.regex.Pattern.compile("^level-(\\d+)\\.(json|solution\\.java|naive\\.java)$").matcher(name);
                if (!m.matches()) {
                    if (name.startsWith("level-")) stray.add(name + " (이름 꼴이 단계 파일이 아니다)");
                    continue;
                }
                int n = Integer.parseInt(m.group(1));
                if (m.group(1).length() != 3 || !knownLevelNumber(n)) stray.add(name + " (층 1–" + CHAPTERS + " 의 단계 1–" + CHAPTERS * LEVELS_PER_CHAPTER + " 도 숨은 던전 901–" + (900 + CHAPTERS) + " 도 아니다)");
                else if (m.group(2).equals("json")) found.add(n);
            }
        }
        assertTrue(stray.isEmpty(), "층·숨은 던전에 속하지 않는 단계 파일이 있다 — 단계를 더하는 길은 없다(docs/level-format.md): " + stray);
        List<Integer> missing = new java.util.ArrayList<>();
        for (int n = 1; n <= CHAPTERS * LEVELS_PER_CHAPTER; n++) if (!found.contains(n)) missing.add(n);
        for (int c = 1; c <= CHAPTERS; c++) if (!found.contains(900 + c)) missing.add(900 + c);
        assertTrue(missing.isEmpty(), "있어야 할 단계 파일이 없다: " + missing);
    }

    private static Trace run(String id, String kind) throws Exception {
        Level level = Level.parse(Files.readString(LEVELS.resolve(id + ".json")));
        assertEquals(id, level.id, "파일 이름과 id 가 다르다");
        String source = Files.readString(LEVELS.resolve(id + "." + kind + ".java"));
        return Simulation.run(level, JavaSource.factory(source), source);
    }

    @ParameterizedTest(name = "{0} 열린 API 는 표가 허락한 것만")
    @MethodSource("levelIds")
    void apiListMatchesTheTable(String id) throws Exception {
        Level level = Level.parse(Files.readString(LEVELS.resolve(id + ".json")));
        assertTrue(!level.api.isEmpty(), id + ": api 목록이 비었다");
        int number = Integer.parseInt(id.substring("level-".length()));
        ApiTable table = ApiTable.load();
        for (String api : level.api) {
            assertTrue(table.has(api), id + ": api 에 표에 없는 이름 " + api);
            for (ApiTable.Entry e : table.byId(api)) {
                assertTrue(e.since() != null && e.since() <= number,
                        id + ": " + api + " 는 " + e.since() + "단계부터 열린다 — " + number + "단계에 못 연다");
            }
        }
    }

    @ParameterizedTest(name = "{0} 모범 답안·순진한 풀이는 열린 API·문법만 쓴다")
    @MethodSource("levelIds")
    void solutionsUseOnlyOpenApi(String id) throws Exception {
        Level level = Level.parse(Files.readString(LEVELS.resolve(id + ".json")));
        for (String kind : List.of("solution", "naive")) {
            List<ApiCheck.Violation> bad = ApiCheck.check(Files.readString(LEVELS.resolve(id + "." + kind + ".java")), level.api);
            assertTrue(bad.isEmpty(), id + "." + kind + ".java 가 열리지 않은 것을 쓴다: " + bad);
        }
    }

    @ParameterizedTest(name = "{0} 모범 답안은 3별")
    @MethodSource("levelIds")
    void solutionGetsAllStars(String id) throws Exception {
        Trace t = run(id, "solution");
        assertEquals(Trace.End.ESCAPED, t.end, t.message);
        assertEquals(Trace.StarState.EARNED, t.star(Trace.Star.ESCAPE));
        assertEquals(3, t.earnedStars(), t.toJson());
    }

    @ParameterizedTest(name = "{0} 순진한 풀이는 2별 이하이고 코드 별을 놓친다")
    @MethodSource("levelIds")
    void naiveGetsTwoStarsOrFewer(String id) throws Exception {
        Trace t = run(id, "naive");
        assertTrue(t.earnedStars() <= 2, "순진한 풀이가 " + t.earnedStars() + "별: " + t.toJson());
        assertEquals(Trace.StarState.MISSED, t.star(Trace.Star.CODE),
                "순진한 풀이가 놓친 별에 코드 별이 없다: " + t.toJson());
    }

    @ParameterizedTest(name = "{0} 순진한 풀이는 기대한 별만 받고 기대한 별·판을 놓친다")
    @MethodSource("levelIds")
    @SuppressWarnings("unchecked")
    void naiveMatchesExpectation(String id) throws Exception {
        Map<String, Object> level = (Map<String, Object>) Json.parse(Files.readString(LEVELS.resolve(id + ".json")));
        Trace t = run(id, "naive");
        List<String> problems = NaiveExpect.problems(level, t);
        assertTrue(problems.isEmpty(), id + " 순진한 풀이가 naiveExpect 와 다르다: " + problems + " " + t.toJson());
    }

    // ---- 세계 변형(docs/level-format.md 「세계 변형」) ----

    /** 변형은 챕터 3–10(41–200단계)만 둔다. 챕터 1–2 는 감지가 없어 모든 풀이가 정해진 행동 줄과 같으므로 변형 없이 보물을 주우면 보물 별이다. */
    private static final int FIRST_VARIANT_LEVEL = 41;
    private static final int LAST_VARIANT_LEVEL = 200;

    private static int number(String id) {
        return Integer.parseInt(id.substring("level-".length()));
    }

    private static boolean inVariantChapters(String id) {
        return number(id) >= FIRST_VARIANT_LEVEL && number(id) <= LAST_VARIANT_LEVEL;
    }

    private static boolean hasVariants(String id) throws IOException {
        return !Level.parse(Files.readString(LEVELS.resolve(id + ".json"))).variants.isEmpty();
    }

    static Stream<String> levelsWithVariants() throws IOException {
        return levelIds().filter(id -> {
            try {
                return hasVariants(id);
            } catch (IOException e) {
                throw new java.io.UncheckedIOException(e);
            }
        });
    }

    @ParameterizedTest(name = "{0} 변형은 챕터 3–10 단계에만")
    @MethodSource("levelsWithVariants")
    void variantsOnlyInChapters3To10(String id) {
        assertTrue(inVariantChapters(id), id + ": 변형은 " + FIRST_VARIANT_LEVEL + "–" + LAST_VARIANT_LEVEL + "단계(챕터 3–10)에만 둔다");
    }

    @ParameterizedTest(name = "{0} 변형: 모범 답안은 모든 판에서 보물, 순진한 풀이는 보물 별 MISSED")
    @MethodSource("levelsWithVariants")
    void solutionTakesTheTreasureInEveryWorldAndNaiveMissesSome(String id) throws Exception {
        Trace solution = run(id, "solution");
        assertEquals(Trace.StarState.EARNED, solution.star(Trace.Star.TREASURE), "모범 답안이 어느 판에서 보물을 놓친다: " + solution.missedWorlds + " " + solution.toJson());
        assertTrue(solution.missedWorlds.isEmpty(), id + ": 모범 답안이 놓친 판 " + solution.missedWorlds);
        Trace naive = run(id, "naive");
        assertEquals(Trace.StarState.MISSED, naive.star(Trace.Star.TREASURE), id + ": 순진한 풀이가 모든 판에서 보물을 줍는다 — 변형이 순진한 풀이를 못 깬다: " + naive.toJson());
        assertTrue(!naive.missedWorlds.isEmpty(), id + ": 순진한 풀이는 기본 판에서 보물을 줍고 변형 판에서 놓쳐야 한다(놓친 판 이름이 비었다): " + naive.toJson());
    }

    /** 보스방(층의 20번 자리): 챕터 3–10 에서만, 그리고 챕터 3–10 의 20번 자리는 모두 보스 규칙(`boss`)을 켠다. */
    @ParameterizedTest(name = "{0} 보스 표시는 챕터 3–10 의 20번 자리에만")
    @MethodSource("levelIds")
    void bossFlagIsOnExactlyTheBossRoomsOfChapters3To10(String id) throws Exception {
        boolean bossSlot = inVariantChapters(id) && number(id) % DifficultyCurve.LEVELS_PER_FLOOR == 0;
        assertEquals(bossSlot, Level.parse(Files.readString(LEVELS.resolve(id + ".json"))).boss, id + ": boss 표시는 챕터 3–10 의 20번 자리에만 둔다");
    }

    static Stream<String> bossLevels() throws IOException {
        return levelIds().filter(id -> inVariantChapters(id) && number(id) % DifficultyCurve.LEVELS_PER_FLOOR == 0);
    }

    @ParameterizedTest(name = "{0} 보스: 모범 답안은 모든 판에서 출구, 순진한 풀이는 어느 변형 판에서 출구를 놓친다")
    @MethodSource("bossLevels")
    void bossSolutionEscapesEveryWorldAndNaiveMissesEscapeInSome(String id) throws Exception {
        Trace solution = run(id, "solution");
        assertEquals(Trace.StarState.EARNED, solution.star(Trace.Star.ESCAPE), id + ": 모범 답안이 어느 판에서 출구에 못 닿는다: " + solution.toJson());
        assertTrue(solution.missedEscapeWorlds.isEmpty(), id + ": 모범 답안이 출구를 놓친 판 " + solution.missedEscapeWorlds);
        Trace naive = run(id, "naive");
        assertEquals(Trace.StarState.MISSED, naive.star(Trace.Star.ESCAPE), id + ": 순진한 풀이가 모든 판에서 출구에 닿는다 — 보스 변형이 순진한 풀이를 못 깬다: " + naive.toJson());
        assertTrue(!naive.missedEscapeWorlds.isEmpty(), id + ": 순진한 풀이는 출구를 놓친 변형 판 이름을 남겨야 한다: " + naive.toJson());
    }

    /** 변형이 아직 없는 챕터 3–10 단계는 위 시험을 건너뛴다. 건너뛴 수를 출력과 engine/build/levels-without-variants.txt 에 남긴다(변형을 채우는 뒤 티켓이 0 으로 줄인다). */
    @Test
    void reportLevelsWithoutVariantsInChapters3To10() throws Exception {
        List<String> without = new java.util.ArrayList<>();
        int total = 0;
        for (String id : levelIds().toList()) {
            if (!inVariantChapters(id)) continue;
            total++;
            if (!hasVariants(id)) without.add(id);
        }
        String report = "변형 없는 챕터 3–10 단계 " + without.size() + "/" + total + " 건너뜀 (변형 시험 " + (total - without.size()) + "개 단계)\n"
                + String.join("\n", without) + "\n";
        System.out.print(report.lines().findFirst().orElse("") + "\n");
        Path out = Path.of("build", "levels-without-variants.txt");
        Files.createDirectories(out.getParent());
        Files.writeString(out, report);
    }
}
