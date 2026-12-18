package kr.sandcorp.dungeon;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 학생이 부르는 모험가. 행동 하나가 한 턴이다. */
public final class Hero {
    private final Simulation sim;

    /** 브라우저 실행기가 소스를 고쳐 넣는 줄 번호(다음 행동 한 번에만 쓴다). 스택 줄 번호를 못 읽는 곳에서만 쓰인다. */
    private int markedLine = -1;

    Hero(Simulation sim) {
        this.sim = sim;
    }

    /** 실행기가 넣는 표시: {@code Hero.at(7, h).step()} 의 7 이 이 행동의 줄이다. h 가 모험가가 아니면 그대로 돌려준다. 학생이 직접 쓸 일은 없다. */
    public static <T> T at(int line, T target) {
        if (target instanceof Hero h) h.markedLine = line;
        return target;
    }

    private int line() {
        int marked = markedLine;
        markedLine = -1;
        return marked > 0 ? marked : JvmLines.callerLine();
    }

    /** 바라보는 방향으로 한 칸 간다. {@code step(1)} 과 같다. */
    public void step() {
        step(1);
    }

    /** n칸 앞으로 간다. 한 칸이 한 턴이다. 벽·닫힌 문이면 그 칸은 제자리에서 한 턴을 쓴다. n 은 0 이상. */
    public void step(int n) {
        if (n < 0) throw new IllegalArgumentException("step 에는 0 이상의 수를 넣는다: " + n);
        int line = line();
        for (int i = 0; i < n; i++) sim.act("step", line);
    }

    /** d 쪽으로 돈다(Direction.LEFT·RIGHT). 한 번에 한 턴. */
    public void turn(Direction d) {
        if (d == null) throw new IllegalArgumentException("turn 에는 Direction.LEFT 나 Direction.RIGHT 를 넣는다");
        sim.act(d == Direction.LEFT ? "turnLeft" : "turnRight", line());
    }

    /** 제자리에서 한 턴 쉰다({@code rest(1)} 과 같다). 모험가는 그대로이고 세계(몬스터·문·함정)만 한 턴 나아간다. */
    public void rest() {
        rest(1);
    }

    /** 제자리에서 n턴 쉰다. 한 턴마다 세계가 한 턴 나아간다. n 은 0 이상. */
    public void rest(int n) {
        if (n < 0) throw new IllegalArgumentException("rest 에는 0 이상의 수를 넣는다: " + n);
        int line = line();
        for (int i = 0; i < n; i++) sim.act("rest", line);
    }

    /**
     * 열쇠지기가 정한 열쇠 순서: 열쇠 번호를 주워야 할 차례대로 담은 배열(판마다 다르다). 열쇠가 없는 판은 길이 0.
     * 받은 배열을 고쳐도 판은 그대로다.
     */
    public int[] getKeyOrder() {
        return sim.keyOrder();
    }

    /** 뮤텍스가 외친 주문 이름(판마다 다르다). 공방 문이 없는 판은 빈 글. */
    public String getSpell() {
        return sim.spell();
    }

    /** 주문서: 주문 이름 → 그 주문이 여는 공방 문 이름. 공방 문이 없는 판은 빈 Map. 받은 Map 을 고쳐도 판은 그대로다. */
    public Map<String, String> getSpellBook() {
        return sim.spellBook();
    }

    /** 앞 칸의 닫힌 공방 문에 주문 이름을 외친다. 한 턴. 그 문을 여는 주문이면 문이 열리고, 아니면 아무 일 없이 한 턴만 쓴다. */
    public void cast(String spell) {
        if (spell == null) throw new IllegalArgumentException("cast 에는 주문 이름(글)을 넣는다");
        sim.act("cast", line(), spell);
    }

    public void turnLeft() {
        sim.act("turnLeft", line());
    }

    public void turnRight() {
        sim.act("turnRight", line());
    }

    /** 바라보는 앞 칸이 벽이거나 닫힌 문이면 true. 턴을 쓰지 않는다. */
    public boolean isBlocked() {
        return sim.frontBlocked();
    }

    /** 앞 칸으로 갈 수 있으면 true. {@link #isBlocked()} 의 반대. */
    public boolean canStep() {
        return !sim.frontBlocked();
    }

    /**
     * 한 칸 앞으로 가면 켜진 함정을 밟게 되면 true. 막혀 있으면 false.
     * 보는 시점은 「이 행동 뒤 세계가 한 턴 나아간 상태」(지금 상태가 아니다)다: 지금 꺼져 있어도 다음 턴에 켜지면 true, 지금 켜져 있어도 다음 턴에 꺼지면 false.
     */
    public boolean isTrapAhead() {
        return sim.trapAhead();
    }

    /** 한 칸 앞으로 가면 몬스터와 부딪히면 true. 막혀 있으면 false. */
    public boolean isEnemyAhead() {
        return sim.enemyAhead();
    }

    /** 지금 서 있는 칸의 가로 번호(왼쪽 0). */
    public int getX() {
        return sim.heroPos().x();
    }

    /** 지금 서 있는 칸의 세로 번호(위쪽 0). */
    public int getY() {
        return sim.heroPos().y();
    }

    public Compass getFacing() {
        return Compass.of(sim.heroDir());
    }

    /** 지금까지 쓴 턴 수. */
    public int getTurn() {
        return sim.turnsUsed();
    }

    /** 시야 안 몬스터를 가까운 순(같으면 id 순)의 배열로. 없으면 길이 0. */
    public Enemy[] scan() {
        return sim.visibleEnemies().toArray(new Enemy[0]);
    }

    /** {@link #scan()} 과 같은 내용을 List 로. */
    public List<Enemy> scanList() {
        return new ArrayList<>(sim.visibleEnemies());
    }

    /** {@link #scan()} 과 같은 내용을 id → 몬스터 Map 으로(가까운 순으로 들어 있다). */
    public Map<String, Enemy> scanMap() {
        Map<String, Enemy> m = new LinkedHashMap<>();
        for (Enemy e : sim.visibleEnemies()) m.put(e.getId(), e);
        return m;
    }

    /**
     * n번째 문(1부터, 단계 데이터 {@code doors} 의 순서)이 지금 열려 있으면 true. 턴을 쓰지 않는다.
     * 「지금」은 행동 전 상태({@link #isBlocked()} 와 같다): 지금까지 쓴 턴 수 t 에서 열려 있나를 본다. 없는 번호면 예외.
     */
    public boolean isDoorOpen(int n) {
        return sim.doorOpen(n);
    }

    /** 연금술사가 외친 수. 판마다 다르다. 외치는 이가 없는 판은 0. 턴을 쓰지 않는다. */
    public int getShout() {
        return sim.shout();
    }

    /** 대장장이가 낸 물음(수). 판마다 다르다. 묻는 이가 없는 판은 0. 턴을 쓰지 않는다. */
    public int ask() {
        return sim.ask();
    }

    /** 물음에 value 로 답한다. 한 턴을 쓴다(제자리에서 쉬는 것과 같다). 맞으면 출구가 열린다. 틀리면 턴만 쓰고 다시 답할 수 있다. 묻는 이가 없는 판은 예외. */
    public void answer(int value) {
        sim.answer(value, line());
    }
}
