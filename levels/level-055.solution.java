import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 60; i++) {
            if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            } else if (hero.isEnemyAhead()) {
                hero.turnLeft();
                hero.turnRight();
            } else if (hero.isBlocked()) {
                hero.turnRight();
            } else {
                hero.step();
            }
        }
    }
}
