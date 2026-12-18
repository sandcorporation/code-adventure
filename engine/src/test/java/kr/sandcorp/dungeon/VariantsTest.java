package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Consumer;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;

/** 세계 변형(길이·보물 위치를 바꾼 판): 같은 코드를 모든 판에서 돌려 보물 별을 정한다. */
class VariantsTest {
    // 기본 판: 오른쪽으로 두 칸 걸으면 보물 T, 한 칸 더 가면 출구 E.
    private static final String BASE_MAP = "\"map\":[\"######\",\"#S.TE#\",\"######\"]";

    private static String level(String variants) {
        return "{\"id\":\"t\"," + BASE_MAP + ",\"turnLimit\":20,\"stars\":{\"escape\":true,\"treasure\":true,\"code\":null}"
                + (variants == null ? "" : ",\"variants\":" + variants) + "}";
    }

    /** 보물이 먼 두 판: 보물 칸이 시작에서 4칸·5칸 앞(출구는 그 뒤). 기본 판에서 세 칸 걷고 끝내는 코드는 둘 다 놓친다. */
    private static final String FAR = "[{\"name\":\"긴 복도\",\"map\":[\"#########\",\"#S...T.E#\",\"#########\"]},"
            + "{\"name\":\"더 긴 복도\",\"map\":[\"##########\",\"#S....T.E#\",\"##########\"]}]";

    /** 보물이 한 칸 앞인 판과 먼 판. 세 칸 걷는 코드는 앞 판에서는 보물을 밟고 먼 판에서는 놓친다. */
    private static final String NEAR_AND_FAR = "[{\"name\":\"짧은 복도\",\"map\":[\"####\",\"#STE\",\"####\"]},"
            + "{\"name\":\"긴 복도\",\"map\":[\"#########\",\"#S...T.E#\",\"#########\"]}]";

    private static Trace run(String level, Supplier<Adventure> factory) {
        return Simulation.run(Level.parse(level), factory, null);
    }

    private static Adventure program(Consumer<Hero> body) {
        return new Adventure() {
            @Override
            public void run() {
                body.accept(hero);
            }
        };
    }

    private static Trace run(String level, Consumer<Hero> body, AtomicInteger made) {
        return run(level, () -> {
            made.incrementAndGet();
            return program(body);
        });
    }

    private static Trace run(String level, Consumer<Hero> body) {
        return run(level, body, new AtomicInteger());
    }

    private static void walk(Hero h, int n) {
        for (int i = 0; i < n; i++) h.step();
    }

    /** 보물을 밟을 때까지 걷고(onTreasure) 한 걸음 더: 판 길이를 몰라도 모든 판에서 보물을 줍는 코드. */
    private static final class Seeker extends Adventure {
        private boolean got;

        @Override
        public void onTreasure() {
            got = true;
        }

        @Override
        public void run() {
            while (!got) hero.step();
            hero.step();
        }
    }

    @Test
    void withoutVariantsTheTraceIsUnchanged() {
        Trace t = run(level(null), h -> walk(h, 3));
        assertEquals(Trace.StarState.EARNED, t.star(Trace.Star.TREASURE));
        assertTrue(t.missedWorlds.isEmpty());
        assertFalse(t.toJson().contains("missedWorlds"));
    }

    @Test
    void aCodeThatTakesTheTreasureInEveryWorldKeepsTheStar() {
        Trace t = run(level(FAR), Seeker::new);
        assertEquals(Trace.End.ESCAPED, t.end, t.message);
        assertEquals(Trace.StarState.EARNED, t.star(Trace.Star.TREASURE));
        assertTrue(t.missedWorlds.isEmpty());
        assertFalse(t.toJson().contains("missedWorlds"));
    }

    @Test
    void aFixedWalkMissesTheTreasureInTheOtherWorlds() {
        Trace t = run(level(FAR), h -> walk(h, 3)); // 기본 판에서는 보물을 밟고 출구
        assertEquals(Trace.End.ESCAPED, t.end);
        assertEquals(Trace.StarState.MISSED, t.star(Trace.Star.TREASURE));
        assertEquals(List.of("긴 복도", "더 긴 복도"), t.missedWorlds);
        assertEquals(Trace.StarState.EARNED, t.star(Trace.Star.ESCAPE)); // 탈출은 기본 판 기준
        assertTrue(t.starReason(Trace.Star.TREASURE).contains("긴 복도·더 긴 복도"), t.starReason(Trace.Star.TREASURE));
        assertTrue(t.toJson().contains("\"missedWorlds\":[\"긴 복도\",\"더 긴 복도\"]"), t.toJson());
        assertEquals(3, t.turns.size()); // 화면에 보이는 Trace 는 기본 판의 것
    }

