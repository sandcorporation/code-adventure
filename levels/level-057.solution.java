import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(3);
        hero.turnRight();
        for (int i = 0; i < 60; i++) {
            if (hero.isBlocked()) {
                hero.rest(2);
            } else if (hero.isTrapAhead()) {
                hero.rest(2);
            } else if (hero.isEnemyAhead()) {
                hero.rest(2);
            } else {
                hero.step();
            }
        }
    }
}
