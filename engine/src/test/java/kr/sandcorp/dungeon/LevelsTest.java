package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.stream.Stream;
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

    private static Trace run(String id, String kind) throws Exception {
        Level level = Level.parse(Files.readString(LEVELS.resolve(id + ".json")));
        assertEquals(id, level.id, "파일 이름과 id 가 다르다");
        String source = Files.readString(LEVELS.resolve(id + "." + kind + ".java"));
        return Simulation.run(level, JavaSource.load(source), source);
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
}
