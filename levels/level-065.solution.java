import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        while (hero.isBlocked()) {
            hero.turnRight();
        }
        while (hero.canStep()) {
            hero.step();
        }
        hero.turnRight();
        while (hero.canStep()) {
            hero.step();
        }
        hero.turnLeft();
        while (hero.canStep()) {
            hero.step();
        }
    }
}
