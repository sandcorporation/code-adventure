package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;

/**
 * 틀린 답·주문을 한 턴씩 써 가며 무작정 대입하는 풀이는 보스방 출구 별을 못 받는다(턴 한도가 빠듯해서 어느 판에선가 걸린다).
 * 풀이 글은 {@code src/test/resources/brute/level-NNN.<이름>.java}.
 */
class BruteForceTest {
    private static final Path LEVELS = Path.of(System.getProperty("levels.dir"));

    private static Trace run(String id, String brute) throws Exception {
        Level level = Level.parse(Files.readString(LEVELS.resolve(id + ".json")));
        String source;
        try (var in = BruteForceTest.class.getResourceAsStream("/brute/" + brute)) {
            source = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
        return Simulation.run(level, JavaSource.factory(source), source);
    }

    private static void assertNoEscapeStar(String id, String brute) throws Exception {
        Trace t = run(id, brute);
        assertNotEquals(Trace.StarState.EARNED, t.star(Trace.Star.ESCAPE), id + " 에서 " + brute + " 가 출구 별을 받는다: " + t.toJson());
        assertEquals(Trace.StarState.MISSED, t.star(Trace.Star.ESCAPE));
    }

    @Test
    void sevenFloorBossRejectsCountingAnswersUpFromZero() throws Exception {
        assertNoEscapeStar("level-140", "level-140.linear.java");
    }

    @Test
    void tenFloorBossRejectsCastingEverySpellInTheBook() throws Exception {
        assertNoEscapeStar("level-200", "level-200.cast-all.java");
    }
}
