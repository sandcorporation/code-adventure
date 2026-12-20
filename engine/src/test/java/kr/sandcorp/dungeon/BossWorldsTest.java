package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.function.Consumer;
import org.junit.jupiter.api.Test;

/** 보스방(`"boss": true`): 변형 판 전부에서 출구에 닿아야 탈출 별이다. 일반 단계는 변형 판에서 보물만 본다. */
class BossWorldsTest {
    // 기본 판: 오른쪽으로 세 칸 걸으면 보물 T 를 지나 출구 E. 변형은 복도가 길다.
    private static final String BASE_MAP = "\"map\":[\"######\",\"#S.TE#\",\"######\"]";
    private static final String VARIANTS = "\"variants\":[{\"name\":\"긴 복도\",\"map\":[\"#########\",\"#S...T.E#\",\"#########\"]},"
            + "{\"name\":\"더 긴 복도\",\"map\":[\"##########\",\"#S....T.E#\",\"##########\"]}]";

    private static String level(boolean boss) {
        return "{\"id\":\"t\"," + BASE_MAP + ",\"turnLimit\":30,\"stars\":{\"escape\":true,\"treasure\":true,\"code\":null},"
                + (boss ? "\"boss\":true,\"bossConcept\":\"while\"," : "") + VARIANTS + "}";
    }

    private static Trace run(String level, Consumer<Hero> body) {
        return Simulation.run(Level.parse(level), () -> new Adventure() {
            @Override
            public void run() {
                body.accept(hero);
            }
        }, null);
    }

    /** 기본 판 길이만 외운 코드: 세 걸음. */
    private static void memorized(Hero h) {
        for (int i = 0; i < 3; i++) h.step();
    }

    /** 복도 길이를 몰라도 모든 판에서 출구에 닿는 코드. */
    private static void walkToTheEnd(Hero h) {
        while (h.canStep()) h.step();
    }

    @Test
    void bossEscapeStarNeedsEveryWorldEscaped() {
        Trace t = run(level(true), BossWorldsTest::memorized);
        assertEquals(Trace.End.ESCAPED, t.end, "기본 판은 탈출한다");
        assertEquals(Trace.StarState.MISSED, t.star(Trace.Star.ESCAPE), t.toJson());
        assertEquals(List.of("긴 복도", "더 긴 복도"), t.missedEscapeWorlds);
        assertEquals(List.of("긴 복도", "더 긴 복도"), t.missedWorlds, "탈출 못 한 판은 보물도 못 주웠다");
        assertEquals(2, t.worldRuns.size());
        assertTrue(t.starReason(Trace.Star.ESCAPE).contains("긴 복도·더 긴 복도"), t.starReason(Trace.Star.ESCAPE));
        assertTrue(t.toJson().contains("\"missedEscapeWorlds\":[\"긴 복도\",\"더 긴 복도\"]"), t.toJson());
    }

    @Test
    void bossEscapedEverywhereEarnsAllStars() {
        Trace t = run(level(true), BossWorldsTest::walkToTheEnd);
        assertEquals(Trace.StarState.EARNED, t.star(Trace.Star.ESCAPE), t.toJson());
        assertEquals(Trace.StarState.EARNED, t.star(Trace.Star.TREASURE), t.toJson());
        assertTrue(t.missedEscapeWorlds.isEmpty());
        assertTrue(t.missedWorlds.isEmpty());
        assertFalse(t.toJson().contains("missedEscapeWorlds"), "놓친 판이 없으면 칸 자체가 없다");
    }

    @Test
    void escapeWithoutTreasureInAVariantKeepsTheEscapeStar() {
        // 끝까지 걷되 보물 칸을 지나치는 판이 없게 지도를 바꾼 변형: 보물을 못 주워도 출구에 닿았으면 탈출 별은 받는다
        String json = "{\"id\":\"t\"," + BASE_MAP + ",\"turnLimit\":30,\"stars\":{\"escape\":true,\"treasure\":true,\"code\":null},\"boss\":true,\"bossConcept\":\"while\","
                + "\"variants\":[{\"name\":\"곁에 있는 보물\",\"map\":[\"#####\",\"#S.E#\",\"##T##\",\"#####\"]}]}";
        Trace t = run(json, BossWorldsTest::walkToTheEnd);
        assertEquals(Trace.StarState.EARNED, t.star(Trace.Star.ESCAPE), t.toJson());
        assertEquals(Trace.StarState.MISSED, t.star(Trace.Star.TREASURE), t.toJson());
        assertTrue(t.missedEscapeWorlds.isEmpty());
        assertEquals(List.of("곁에 있는 보물"), t.missedWorlds);
    }

    @Test
    void ordinaryLevelStillJudgesEscapeOnTheBaseWorldOnly() {
        Trace t = run(level(false), BossWorldsTest::memorized);
        assertEquals(Trace.StarState.EARNED, t.star(Trace.Star.ESCAPE), t.toJson());
        assertTrue(t.missedEscapeWorlds.isEmpty());
        assertEquals(List.of("긴 복도", "더 긴 복도"), t.missedWorlds);
    }

    @Test
    void bossThatFailsTheBaseWorldDoesNotRunTheVariants() {
        Trace t = run(level(true), h -> h.step());
        assertEquals(Trace.StarState.MISSED, t.star(Trace.Star.ESCAPE));
        assertTrue(t.missedEscapeWorlds.isEmpty());
        assertTrue(t.worldRuns.isEmpty());
    }

    @Test
    void bossNeedsVariantsAndOnlyTrue() {
        String noVariants = "{\"id\":\"t\"," + BASE_MAP + ",\"turnLimit\":30,\"stars\":{\"escape\":true,\"treasure\":true,\"code\":null},\"boss\":true,\"bossConcept\":\"while\"}";
        assertThrows(IllegalArgumentException.class, () -> Level.parse(noVariants));
        assertThrows(IllegalArgumentException.class, () -> Level.parse(level(true).replace("\"boss\":true", "\"boss\":false")));
        assertThrows(IllegalArgumentException.class, () -> Level.parse(level(true).replace("\"bossConcept\":\"while\",", "")), "보스방에는 층 개념이 있어야 한다");
        assertThrows(IllegalArgumentException.class, () -> Level.parse(level(true).replace("\"while\"", "\"for\"")), "모르는 층 개념");
        assertThrows(IllegalArgumentException.class, () -> Level.parse(level(false).replace("\"stars\"", "\"bossConcept\":\"while\",\"stars\"")), "보스방이 아니면 층 개념을 두지 않는다");
        assertTrue(Level.parse(level(true)).boss);
        assertFalse(Level.parse(level(true)).variants.get(0).boss, "변형 판은 보스방 표시를 물려받지 않는다");
        assertFalse(Level.parse(level(false)).boss);
    }
}
