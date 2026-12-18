import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void pause() {
        hero.rest(2);
    }

    void safeStep() {
        while (hero.isTrapAhead() || hero.isEnemyAhead()) {
            pause();
        }
        hero.step();
    }

    void safeWalk(int n) {
        for (int i = 0; i < n && hero.canStep(); i++) {
            safeStep();
        }
    }

    void bend(int n, Direction d) {
        safeWalk(n);
        hero.turn(d);
    }

    @Override
    public void run() {
        bend(20, Direction.RIGHT);
        bend(20, Direction.LEFT);
        bend(20, Direction.RIGHT);
        bend(20, Direction.LEFT);
        safeWalk(20);
    }
}
