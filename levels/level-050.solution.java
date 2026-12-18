import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(3);
        hero.turnRight();
        for (int i = 0; i < 20; i++) {
            if (hero.isBlocked()) {
                hero.turnLeft();
                hero.turnRight();
            } else {
                hero.step();
            }
        }
    }
}
