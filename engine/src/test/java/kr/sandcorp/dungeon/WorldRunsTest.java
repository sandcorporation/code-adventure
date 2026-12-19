package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;

/** 놓친 판 보기(#156): 보물을 놓친 변형 판마다 그 판에서 돌린 기록(initial·turns·end)이 Trace 에 실린다. */
class WorldRunsTest {
    private static final Path LEVELS = Path.of(System.getProperty("levels.dir"));

    // 4-8: 길을 따라 걷기만 하는 코드. 기본 판과 「복도가 늘어난 판」은 지나지만 「첫 복도가 긴 판」의 함정에 걸린다.
    private static final String WALK = """
            import kr.sandcorp.dungeon.*;
            public class Walk extends Adventure {
                @Override
                public void run() {
                    while (hero.canStep()) { hero.step(); }
                    hero.turnRight();
                    while (hero.canStep()) { hero.step(); }
                }
            }
            """;

    private static Trace run(String id, String source) throws Exception {
        Level level = Level.parse(Files.readString(LEVELS.resolve(id + ".json")));
        return Simulation.run(level, JavaSource.factory(source), source);
    }

    @Test
    void missedWorldCarriesItsOwnRun() throws Exception {
        Trace t = run("level-068", WALK);
        assertEquals(List.of("첫 복도가 긴 판"), t.missedWorlds);
        assertEquals(1, t.worldRuns.size());
        Trace.WorldRun w = t.worldRuns.get(0);
        assertEquals("첫 복도가 긴 판", w.name());
        // 그 판에서 모험가는 (8,1) 의 함정에 걸려 끝났다 — 기본 판 기록(함정 (9,1))과 다른 판이다
        assertEquals(Trace.End.FAILED, w.trace().end);
        Trace.Turn last = w.trace().turns.get(w.trace().turns.size() - 1);
        assertEquals(new Pos(8, 1), last.heroPos());
        assertTrue(last.changes().stream().anyMatch(c -> "collision".equals(c.type())));
    }

    @Test
    void jsonHasWorldRunsWithInitialTurnsAndEnd() throws Exception {
        String json = run("level-068", WALK).toJson();
        assertTrue(json.contains("\"worldRuns\":[{\"name\":\"첫 복도가 긴 판\",\"initial\":{"), json);
        assertTrue(json.contains("\"end\":{\"reason\":\"failed\""), json);
        // 놓치지 않은 판은 싣지 않는다
        assertFalse(json.contains("복도가 늘어난 판\",\"initial\""), json);
    }

    @Test
    void noMissedWorldMeansNoWorldRuns() throws Exception {
        String solution = Files.readString(LEVELS.resolve("level-068.solution.java"));
        Trace t = run("level-068", solution);
        assertTrue(t.worldRuns.isEmpty());
        assertFalse(t.toJson().contains("worldRuns"));
    }
}
