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
        Adventure student = JavaSource.load(Files.readString(LEVELS.resolve(id + "." + kind + ".java")));
        return Simulation.run(level, student);
    }

    @ParameterizedTest(name = "{0} 모범 답안은 3별")
    @MethodSource("levelIds")
    void solutionGetsAllStars(String id) throws Exception {
        Trace t = run(id, "solution");
        assertEquals(Trace.End.ESCAPED, t.end, t.message);
        assertEquals(Trace.StarState.EARNED, t.star(Trace.Star.ESCAPE));
        // 판정 규칙이 아직 없는 별(PENDING)은 자리만 있다. 놓친 별(MISSED)이 없어야 3별이다.
        assertEquals(0, t.missedStars(), t.toJson());
    }

    @ParameterizedTest(name = "{0} 순진한 풀이는 2별 이하")
    @MethodSource("levelIds")
    void naiveGetsTwoStarsOrFewer(String id) throws Exception {
        Trace t = run(id, "naive");
        assertTrue(t.earnedStars() <= 2, "순진한 풀이가 " + t.earnedStars() + "별: " + t.toJson());
    }
}
