import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 21; i++) {
            if (hero.isTrapAhead()) {
                hero.rest();
            } else if (hero.isBlocked()) {
                hero.turnLeft();
                if (hero.isBlocked()) {
                    hero.turnRight();
                    hero.turnRight();
                }
            } else {
                hero.step();
            }
        }
    }
}
