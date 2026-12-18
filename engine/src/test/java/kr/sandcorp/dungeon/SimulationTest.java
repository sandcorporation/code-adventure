package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;
import java.util.function.Consumer;
import org.junit.jupiter.api.Test;

class SimulationTest {
    private static final String LEVEL = """
            {"id":"t","map":["####","#S.E","####"],"heroDir":"E","turnLimit":5}""";

    private static Adventure program(Consumer<Hero> body) {
        return new Adventure() {
            @Override
            public void run() {
                body.accept(hero);
            }
        };
    }

    private static Trace run(String level, Consumer<Hero> body) {
        return Simulation.run(Level.parse(level), program(body));
    }

    @Test
    void walkingToTheExitEscapes() {
        Trace t = run(LEVEL, h -> {
            h.step();
            h.step();
        });
        assertEquals(Trace.End.ESCAPED, t.end);
        assertEquals(2, t.turns.size());
        assertEquals(new Pos(3, 1), t.turns.get(1).heroPos());
        assertEquals(Trace.StarState.EARNED, t.star(Trace.Star.ESCAPE));
    }

    @Test
    void bumpingIntoAWallUsesATurnAndStaysPut() {
        Trace t = run(LEVEL, h -> {
            h.turnLeft(); // N: 벽
            h.step();
        });
        Trace.Turn bump = t.turns.get(1);
        assertEquals(new Pos(1, 1), bump.heroPos());
        assertEquals("blocked", bump.changes().get(0).type());
        assertEquals(Trace.End.FAILED, t.end);
    }

    @Test
    void turningRotatesTheHero() {
        Trace t = run(LEVEL, h -> {
            h.turnRight();
            h.turnRight();
            h.turnRight();
            h.turnRight();
            h.turnLeft();
        });
        assertEquals(List.of(Dir.S, Dir.W, Dir.N, Dir.E, Dir.N),
                t.turns.stream().map(Trace.Turn::heroDir).toList());
    }

    @Test
    void exceedingTheTurnLimitIsATimeout() {
        Trace t = run(LEVEL, h -> {
            while (true) h.turnLeft();
        });
        assertEquals(Trace.End.TIMEOUT, t.end);
        assertEquals(5, t.turns.size());
        assertEquals(Trace.StarState.MISSED, t.star(Trace.Star.ESCAPE));
    }

    @Test
    void studentExceptionEndsWithException() {
        Trace t = run(LEVEL, h -> {
            h.step();
            throw new IllegalStateException("boom");
        });
        assertEquals(Trace.End.EXCEPTION, t.end);
        assertEquals("IllegalStateException: boom", t.message);
        assertEquals(1, t.turns.size());
    }

    @Test
    void studentCannotSwallowTheEndOfTheRun() {
        Trace t = run(LEVEL, h -> {
            try {
                h.step();
                h.step();
            } catch (Throwable ignored) {
                // 탈출 신호를 삼켜도
            }
            h.step();
        });
        assertEquals(Trace.End.ESCAPED, t.end);
        assertEquals(2, t.turns.size());
    }

    @Test
    void traceJsonIsParseableAndCarriesTheSourceLine() {
        Trace t = run(LEVEL, h -> {
            h.step();
            h.step();
        });
        @SuppressWarnings("unchecked")
        Map<String, Object> j = (Map<String, Object>) Json.parse(t.toJson());
        assertEquals("t", j.get("level"));
        List<?> turns = (List<?>) j.get("turns");
        assertEquals(2, turns.size());
        @SuppressWarnings("unchecked")
        Map<String, Object> first = (Map<String, Object>) turns.get(0);
        assertEquals("step", first.get("action"));
        assertTrue((Long) first.get("line") > 0, "줄 번호가 기록돼야 한다");
        @SuppressWarnings("unchecked")
        Map<String, Object> end = (Map<String, Object>) j.get("end");
        assertEquals("escaped", end.get("reason"));
        @SuppressWarnings("unchecked")
        Map<String, Object> stars = (Map<String, Object>) j.get("stars");
        assertEquals("earned", stars.get("escape"));
        assertEquals("pending", stars.get("treasure"));
    }

    @Test
    void levelWithoutStartIsRejected() {
        assertThrows(IllegalArgumentException.class,
                () -> Level.parse("{\"id\":\"x\",\"map\":[\"#E#\"]}"));
    }
}
