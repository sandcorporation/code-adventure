package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.function.Supplier;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

/**
 * 「정답을 읽지 않고 기본 판의 값을 상수로 쓰는」 풀이가 변형 판을 통과하지 못한다.
 * 모범 답안에서 읽는 줄({@code hero.answer(식)}·{@code hero.getShout()})만 기본 판의 값으로 바꾼 풀이를 돌려,
 * 값이 다른 변형 판이 정확히 놓친 판으로 나오는지 본다.
 */
class ConstantAnswerTest {
    private static final Path LEVELS = Path.of(System.getProperty("levels.dir"));

    private static Level load(String id) throws IOException {
        return Level.parse(Files.readString(LEVELS.resolve(id + ".json")));
    }

    private static Trace runSource(Level level, String source) throws Exception {
        Supplier<Adventure> factory = JavaSource.factory(source);
        return Simulation.run(level, factory, source);
    }

    static Stream<String> askLevels() throws IOException {
        return LevelsTest.levelIds().filter(id -> {
            try {
                Level l = load(id);
                return l.ask != null && !l.variants.isEmpty();
            } catch (IOException e) {
                throw new java.io.UncheckedIOException(e);
            }
        });
    }

    static Stream<String> shoutLevels() throws IOException {
        return LevelsTest.levelIds().filter(id -> {
            try {
                Level l = load(id);
                return l.shout != null && !l.variants.isEmpty();
            } catch (IOException e) {
                throw new java.io.UncheckedIOException(e);
            }
        });
    }

    @Test
    void sweepCoversTheQuestionLevelsOfFloorSeven() throws IOException {
        List<String> ids = askLevels().toList();
        assertTrue(ids.size() >= 19, "물음이 있는 변형 단계가 " + ids.size() + "개뿐이다: " + ids);
        assertTrue(ids.contains("level-121") && ids.contains("level-139"), ids.toString());
    }

    @ParameterizedTest(name = "{0} 물음의 답을 기본 판 값으로 못 박으면 값이 다른 판을 놓친다")
    @MethodSource("askLevels")
    void constantAnswerMissesTheWorldsWithAnotherAnswer(String id) throws Exception {
        Level base = load(id);
        String solution = Files.readString(LEVELS.resolve(id + ".solution.java"));
        String constant = solution.replaceAll("hero\\.answer\\(.*\\);", "hero.answer(" + base.ask.answer() + ");");
        assertFalse(constant.equals(solution), id + ": 모범 답안에 hero.answer(...) 줄이 없다");

        List<String> expected = base.variants.stream()
                .filter(v -> v.ask.answer() != base.ask.answer())
                .map(v -> v.variantName).toList();
        // 모든 판의 답이 같으면 상수로 답해도 3별이다 — 빈 기대를 그냥 넘기지 않고 단계를 고치게 한다.
        assertFalse(expected.isEmpty(), id + ": 변형 판의 답이 모두 기본 판(" + base.ask.answer() + ")과 같아 상수로 답해도 3별이다");
        Trace t = runSource(base, constant);
        assertEquals(expected, t.missedWorlds, id + ": 상수로 답했는데 놓친 판이 다르다 " + t.toJson());
        assertEquals(Trace.StarState.MISSED, t.star(Trace.Star.TREASURE), id + ": 상수 답이 보물 별을 받았다");
        assertTrue(t.earnedStars() <= 2, id + ": 상수 답이 " + t.earnedStars() + "별");
        // 결과 문구도 지금 판정(보물을 줍고 출구에 닿아야 그 판을 깬다)과 맞는다
        String reason = t.starReasons[Trace.Star.TREASURE.ordinal()];
        assertTrue(reason.contains("출구에 닿") && reason.endsWith("모든 판에서 보물을 줍고 출구에 닿으면 ⭐ 하나 더"), id + ": 결과 문구가 판정과 다르다: " + reason);
    }

    @ParameterizedTest(name = "{0} 외친 수를 기본 판 값으로 못 박으면 값이 다른 판을 놓친다")
    @MethodSource("shoutLevels")
    void constantShoutMissesTheWorldsWithAnotherShout(String id) throws Exception {
        Level base = load(id);
        String solution = Files.readString(LEVELS.resolve(id + ".solution.java"));
        String constant = solution.replace("hero.getShout()", String.valueOf(base.shout));
        assertFalse(constant.equals(solution), id + ": 모범 답안에 hero.getShout() 이 없다");

        // 작은 외침의 판은 긴 걸음이 벽에 막혀도 보물·출구에 닿을 수 있다 — 큰 외침의 판은 반드시 놓치고, 같은 값의 판은 놓치지 않는다.
        List<String> larger = base.variants.stream().filter(v -> v.shout > base.shout).map(v -> v.variantName).toList();
        List<String> other = base.variants.stream().filter(v -> !v.shout.equals(base.shout)).map(v -> v.variantName).toList();
        Trace t = runSource(base, constant);
        assertTrue(t.missedWorlds.containsAll(larger), id + ": 외침이 큰 판을 놓치지 않았다 " + t.toJson());
        assertTrue(other.containsAll(t.missedWorlds), id + ": 외침이 같은 판을 놓쳤다 " + t.toJson());
        assertEquals(Trace.StarState.MISSED, t.star(Trace.Star.TREASURE), id + ": 상수 외침이 보물 별을 받았다");
    }
}
