package kr.sandcorp.dungeon;

import java.util.Set;

/** {@link Adventure} 에 있는 이벤트 핸들러 이름. 학생이 같은 이름으로 덮어쓴다. */
public final class Events {
    public static final Set<String> NAMES = Set.of("onEnemySeen", "onBlocked", "onTreasure");

    private Events() {}
}
