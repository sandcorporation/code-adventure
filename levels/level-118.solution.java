import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void pause() {
        hero.turn(Direction.LEFT);
        hero.turn(Direction.RIGHT);
    }

    void safeStep() {
        while (hero.isTrapAhead()) {
            pause();
        }
        hero.step();
    }

    void safeWalk(int n) {
        for (int i = 0; i < n; i++) {
            safeStep();
        }
    }

    @Override
    public void run() {
        safeWalk(5);
        hero.turn(Direction.RIGHT);
        safeWalk(4);
        hero.turn(Direction.LEFT);
        safeWalk(5);
    }
}
