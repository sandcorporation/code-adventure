package kr.sandcorp.dungeon;

/** 학생이 부르는 모험가. 행동 하나가 한 턴이다. */
public final class Hero {
    private final Simulation sim;

    Hero(Simulation sim) {
        this.sim = sim;
    }

    /** 바라보는 방향으로 한 칸 간다. 벽이면 제자리에서 한 턴을 쓴다. */
    public void step() {
        sim.act("step", callerLine());
    }

    public void turnLeft() {
        sim.act("turnLeft", callerLine());
    }

    public void turnRight() {
        sim.act("turnRight", callerLine());
    }

    /** 바라보는 앞 칸이 벽이거나 닫힌 문이면 true. 턴을 쓰지 않는다. */
    public boolean isBlocked() {
        return sim.frontBlocked();
    }

    /** Hero 바로 위 호출 프레임(= 학생 코드)의 소스 줄 번호. 알 수 없으면 -1. */
    private static int callerLine() {
        String me = Hero.class.getName();
        return StackWalker.getInstance().walk(frames -> frames
                .filter(f -> !f.getClassName().equals(me))
                .findFirst()
                .map(StackWalker.StackFrame::getLineNumber)
                .orElse(-1));
    }
}
