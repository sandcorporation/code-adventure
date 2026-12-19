package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.function.Consumer;
import org.junit.jupiter.api.Test;

/** 장식 막힘 칸 `P`(책상·통·기둥): 엔진에는 벽과 똑같다. 소품 모형은 화면 몫이라 엔진은 모른다. */
class DecorCellTest {
    /** (2,1) 이 장식 칸. 같은 모양에서 그 칸이 `#` 인 판과 규칙이 같아야 한다. */
    private static String level(char block) {
        return "{\"schema\":1,\"id\":\"d\",\"map\":[\"#####\",\"#S" + block + "E#\",\"#####\"],\"heroDir\":\"E\",\"turnLimit\":10}";
    }

    private static Trace run(String level, Consumer<Hero> body) {
        return Simulation.run(Level.parse(level), new Adventure() {
            @Override
            public void run() {
                body.accept(hero);
            }
        });
    }

    @Test
    void decorCellIsAWallToTheEngineButKnowsItIsDecor() {
        Level lv = Level.parse(level('P'));
        assertTrue(lv.isWall(new Pos(2, 1)));
        assertTrue(lv.isDecor(new Pos(2, 1)));
        assertFalse(lv.isDecor(new Pos(0, 0)), "벽 `#` 은 장식 칸이 아니다");
        assertTrue(lv.isWall(new Pos(0, 0)));
        assertFalse(lv.isDecor(new Pos(1, 1)));
        assertFalse(lv.isDecor(new Pos(-1, 1)), "지도 밖");
    }

    @Test
    void walkingIntoADecorCellIsBlockedLikeAWall() {
        Trace t = run(level('P'), Hero::step);
        Trace.Turn bump = t.turns.get(0);
        assertEquals(new Pos(1, 1), bump.heroPos());
        assertEquals("blocked", bump.changes().get(0).type());
        // `#` 로 바꾼 같은 판과 Trace 가 한 글자도 다르지 않다.
        assertEquals(run(level('#'), Hero::step).toJson(), t.toJson());
    }

    @Test
    void detectionApisSeeADecorCellAsAWall() {
        boolean[] seen = new boolean[3];
        run(level('P'), h -> {
            seen[0] = h.isBlocked();
            seen[1] = h.canStep();
            seen[2] = h.isTrapAhead() || h.isEnemyAhead();
        });
        assertTrue(seen[0], "isBlocked: 앞이 장식 칸이면 막힘");
        assertFalse(seen[1], "canStep: 갈 수 없다");
        assertFalse(seen[2]);
    }

    @Test
    void mapStatsCountsADecorCellAsAWall() {
        MapStats decor = MapStats.of(Level.parse(level('P')));
        MapStats wall = MapStats.of(Level.parse(level('#')));
        assertEquals(wall.open(), decor.open());
        assertEquals(wall.rooms(), decor.rooms());
        assertEquals(wall.forks(), decor.forks());
        assertEquals(wall.path(), decor.path());
    }

    @Test
    void startExitAndTreasureCannotBeDecor() {
        // 장식 칸은 S·E·T 와 자리가 겹치지 않는다(한 칸에 글자 하나). 열쇠·문 칸은 벽과 같이 거절된다.
        String keyOnDecor = "{\"schema\":1,\"id\":\"d\",\"map\":[\"#####\",\"#SPE#\",\"#####\"],\"turnLimit\":10,\"keys\":[{\"x\":2,\"y\":1}]}";
        assertThrows(IllegalArgumentException.class, () -> Level.parse(keyOnDecor));
    }
}
