import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(4);
        hero.turnRight();
        hero.step(4);
        hero.turnLeft();
        for (int i = 0; i < 8; i++) {
            if (hero.isBlocked()) {
                hero.rest();
            } else {
                hero.step();
            }
        }
    }
}
