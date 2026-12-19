import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(4);
        hero.turnRight();
        hero.step(3);
        hero.turnLeft();
        hero.step(4);
        hero.turnRight();
        for (int i = 0; i < 9; i++) {
            if (hero.isBlocked()) {
                hero.rest();
            } else if (hero.isTrapAhead()) {
                hero.rest();
            } else {
                hero.step();
            }
        }
    }
}
