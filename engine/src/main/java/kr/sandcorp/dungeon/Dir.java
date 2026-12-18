package kr.sandcorp.dungeon;

/** 바라보는 방향. y 는 아래로 늘어난다(지도 줄 번호와 같다). */
public enum Dir {
    N(0, -1), E(1, 0), S(0, 1), W(-1, 0);

    public final int dx;
    public final int dy;

    Dir(int dx, int dy) {
        this.dx = dx;
        this.dy = dy;
    }

    public Dir left() {
        return values()[(ordinal() + 3) % 4];
    }

    public Dir right() {
        return values()[(ordinal() + 1) % 4];
    }
}
