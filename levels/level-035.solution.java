import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 5; i++) {
            hero.rest(2);
            hero.turnRight();
            hero.step();
            hero.turnLeft();
            hero.step();
        }
    }
}
