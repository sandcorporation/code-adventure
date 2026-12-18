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

    @Override
    public void run() {
        for (int i = 0; i < 8; i++) {
            safeStep();
        }
    }
}
