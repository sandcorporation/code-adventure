import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 200; i++) {
            if (hero.isTrapAhead()) {
                hero.rest(2);
            } else if (hero.isEnemyAhead()) {
                hero.rest(2);
            } else if (hero.isBlocked()) {
                hero.turnRight();
                if (hero.isBlocked()) {
                    hero.turnLeft();
                    hero.turnLeft();
                }
            } else {
                hero.step();
            }
        }
    }
}
