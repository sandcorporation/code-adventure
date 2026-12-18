import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void pause() {
        hero.turn(Direction.LEFT);
        hero.turn(Direction.RIGHT);
    }

    void safeStep() {
        while (hero.isTrapAhead() || hero.isEnemyAhead()) {
            pause();
        }
        hero.step();
    }

    void safeWalk(int n) {
        for (int i = 0; i < n; i++) {
            safeStep();
        }
    }

    void bend(int n, Direction d) {
        safeWalk(n);
        hero.turn(d);
    }

    @Override
    public void run() {
        bend(5, Direction.RIGHT);
        bend(4, Direction.RIGHT);
        bend(5, Direction.LEFT);
        bend(4, Direction.LEFT);
        bend(5, Direction.RIGHT);
        bend(4, Direction.RIGHT);
        safeWalk(5);
    }
}
