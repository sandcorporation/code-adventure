import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 9; i++) {
            hero.turnLeft();
            hero.turnRight();
            hero.step();
        }
    }
}
