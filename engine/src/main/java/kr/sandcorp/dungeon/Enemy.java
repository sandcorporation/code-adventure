package kr.sandcorp.dungeon;

/** 학생이 보는 몬스터 한 마리의 그때 모습(바뀌지 않는다). {@code hero.scan()}·{@code onEnemySeen} 이 준다. */
public final class Enemy {
    private final String id;
    private final String kind;
    private final int x;
    private final int y;
    private final int distance;

    Enemy(String id, String kind, int x, int y, int distance) {
        this.id = id;
        this.kind = kind;
        this.x = x;
        this.y = y;
        this.distance = distance;
    }

    /** 몬스터 이름표(단계 데이터의 id, 예: "m1"). */
    public String getId() {
        return id;
    }

    /** 몬스터 종류(단계 데이터의 kind, 없으면 "monster"). */
    public String getKind() {
        return kind;
    }

    public int getX() {
        return x;
    }

    public int getY() {
        return y;
    }

    /** 모험가와의 거리: 가로 칸 수 + 세로 칸 수(벽은 무시). */
    public int getDistance() {
        return distance;
    }
}
