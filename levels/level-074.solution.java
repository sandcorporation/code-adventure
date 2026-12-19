import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 2; i++) {
            while (hero.canStep()) {
                hero.step();
            }
            hero.turnRight();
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
            hero.turnLeft();
        }
    }
}
