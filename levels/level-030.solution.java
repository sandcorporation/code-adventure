import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 3; i++) {
            hero.turnRight();
            hero.step();
            hero.turnLeft();
            hero.step();
        }
        for (int i = 0; i < 2; i++) {
            hero.turnRight();
            hero.step(3);
        }
    }
}
