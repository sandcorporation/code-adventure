import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        while (hero.getX() < 14) {
            if (hero.isTrapAhead() || hero.isEnemyAhead()) {
                hero.turnLeft();
                hero.turnRight();
            } else {
                hero.step();
            }
        }
    }
}
