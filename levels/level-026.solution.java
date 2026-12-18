import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(2);
        for (int i = 0; i < 2; i++) {
            hero.turnLeft();
            hero.step(2);
            hero.turnRight();
            hero.step(2);
            hero.turnRight();
            hero.step(2);
            hero.turnLeft();
            hero.step(2);
        }
    }
}
