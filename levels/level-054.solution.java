import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 24; i++) {
            if (hero.isEnemyAhead()) {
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
