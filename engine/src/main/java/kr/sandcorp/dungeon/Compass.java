package kr.sandcorp.dungeon;

/** 학생이 {@code hero.getFacing()} 으로 받는 바라보는 방향. 지도 위쪽이 NORTH. */
public enum Compass {
    NORTH, EAST, SOUTH, WEST;

    static Compass of(Dir d) {
        return values()[d.ordinal()];
    }
}
