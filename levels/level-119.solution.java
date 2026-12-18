import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void pause() {
        hero.rest(2);
    }

    void safeStep() {
        while (hero.isEnemyAhead()) {
            pause();
        }
        hero.step();
    }

    @Override
    public void run() {
        for (int i = 0; i < 40; i++) {
            safeStep();
        }
    }
}
