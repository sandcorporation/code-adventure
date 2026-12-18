import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(4);
        hero.turnRight();
        for (int i = 0; i < 30; i++) {
            if (hero.isBlocked()) {
                hero.turnLeft();
                hero.turnRight();
            } else if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            } else {
                hero.step();
            }
        }
    }
}
