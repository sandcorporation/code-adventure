package kr.sandcorp.dungeon;

import java.util.ArrayList;
import java.util.List;

/** 단계 + 학생 코드 → Trace. 한 번 쓰고 버린다. */
public final class Simulation {
    /** 실행을 끝내려고 학생 코드 밖으로 빠져나가는 신호. 학생이 catch(Exception) 로 못 잡게 Error 로 둔다. */
    private static final class Stop extends Error {
        Stop() {
            super();
        }

        @Override
        public synchronized Throwable fillInStackTrace() {
            return this; // 스택을 안 채운다(던질 때마다 비싸다). TeaVM 에 없는 protected 생성자 대신 이 길로.
        }
    }

    private final Level level;
    private final Trace trace;
    private Pos pos;
    private Dir dir;
    private boolean over;
    private boolean gotTreasure;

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

    /** 소스를 모르면 코드 별은 판정하지 않는다(pending). */
    public static Trace run(Level level, Adventure student) {
        return run(level, student, null);
    }

    /**
     * 학생 코드는 따로 만든 스레드에서 돌고, level.timeLimitMs 안에 끝나지 않으면 timeout 으로 끝낸다.
     * JVM 은 돌고 있는 스레드를 죽일 수 없어 멈추지 않는 코드의 스레드는 낮은 우선순위 데몬으로 버려 둔다
     * (브라우저 실행기는 Worker 를 끊는다).
     */
    public static Trace run(Level level, Adventure student, String source) {
        Simulation sim = new Simulation(level);
        student.attach(new Hero(sim));
        Thread t = new Thread(() -> sim.execute(student), "student-code");
        t.setDaemon(true);
        t.setPriority(1); // Thread.MIN_PRIORITY (TeaVM 의 Thread 에는 상수가 없다)
        t.start();
        try {
            t.join(level.timeLimitMs);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        sim.finishIfOpen(Trace.End.TIMEOUT, "너무 오래 걸렸다 (실행 시간 " + level.timeLimitMs + "ms 초과)");
        return sim.judge(source);
    }

    /** 학생 코드를 이 스레드에서 끝까지 돌리고 끝난 이유를 기록한다. */
    private void execute(Adventure student) {
        try {
            student.run();
            finishIfOpen(Trace.End.FAILED, "출구에 닿기 전에 코드가 끝났다");
        } catch (Stop stop) {
            // 탈출 또는 턴 한도로 끝남. 이유는 이미 기록됨
        } catch (Throwable e) {
            finishIfOpen(Trace.End.EXCEPTION,
                    e.getClass().getSimpleName() + (e.getMessage() == null ? "" : ": " + e.getMessage()));
        }
    }

    /**
     * 스레드 없이 호출한 스레드에서 돌린다 — 스레드가 없는 브라우저(TeaVM)용. 시간 한도는 실행기가 Worker 를 끊어 지킨다.
     * 코드 별 판정에 쓰는 구문 분석기(JavaParser)는 브라우저에 없어서 소스를 받지 않는다(코드 별은 pending).
     */
    public static Trace runInline(Level level, Adventure student) {
        Simulation sim = new Simulation(level);
        student.attach(new Hero(sim));
        sim.execute(student);
        return sim.judge(null);
    }

    synchronized void act(String action, int line) {
        if (over) throw new Stop();
        if (trace.turns.size() >= level.turnLimit) {
            finish(Trace.End.TIMEOUT, "너무 오래 걸렸다 (턴 한도 " + level.turnLimit + " 초과)");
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
        if (pos.equals(level.treasure)) gotTreasure = true;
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

    private synchronized void finishIfOpen(Trace.End end, String message) {
        if (!over) finish(end, message);
    }

    private void finish(Trace.End end, String message) {
        over = true;
        trace.end = end;
        trace.message = message;
    }

    /** 끝난 뒤 별을 판정한다. 버려진 학생 스레드가 더는 trace 를 못 바꾸게 잠근 채 한다. */
    private synchronized Trace judge(String source) {
        over = true;
        boolean escaped = trace.end == Trace.End.ESCAPED;
        setStar(Trace.Star.ESCAPE, escaped, switch (trace.end) {
            case TIMEOUT -> "너무 오래 걸렸다 — 더 적은 턴으로 출구에 닿으면 ⭐ 하나 더";
            case EXCEPTION -> "코드에서 예외가 나서 멈췄다 — 고쳐서 출구에 닿으면 ⭐ 하나 더";
            default -> "출구에 닿으면 ⭐ 하나 더";
        });
        if (level.treasure != null) {
            setStar(Trace.Star.TREASURE, escaped && gotTreasure,
                    "보물을 밟고 출구에 닿으면 ⭐ 하나 더");
        }
        if (level.hasCodeStar() && source != null) judgeCode(source, escaped);
        return trace;
    }

    private void judgeCode(String source, boolean escaped) {
        Concepts c = Concepts.analyze(source);
        boolean linesOk = false;
        boolean usesOk = false;
        if (c != null) {
            linesOk = level.maxLines >= 0 && c.lines <= level.maxLines;
            usesOk = !level.usesConcepts.isEmpty() && c.used.containsAll(level.usesConcepts);
        }
        String how;
        if (level.maxLines >= 0 && !level.usesConcepts.isEmpty()) {
            how = level.maxLines + "줄 이하로 줄이거나 " + String.join("·", level.usesConcepts) + " 를 쓰면";
        } else if (level.maxLines >= 0) {
            how = level.maxLines + "줄 이하로 줄이면";
        } else {
            how = String.join("·", level.usesConcepts) + " 를 쓰면";
        }
        String reason = c == null ? "코드를 읽지 못했다 — 문법을 고치고 " + how + " ⭐ 하나 더"
                : escaped ? how + " ⭐ 하나 더" : "출구에 닿은 뒤 " + how + " ⭐ 하나 더";
        setStar(Trace.Star.CODE, escaped && (linesOk || usesOk), reason);
    }

    private void setStar(Trace.Star star, boolean earned, String missedReason) {
        trace.stars[star.ordinal()] = earned ? Trace.StarState.EARNED : Trace.StarState.MISSED;
        trace.starReasons[star.ordinal()] = earned ? null : missedReason;
    }
}
