import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        while (hero.canStep()) {
            if (hero.isTrapAhead()) {
                hero.rest();
            } else {
                hero.step();
            }
        }
        hero.turnRight();
        while (hero.canStep()) {
            if (hero.isTrapAhead()) {
                hero.rest();
            } else {
                hero.step();
            }
        }
        hero.turnLeft();
        while (hero.canStep()) {
            if (hero.isTrapAhead()) {
                hero.rest();
            } else {
                hero.step();
            }
        }
    }
}
