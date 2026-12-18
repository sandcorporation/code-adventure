package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Map;
import org.junit.jupiter.api.Test;

/** 순진한 풀이 기대 비교가 빠진 기대·어긋난 별·어긋난 판을 실제로 잡는지. */
class NaiveExpectTest {
    private static Trace trace(Trace.StarState escape, Trace.StarState treasure, Trace.StarState code, String... worlds) {
        Trace t = new Trace("level-000");
        t.stars[0] = escape;
        t.stars[1] = treasure;
        t.stars[2] = code;
        t.missedWorlds.addAll(java.util.List.of(worlds));
        return t;
    }

    private static Map<?, ?> level(String expect) {
        return (Map<?, ?>) Json.parse("{\"id\":\"level-000\"" + (expect == null ? "" : ",\"naiveExpect\":" + expect) + "}");
    }

    private static final Trace.StarState E = Trace.StarState.EARNED, M = Trace.StarState.MISSED;

    @Test
    void sameIsClean() {
        Trace t = trace(E, M, M, "긴 판");
        assertEquals(java.util.List.of(), NaiveExpect.problems(
                level("{\"earns\":[\"escape\"],\"misses\":[\"treasure\",\"code\"],\"missedWorlds\":[\"긴 판\"],\"missedKeys\":[]}"), t));
    }

    @Test
    void missingExpectationFails() {
        assertTrue(NaiveExpect.problems(level(null), trace(E, E, M)).get(0).contains("naiveExpect 가 없다"));
        assertTrue(!NaiveExpect.problems(level("{\"earns\":[\"escape\"],\"misses\":[]}"), trace(E, E, M)).isEmpty(), "missedWorlds 가 빠진 기대");
    }

    @Test
    void wrongStarFails() {
        // 보물 별을 받아야 하는 풀이가 탈출 별을 놓친 경우
        var p = NaiveExpect.problems(level("{\"earns\":[\"escape\",\"treasure\"],\"misses\":[\"code\"],\"missedWorlds\":[],\"missedKeys\":[]}"), trace(M, M, M));
        assertEquals(2, p.size(), p.toString());
        assertTrue(p.get(0).contains("escape"), p.toString());
        assertTrue(p.get(1).contains("treasure"), p.toString());
    }

    @Test
    void wrongWorldsFail() {
        String exp = "{\"earns\":[\"escape\"],\"misses\":[\"treasure\",\"code\"],\"missedWorlds\":[\"긴 판\"],\"missedKeys\":[]}";
        assertTrue(!NaiveExpect.problems(level(exp), trace(E, M, M, "짧은 판")).isEmpty());
        assertTrue(!NaiveExpect.problems(level(exp), trace(E, M, M)).isEmpty());
    }

    @Test
    void unlistedStarMustBePending() {
        // 코드 별이 기대에 없으면 판정 규칙이 없는 자리(pending)여야 한다
        var p = NaiveExpect.problems(level("{\"earns\":[\"escape\"],\"misses\":[\"treasure\"],\"missedWorlds\":[],\"missedKeys\":[]}"), trace(E, M, M));
        assertEquals(1, p.size(), p.toString());
    }

    @Test
    void missedKeysAreCompared() {
        String exp = "{\"earns\":[],\"misses\":[\"escape\"],\"missedWorlds\":[],\"missedKeys\":[2,1]}";
        Trace same = trace(M, Trace.StarState.PENDING, Trace.StarState.PENDING);
        same.missedKeys.addAll(java.util.List.of(2, 1));
        assertEquals(java.util.List.of(), NaiveExpect.problems(level(exp), same));
        Trace fewer = trace(M, Trace.StarState.PENDING, Trace.StarState.PENDING);
        fewer.missedKeys.add(2);
        assertTrue(NaiveExpect.problems(level(exp), fewer).get(0).contains("열쇠"));
        assertTrue(!NaiveExpect.problems(level("{\"earns\":[],\"misses\":[\"escape\"],\"missedWorlds\":[]}"), same).isEmpty(), "missedKeys 가 빠진 기대");
    }
}
