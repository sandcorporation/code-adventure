import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 16; i++) {
            if (hero.isTrapAhead()) {
                hero.rest();
            } else if (hero.isBlocked()) {
                hero.turnRight();
            } else {
                hero.step();
            }
        }
    }
}
