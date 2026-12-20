package kr.sandcorp.dungeon;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.function.Supplier;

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
    /** 7층 보스의 물음에 맞게 답했나(한 번 맞으면 그대로). */
    private boolean answered;
    /** 주운 열쇠 수: {@link Level#keyOrder} 의 앞에서부터 이만큼을 주웠다. */
    private int keysTaken;
    /** 열린 공방 문의 이름. */
    private final Set<String> openGates = new HashSet<>();
    private Adventure student;
    private boolean inHandler;
    /** 지금 시야에 있는 것으로 이미 알린 몬스터 id. 시야를 벗어나면 빠지고, 다시 들어오면 또 알린다. */
    private final Set<String> seen = new HashSet<>();
    /** 걸음(hero 명령)이 일어난 소스 줄 번호(개념 판정용, 변형 판에서 돌린 것까지 모은다). */
    private final Set<Integer> ranLines = new HashSet<>();
    /** 걸음에 이른 내 메서드 호출의 줄 번호(호출 스택을 읽을 수 있는 곳에서만 쓴다). 변형 판 것까지 모은다. */
    private final Set<Integer> callLines = new HashSet<>();
    /** 엔진이 부른 이벤트 메서드 안에서 쓴 턴 수(모든 판 합). */
    private int handlerTurns;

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
        b.append(']');
        if (!level.keys.isEmpty()) {
            b.append(",\"keys\":[");
            for (int i = 0; i < level.keys.size(); i++) {
                if (i > 0) b.append(',');
                b.append("{\"no\":").append(i).append(",\"x\":").append(level.keys.get(i).x())
                        .append(",\"y\":").append(level.keys.get(i).y()).append('}');
            }
            b.append(']');
        }
        if (!level.gates.isEmpty()) {
            b.append(",\"gates\":[");
            for (int i = 0; i < level.gates.size(); i++) {
                Level.Gate g = level.gates.get(i);
                if (i > 0) b.append(',');
                b.append("{\"id\":").append(Json.quote(g.name())).append(",\"x\":").append(g.pos().x())
                        .append(",\"y\":").append(g.pos().y()).append(",\"state\":\"closed\"}");
            }
            b.append(']');
        }
        return b.append('}').toString();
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

    boolean trapAhead() {
        if (over) throw new Stop();
        int t = trace.turns.size();
        Pos next = pos.plus(dir);
        if (blockedAt(next, t)) return false;
        for (World.Cycle tr : level.world.traps) if (tr.pos().equals(next) && tr.isOn(t + 1)) return true;
        return false;
    }

    boolean enemyAhead() {
        if (over) throw new Stop();
        int t = trace.turns.size();
        Pos next = pos.plus(dir);
        if (blockedAt(next, t)) return false;
        for (World.Monster m : level.world.monsters) {
            Pos a = m.at(t);
            Pos b = m.at(t + 1);
            if (b.equals(next) || (a.equals(next) && b.equals(pos))) return true;
        }
        return false;
    }

    boolean doorOpen(int n) {
        if (over) throw new Stop();
        List<World.Cycle> doors = level.world.doors;
        if (n < 1 || n > doors.size()) {
            // 범위가 한 값뿐이면 「1 이상 1 이하」 대신 그 값을 바로 말한다(#204 4). 「하나뿐이다」가 뒤 「: 2」와 겹쳐 읽히지 않게 「1 만 넣는다」 꼴로(#206 5)
            String range = doors.size() == 1 ? "문 번호 1 만 넣는다" : "1 이상 " + doors.size() + " 이하의 문 번호를 넣는다";
            throw new IllegalArgumentException(doors.isEmpty() ? "이 판에는 문이 없다" : "isDoorOpen 에는 " + range + ": " + n);
        }
        return doors.get(n - 1).isOn(trace.turns.size());
    }

    int shout() {
        if (over) throw new Stop();
        return level.shout == null ? 0 : level.shout;
    }

    int ask() {
        if (over) throw new Stop();
        return level.ask == null ? 0 : level.ask.question();
    }

    /** 답하기: 한 턴을 쓴다. 물음이 없으면 턴을 쓰기 전에 예외. */
    void answer(int value, int[] lines) {
        if (over) throw new Stop();
        if (level.ask == null) throw new IllegalStateException("answer 에 답할 물음이 없다 — 이 판에는 묻는 이가 없다");
        int events = actLocked("answer", lines, value, null);
        dispatchEvents((events & 1) != 0, (events & 2) != 0);
    }

    /** 열쇠를 주워야 하는 순서(복사본). */
    int[] keyOrder() {
        int[] a = new int[level.keyOrder.size()];
        for (int i = 0; i < a.length; i++) a[i] = level.keyOrder.get(i);
        return a;
    }

    String spell() {
        return level.spell;
    }

    java.util.Map<String, String> spellBook() {
        return new java.util.LinkedHashMap<>(level.spellBook);
    }

    Pos heroPos() {
        return pos;
    }

    Dir heroDir() {
        return dir;
    }

    int turnsUsed() {
        return trace.turns.size();
    }

    /** 시야({@code level.sight}) 안 몬스터, 가까운 순(같으면 id 순). */
    List<Enemy> visibleEnemies() {
        int t = trace.turns.size();
        List<Enemy> out = new ArrayList<>();
        for (World.Monster m : level.world.monsters) {
            Pos p = m.at(t);
            int d = Math.abs(p.x() - pos.x()) + Math.abs(p.y() - pos.y());
            if (d <= level.sight) out.add(new Enemy(m.id(), m.kind(), p.x(), p.y(), d));
        }
        out.sort((a, b) -> a.getDistance() != b.getDistance() ? Integer.compare(a.getDistance(), b.getDistance())
                : a.getId().compareTo(b.getId()));
        return out;
    }

    /**
     * 이벤트 핸들러를 부른다: 막힘 → 보물 → 새로 보이는 몬스터(가까운 순). 핸들러가 행동하면 그 턴도 평소 턴이고,
     * 핸들러 안에서 일어난 막힘·보물은 다시 알리지 않는다(몬스터 시야만 핸들러가 끝난 뒤 다시 본다).
     */
    private void dispatchEvents(boolean blocked, boolean treasure) {
        if (inHandler || student == null) return;
        inHandler = true;
        try {
            if (blocked) student.onBlocked();
            if (treasure) student.onTreasure();
            while (true) {
                List<Enemy> now = visibleEnemies();
                List<Enemy> fresh = new ArrayList<>();
                for (Enemy e : now) if (!seen.contains(e.getId())) fresh.add(e);
                seen.clear();
                for (Enemy e : now) seen.add(e.getId());
                if (fresh.isEmpty()) break;
                for (Enemy e : fresh) student.onEnemySeen(e);
            }
        } finally {
            inHandler = false;
        }
    }

    /** 벽·닫힌 문, 그리고 물음에 맞게 답하기 전의 출구(물음이 있는 판). */
    private boolean blockedAt(Pos p, int t) {
        return level.isWall(p) || level.world.isClosedDoor(p, t) || closedGateAt(p) != null
                || (level.ask != null && !answered && p.equals(level.exit));
    }

    /** p 에 아직 닫힌 공방 문이 있으면 그 문, 없으면 null. */
    private Level.Gate closedGateAt(Pos p) {
        for (Level.Gate g : level.gates) if (g.pos().equals(p) && !openGates.contains(g.name())) return g;
        return null;
    }

    private boolean keysDone() {
        return keysTaken >= level.keys.size();
    }

    /** 소스를 모르면 코드 별은 판정하지 않는다(pending). */
    public static Trace run(Level level, Adventure student) {
        return run(level, student, null);
    }

    /** 학생 인스턴스 하나를 모든 판에 다시 쓴다(필드 값이 판 사이에 남는다). 변형이 있는 단계는 판마다 새로 만드는 {@link Supplier} 쪽을 쓴다. */
    public static Trace run(Level level, Adventure student, String source) {
        return run(level, () -> student, source);
    }

    /**
     * 학생 코드는 따로 만든 스레드에서 돌고, level.timeLimitMs 안에 끝나지 않으면 timeout 으로 끝낸다.
     * JVM 은 돌고 있는 스레드를 죽일 수 없어 멈추지 않는 코드의 스레드는 낮은 우선순위 데몬으로 버려 둔다
     * (브라우저 실행기는 Worker 를 끊는다).
     * <p>세계 변형이 있으면 같은 코드를 기본 판 뒤에 변형 판마다 한 번씩 더 돌린다({@code factory} 가 판마다 새 인스턴스를 준다 —
     * 컴파일은 한 번이다). 판정은 {@link #judge}.
     */
    public static Trace run(Level level, Supplier<? extends Adventure> factory, String source) {
        return runWorlds(level, source, w -> runThreaded(w, factory));
    }

    private static Simulation runThreaded(Level level, Supplier<? extends Adventure> factory) {
        Simulation sim = new Simulation(level);
        Thread t = new Thread(() -> sim.execute(factory), "student-code");
        t.setDaemon(true);
        t.setPriority(1); // Thread.MIN_PRIORITY (TeaVM 의 Thread 에는 상수가 없다)
        t.start();
        try {
            t.join(level.timeLimitMs);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        sim.finishIfOpen(Trace.End.TIMEOUT, "너무 오래 걸렸다 (실행 시간 " + level.timeLimitMs + "ms 초과)");
        return sim;
    }

    /**
     * 기본 판을 돌리고, 변형 판을 돌려 본다. 일반 단계는 기본 판에서 보물 별 조건(보물을 밟고 탈출)을 채웠을 때만 돈다
     * (기본 판에서 이미 놓쳤으면 변형을 돌려도 결과가 같다 — 멈추지 않는 코드가 판 수만큼 시간을 쓰지 않게).
     * 보스방({@link Level#boss})은 기본 판에서 탈출했으면 돈다: 변형 판 하나라도 출구에 못 닿으면 탈출 별이 없다(이름이 {@code missedEscape}).
     * 보물을 못 주운 판({@code missed})은 기본 판에서 보물을 주웠을 때만 센다.
     */
    private static Trace runWorlds(Level level, String source, java.util.function.Function<Level, Simulation> runner) {
        Simulation base = runner.apply(level);
        List<String> missed = new ArrayList<>();
        List<String> missedEscape = new ArrayList<>();
        List<Trace.WorldRun> runs = new ArrayList<>();
        boolean baseTreasure = base.treasureEarned();
        boolean baseEscaped = base.trace.end == Trace.End.ESCAPED;
        if (!level.variants.isEmpty() && (level.boss ? baseEscaped : baseTreasure)) {
            for (Level v : level.variants) {
                Simulation sim = runner.apply(v);
                boolean escaped = sim.escapedEnd();
                boolean cleared = sim.worldCleared();
                boolean treasureMiss = baseTreasure && !cleared;
                boolean escapeMiss = level.boss && !escaped;
                if (treasureMiss) missed.add(v.variantName);
                if (escapeMiss) missedEscape.add(v.variantName);
                if (treasureMiss || escapeMiss) runs.add(new Trace.WorldRun(v.variantName, sim.trace));
                base.addEvidence(sim);
            }
        }
        base.trace.worldRuns.addAll(runs);
        base.trace.missedEscapeWorlds.addAll(missedEscape);
        return base.judge(source, missed);
    }

    /** 학생 코드를 이 스레드에서 끝까지 돌리고 끝난 이유를 기록한다. 학생 인스턴스를 만드는 일(필드 초기화)도 이 안이다. */
    private void execute(Supplier<? extends Adventure> factory) {
        try {
            Adventure student = factory.get();
            student.attach(new Hero(this));
            this.student = student;
            dispatchEvents(false, false);
            student.run();
            finishIfOpen(Trace.End.FAILED, keysDone() ? "출구에 닿기 전에 코드가 끝났다"
                    : "열쇠를 순서대로 다 줍지 못해 출구가 열리지 않았다 (남은 열쇠 " + (level.keys.size() - keysTaken) + "개)");
        } catch (Stop stop) {
            // 탈출 또는 턴 한도로 끝남. 이유는 이미 기록됨
        } catch (Throwable e) {
            // 예외가 난 학생 줄: JVM 은 예외의 호출 스택에서, 브라우저는 모험가 명령이 던진 것만 실행기가 넣은 줄로 안다(모르면 -1)
            int line = JvmLines.hasStack() ? JvmLines.throwLine(e) : faultLine;
            finishIfOpen(Trace.End.EXCEPTION,
                    e.getClass().getSimpleName() + (e.getMessage() == null ? "" : ": " + e.getMessage()), line);
        }
    }

    /** 브라우저 실행기: 모험가 명령이 던진 예외의 호출 줄(실행기가 넣은 표시). 없으면 -1. */
    private int faultLine = -1;

    void noteFault(int line) {
        if (line > 0) faultLine = line;
    }

    /**
     * 스레드 없이 호출한 스레드에서 돌린다 — 스레드가 없는 브라우저(TeaVM)용. 시간 한도는 실행기가 Worker 를 끊어 지킨다.
     * 소스를 모르면 코드 별은 pending. 소스를 주면 브라우저용 Concepts(낱말 분석)가 코드 별을 판정한다.
     */
    public static Trace runInline(Level level, Adventure student) {
        return runInline(level, student, null);
    }

    public static Trace runInline(Level level, Adventure student, String source) {
        return runInline(level, () -> student, source);
    }

    /** {@link #run(Level, Supplier, String)} 의 스레드 없는 판. 브라우저 실행기는 학생 클래스를 한 번 컴파일하고 판마다 {@code new} 한다. */
    public static Trace runInline(Level level, Supplier<? extends Adventure> factory, String source) {
        return runWorlds(level, source, w -> {
            Simulation sim = new Simulation(w);
            sim.execute(factory);
            return sim;
        });
    }

    /** 행동 하나. 잠금 안에서 세계를 나아가게 하고, 잠금 밖에서 이벤트 핸들러를 부른다(핸들러가 멈추지 않아도 시간 한도가 끊을 수 있게). */
    void act(String action, int[] lines) {
        act(action, lines, null);
    }

    /** {@code spell} 은 {@code cast} 의 주문 이름. {@code lines} 는 {@link Hero} 가 읽은 줄들: 앞이 행동의 줄, 뒤는 그 행동에 이른 호출 줄. */
    void act(String action, int[] lines, String spell) {
        int events = actLocked(action, lines, 0, spell);
        dispatchEvents((events & 1) != 0, (events & 2) != 0);
    }

    /** 1 = 막힘, 2 = 보물을 처음 밟음. */
    private synchronized int actLocked(String action, int[] lines, int number, String spell) {
        if (over) throw new Stop();
        if (trace.turns.size() >= level.turnLimit) {
            finish(Trace.End.TIMEOUT, "너무 오래 걸렸다 (턴 한도 " + level.turnLimit + " 초과)");
            throw new Stop();
        }
        int t = trace.turns.size();
        Pos before = pos;
        ranLines.add(lines[0]);
        for (int k = 1; k < lines.length; k++) callLines.add(lines[k]);
        if (inHandler) handlerTurns++;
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
            case "cast" -> {
                // 앞 칸이 닫힌 공방 문이고 외친 주문이 그 문을 여는 주문이면 연다. 아니면 한 턴만 쓴다.
                Level.Gate g = closedGateAt(pos.plus(dir));
                if (g != null && g.name().equals(level.spellBook.get(spell))) {
                    openGates.add(g.name());
                    changes = List.of(new Trace.Change("gate", null, g.pos(), null, null, g.name(), "open"));
                } else {
                    changes = List.of();
                }
            }
            case "turnLeft" -> changes = turn(dir.left());
            case "turnRight" -> changes = turn(dir.right());
            case "rest" -> changes = List.of();
            case "answer" -> {
                boolean right = number == level.ask.answer();
                if (right) answered = true;
                changes = List.of(new Trace.Change("answer", null, null, null, null, null, right ? "right" : "wrong", number));
            }
            default -> throw new IllegalStateException(action);
        }
        changes = new ArrayList<>(changes);
        if (!keysDone() && pos.equals(level.keys.get(level.keyOrder.get(keysTaken)))) {
            changes.add(new Trace.Change("key", null, pos, null, null, String.valueOf(level.keyOrder.get(keysTaken)), "taken"));
            keysTaken++;
        }
        String hit = advanceWorld(t, before, changes);
        trace.turns.add(new Trace.Turn(t + 1, lines[0], action, pos, dir, changes));
        boolean firstTreasure = pos.equals(level.treasure) && !gotTreasure;
        if (firstTreasure) gotTreasure = true;
        if (hit != null) {
            finish(Trace.End.FAILED, hit);
            throw new Stop();
        }
        if (pos.equals(level.exit) && keysDone()) {
            finish(Trace.End.ESCAPED, null);
            throw new Stop();
        }
        boolean blocked = false;
        for (Trace.Change c : changes) if (c.type().equals("blocked")) blocked = true;
        return (blocked ? 1 : 0) | (firstTreasure ? 2 : 0);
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

    private synchronized void finishIfOpen(Trace.End end, String message, int line) {
        if (!over) {
            finish(end, message);
            trace.exceptionLine = line;
        }
    }

    private void finish(Trace.End end, String message) {
        over = true;
        trace.end = end;
        trace.message = message;
    }

    /** 변형 판에서 걸음이 일어난 줄·이벤트 턴을 이 판의 개념 판정 증거에 더한다(끝난 판을 읽는다). */
    private synchronized void addEvidence(Simulation other) {
        synchronized (other) {
            ranLines.addAll(other.ranLines);
            callLines.addAll(other.callLines);
            handlerTurns += other.handlerTurns;
        }
    }

    /** 끝난 뒤 별을 판정한다. 버려진 학생 스레드가 더는 trace 를 못 바꾸게 잠근 채 한다. */
    private synchronized Trace judge(String source, List<String> missedWorlds) {
        over = true;
        boolean escaped = trace.end == Trace.End.ESCAPED;
        boolean everyWorldEscaped = trace.missedEscapeWorlds.isEmpty();
        setStar(Trace.Star.ESCAPE, escaped && everyWorldEscaped, switch (trace.end) {
            case TIMEOUT -> "너무 오래 걸렸다 — 더 적은 턴으로 출구에 닿으면 ⭐ 하나 더";
            case EXCEPTION -> "코드에서 예외가 나서 멈췄다 — 고쳐서 출구에 닿으면 ⭐ 하나 더";
            default -> everyWorldEscaped ? "출구에 닿으면 ⭐ 하나 더"
                    : "다른 판(" + String.join("·", trace.missedEscapeWorlds) + ")에서는 출구에 못 닿았다 — 모든 판에서 출구에 닿으면 ⭐ 하나 더";
        });
        // 역슬래시 + u 나 허용 목록 밖 글자(SourceChars)가 든 코드는 입구가 거절하지만 여기까지 왔다면 javac 와 같게 읽을 수 없으니 코드를 읽는 별은 주지 않는다(#198·#200)
        boolean unreadable = source != null && !SourceChars.readable(source);
        if (level.boss && escaped && everyWorldEscaped && source != null
                && (unreadable || !ConceptUse.used(level.bossConcept, source, ranLines, JvmLines.hasStack() ? callLines : null, handlerTurns))) {
            String name = ConceptUse.nameOf(level.bossConcept);
            setStar(Trace.Star.ESCAPE, false, "출구에는 닿았지만 이 층의 힘 「" + name + "」 을 쓰지 않았다 — 「" + name
                    + "」 을 써서 모든 판에서 출구에 닿으면 ⭐ 하나 더");
        }
        for (int i = keysTaken; i < level.keys.size(); i++) trace.missedKeys.add(level.keyOrder.get(i));
        if (level.treasure != null) {
            trace.missedWorlds.addAll(missedWorlds);
            // 판을 깬 것으로 치는 조건(worldCleared)과 같은 말로 쓴다: 보물, 열쇠가 있으면 열쇠까지, 물음·외침·문이 있으면 출구까지.
            boolean exitNeeded = level.ask != null || level.shout != null || !level.world.doors.isEmpty();
            String what = level.keys.isEmpty() ? "보물을 못 주웠다" : "보물을 못 줍거나 열쇠를 순서대로 다 못 주웠다";
            String goal = level.keys.isEmpty() ? "보물을 주우면" : "보물을 줍고 열쇠를 순서대로 다 주우면";
            if (exitNeeded) {
                what = what.replace("못 주웠다", "못 줍거나 출구에 못 닿았다");
                goal = goal.replace("주우면", "줍고 출구에 닿으면");
            }
            setStar(Trace.Star.TREASURE, escaped && gotTreasure && missedWorlds.isEmpty(),
                    missedWorlds.isEmpty() ? "보물을 밟고 출구에 닿으면 ⭐ 하나 더"
                            : "다른 판(" + String.join("·", missedWorlds) + ")에서는 " + what + " — 모든 판에서 " + goal + " ⭐ 하나 더");
        }
        if (level.hasCodeStar() && source != null) judgeCode(unreadable ? null : source, escaped);
        return trace;
    }

    private void judgeCode(String source, boolean escaped) {
        Concepts c = source == null ? null : Concepts.analyze(source);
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

    /** 이 판이 출구에 닿아 끝났나. 끝난 판을 잠가 버려진 학생 스레드가 더는 바꾸지 못하게 한다. */
    private synchronized boolean escapedEnd() {
        over = true;
        return trace.end == Trace.End.ESCAPED;
    }

    /** 기본 판 판정: 탈출했고 보물을 주웠나(변형 판을 돌려 볼 값어치가 있나). 끝난 판을 잠가 버려진 학생 스레드가 더는 바꾸지 못하게 한다. */
    private synchronized boolean treasureEarned() {
        over = true;
        return trace.end == Trace.End.ESCAPED && gotTreasure;
    }

    /**
     * 이 판에서 보물을 줍고 열쇠를 순서대로 다 주웠나. 물음·외침·문이 있는 판은 읽은 값으로 길을 열어야 하므로
     * 탈출까지 해야 깬 것으로 센다 — 값을 읽지 않고 상수로 답한 코드는 출구가 닫힌 채 보물만 줍고 끝난다.
     */
    private synchronized boolean worldCleared() {
        over = true;
        boolean goal = gotTreasure && keysDone();
        if (level.ask != null || level.shout != null || !level.world.doors.isEmpty()) {
            return goal && trace.end == Trace.End.ESCAPED;
        }
        return goal;
    }

    private void setStar(Trace.Star star, boolean earned, String missedReason) {
        trace.stars[star.ordinal()] = earned ? Trace.StarState.EARNED : Trace.StarState.MISSED;
        trace.starReasons[star.ordinal()] = earned ? null : missedReason;
    }
}
