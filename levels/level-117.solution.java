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

    @Override
    public void run() {
        for (int i = 0; i < 30; i++) {
            safeStep();
        }
    }
}
