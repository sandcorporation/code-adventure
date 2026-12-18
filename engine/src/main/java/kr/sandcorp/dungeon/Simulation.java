package kr.sandcorp.dungeon;

import java.util.List;

/** 단계 + 학생 코드 → Trace. 한 번 쓰고 버린다. */
public final class Simulation {
    /** 실행을 끝내려고 학생 코드 밖으로 빠져나가는 신호. 학생이 catch(Exception) 로 못 잡게 Error 로 둔다. */
    private static final class Stop extends Error {
        Stop() {
            super(null, null, false, false);
        }
    }

    private final Level level;
    private final Trace trace;
    private Pos pos;
    private Dir dir;
    private boolean over;

    private Simulation(Level level) {
        this.level = level;
        this.trace = new Trace(level.id);
        this.pos = level.start;
        this.dir = level.startDir;
    }

    public static Trace run(Level level, Adventure student) {
        Simulation sim = new Simulation(level);
        student.attach(new Hero(sim));
        try {
            student.run();
            if (sim.trace.end == null) sim.finish(Trace.End.FAILED, "출구에 닿기 전에 코드가 끝났다");
        } catch (Stop stop) {
            // 탈출 또는 턴 한도로 끝남. 이유는 이미 기록됨
        } catch (Throwable t) {
            sim.finish(Trace.End.EXCEPTION, t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()));
        }
        sim.judgeStars();
        return sim.trace;
    }

    void act(String action, int line) {
        if (over) throw new Stop();
        if (trace.turns.size() >= level.turnLimit) {
            finish(Trace.End.TIMEOUT, "턴 한도 " + level.turnLimit + " 를 넘었다");
            throw new Stop();
        }
        List<Trace.Change> changes;
        switch (action) {
            case "step" -> {
                Pos next = pos.plus(dir);
                if (level.isWall(next)) {
                    changes = List.of(new Trace.Change("blocked", pos, next, null, null));
                } else {
                    changes = List.of(new Trace.Change("move", pos, next, null, null));
                    pos = next;
                }
            }
            case "turnLeft" -> changes = turn(dir.left());
            case "turnRight" -> changes = turn(dir.right());
            default -> throw new IllegalStateException(action);
        }
        trace.turns.add(new Trace.Turn(trace.turns.size() + 1, line, action, pos, dir, changes));
        if (pos.equals(level.exit)) {
            finish(Trace.End.ESCAPED, null);
            throw new Stop();
        }
    }

    private List<Trace.Change> turn(Dir to) {
        Trace.Change c = new Trace.Change("turn", null, null, dir, to);
        dir = to;
        return List.of(c);
    }

    private void finish(Trace.End end, String message) {
        over = true;
        trace.end = end;
        trace.message = message;
    }

    /** 이 티켓에서는 탈출 별만 판정한다. 보물·코드 별은 자리만(PENDING). */
    private void judgeStars() {
        trace.stars[Trace.Star.ESCAPE.ordinal()] =
                trace.end == Trace.End.ESCAPED ? Trace.StarState.EARNED : Trace.StarState.MISSED;
    }
}
