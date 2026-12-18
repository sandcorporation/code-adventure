package kr.sandcorp.dungeon;

import java.util.ArrayList;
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
        this.trace.initialJson = initialJson();
    }

    private String initialJson() {
        World w = level.world;
        StringBuilder b = new StringBuilder("{\"monsters\":[");
        for (int i = 0; i < w.monsters.size(); i++) {
            World.Monster m = w.monsters.get(i);
            if (i > 0) b.append(',');
            b.append("{\"id\":").append(Json.quote(m.id())).append(",\"x\":").append(m.at(0).x())
                    .append(",\"y\":").append(m.at(0).y()).append('}');
        }
        b.append("],\"doors\":[");
        cyclesJson(b, w.doors, "open", "closed");
        b.append("],\"traps\":[");
        cyclesJson(b, w.traps, "on", "off");
        return b.append("]}").toString();
    }

    private static void cyclesJson(StringBuilder b, List<World.Cycle> cycles, String on, String off) {
        for (int i = 0; i < cycles.size(); i++) {
            World.Cycle c = cycles.get(i);
            if (i > 0) b.append(',');
            b.append("{\"id\":").append(Json.quote(c.id())).append(",\"x\":").append(c.pos().x())
                    .append(",\"y\":").append(c.pos().y()).append(",\"state\":")
                    .append(Json.quote(c.isOn(0) ? on : off)).append('}');
        }
    }

    /** 앞 칸이 벽이거나 닫힌 문인가. 턴을 쓰지 않는다. */
    boolean frontBlocked() {
        if (over) throw new Stop();
        return blockedAt(pos.plus(dir), trace.turns.size());
    }

    private boolean blockedAt(Pos p, int t) {
        return level.isWall(p) || level.world.isClosedDoor(p, t);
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
        int t = trace.turns.size();
        Pos before = pos;
        List<Trace.Change> changes;
        switch (action) {
            case "step" -> {
                Pos next = pos.plus(dir);
                if (blockedAt(next, t)) {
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
        changes = new ArrayList<>(changes);
        String hit = advanceWorld(t, before, changes);
        trace.turns.add(new Trace.Turn(t + 1, line, action, pos, dir, changes));
        if (hit != null) {
            finish(Trace.End.FAILED, hit);
            throw new Stop();
        }
        if (pos.equals(level.exit)) {
            finish(Trace.End.ESCAPED, null);
            throw new Stop();
        }
    }

    /**
     * 모험가가 행동한 뒤 세계를 한 턴 진행해 변화를 changes 에 더한다.
     * 모험가가 닿아서 실패하면 이유 문장을, 아니면 null 을 돌려준다.
     */
    private String advanceWorld(int t, Pos before, List<Trace.Change> changes) {
        World w = level.world;
        String hit = null;
        for (World.Monster m : w.monsters) {
            Pos a = m.at(t);
            Pos b = m.at(t + 1);
            if (!a.equals(b)) changes.add(new Trace.Change("monster", a, b, null, null, m.id(), null));
            boolean swapped = a.equals(pos) && b.equals(before) && !pos.equals(before);
            if (hit == null && (b.equals(pos) || swapped)) {
                changes.add(new Trace.Change("collision", null, pos, null, null, m.id(), null));
                hit = "몬스터와 부딪혔다";
            }
        }
        for (World.Cycle d : w.doors) {
            boolean was = d.isOn(t);
            boolean now = d.isOn(t + 1);
            if (was != now) changes.add(new Trace.Change("door", null, d.pos(), null, null, d.id(), now ? "open" : "closed"));
            if (hit == null && !now && d.pos().equals(pos)) {
                changes.add(new Trace.Change("collision", null, pos, null, null, d.id(), null));
                hit = "닫히는 문에 끼었다";
            }
        }
        for (World.Cycle tr : w.traps) {
            boolean was = tr.isOn(t);
            boolean now = tr.isOn(t + 1);
            if (was != now) changes.add(new Trace.Change("trap", null, tr.pos(), null, null, tr.id(), now ? "on" : "off"));
            if (hit == null && now && tr.pos().equals(pos)) {
                changes.add(new Trace.Change("collision", null, pos, null, null, tr.id(), null));
                hit = "켜진 함정을 밟았다";
            }
        }
        return hit;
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
