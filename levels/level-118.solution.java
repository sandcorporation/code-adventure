import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void pause() {
        hero.rest(2);
    }

    void safeStep() {
        while (hero.isTrapAhead()) {
            pause();
        }
        hero.step();
    }

    void safeWalk(int n) {
        for (int i = 0; i < n && hero.canStep(); i++) {
            safeStep();
        }
    }

    @Override
    public void run() {
        safeWalk(20);
        hero.turn(Direction.RIGHT);
        safeWalk(20);
        hero.turn(Direction.LEFT);
        safeWalk(20);
    }
}
