import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 3; i++) {
            for (int j = 0; j < 2; j++) {
                hero.step();
                hero.turnRight();
                hero.step();
                hero.turnLeft();
            }
            hero.step(3);
        }
    }
}
