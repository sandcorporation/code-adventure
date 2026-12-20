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

    void safeWalk() {
        while (hero.canStep()) {
            safeStep();
        }
    }

    void bend(Direction d) {
        safeWalk();
        hero.turn(d);
    }

    @Override
    public void run() {
        for (int i = 0; i < 3; i++) {
            bend(Direction.RIGHT);
            bend(Direction.LEFT);
        }
        safeWalk();
    }
}