    @Test
    void onlyTheMissedWorldsAreNamed() {
        Trace t = run(level(NEAR_AND_FAR), h -> walk(h, 3));
        assertEquals(List.of("긴 복도"), t.missedWorlds);
        assertEquals(Trace.StarState.MISSED, t.star(Trace.Star.TREASURE));
    }

    @Test
    void aVariantNeedsOnlyTheTreasureNotTheExit() {
        // 변형 판에서 코드가 출구 전에 끝나도 보물을 주웠으면 놓친 판이 아니다. 탈출은 기본 판 기준.
        String lvl = level("[{\"name\":\"먼 출구\",\"map\":[\"########\",\"#S.T..E#\",\"########\"]}]");
        Trace t = run(lvl, h -> walk(h, 3));
        assertEquals(Trace.StarState.EARNED, t.star(Trace.Star.TREASURE), t.toJson());
        assertEquals(Trace.End.ESCAPED, t.end);
    }

    @Test
    void variantsAreNotRunWhenTheBaseWorldAlreadyMissedTheTreasure() {
        AtomicInteger made = new AtomicInteger();
        Trace t = run(level(FAR), h -> h.step(), made); // 기본 판에서 출구에 못 닿는다
        assertEquals(Trace.StarState.MISSED, t.star(Trace.Star.TREASURE));
        assertTrue(t.missedWorlds.isEmpty());
        assertEquals(1, made.get());
        assertEquals("보물을 밟고 출구에 닿으면 ⭐ 하나 더", t.starReason(Trace.Star.TREASURE));
    }

    @Test
    void everyWorldGetsAFreshStudentInstance() {
        AtomicInteger made = new AtomicInteger();
        run(level(FAR), h -> walk(h, 3), made);
        assertEquals(3, made.get());
    }

    @Test
    void anExceptionInAVariantMissesThatWorld() {
        AtomicInteger n = new AtomicInteger();
        Trace t = run(level(FAR), () -> program(h -> {
            if (n.getAndIncrement() > 0) throw new IllegalStateException("판이 달라서");
            walk(h, 3);
        }));
        assertEquals(Trace.End.ESCAPED, t.end);
        assertEquals(List.of("긴 복도", "더 긴 복도"), t.missedWorlds);
    }

    @Test
    void variantOverridesOnlyTheNamedFields() {
        Level l = Level.parse(level("[{\"name\":\"좁은 판\",\"map\":[\"####\",\"#STE\",\"####\"],\"turnLimit\":3}]"));
        Level v = l.variants.get(0);
        assertEquals("좁은 판", v.variantName);
        assertEquals(3, v.turnLimit);
        assertEquals(l.api, v.api);
        assertEquals(l.sight, v.sight);
        assertEquals(new Pos(2, 1), v.treasure);
        assertTrue(v.variants.isEmpty());
        assertEquals(null, l.variantName);
    }

    @Test
    void badVariantsAreRejected() {
        assertThrows(IllegalArgumentException.class, () -> Level.parse(level("[{\"name\":\"보물 없음\",\"map\":[\"####\",\"#S.E\",\"####\"]}]")));
        assertThrows(IllegalArgumentException.class, () -> Level.parse(level("[{\"map\":[\"####\",\"#STE\",\"####\"]}]")));
        assertThrows(IllegalArgumentException.class,
                () -> Level.parse(level("[{\"name\":\"가\",\"map\":[\"####\",\"#STE\",\"####\"]},{\"name\":\"가\",\"map\":[\"####\",\"#STE\",\"####\"]}]")));
        assertThrows(IllegalArgumentException.class,
                () -> Level.parse(level("[{\"name\":\"가\",\"map\":[\"####\",\"#STE\",\"####\"],\"stars\":{}}]")));
        // 기본 판에 보물이 없으면 변형을 둘 수 없다
        assertThrows(IllegalArgumentException.class, () -> Level.parse(
                "{\"id\":\"t\",\"map\":[\"####\",\"#S.E\",\"####\"],\"variants\":[{\"name\":\"가\",\"map\":[\"####\",\"#STE\",\"####\"]}]}"));
    }
}
