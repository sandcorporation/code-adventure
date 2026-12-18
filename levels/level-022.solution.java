import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 3; i++) {
            hero.turnRight();
            hero.step(2);
            hero.turnLeft();
            hero.step(2);
        }
    }
}
