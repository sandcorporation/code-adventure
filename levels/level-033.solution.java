import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 2; i++) {
            hero.step(3);
            hero.turnLeft();
            hero.step(2);
            hero.turnLeft();
            hero.step(3);
            hero.turnRight();
            hero.step(2);
            hero.turnRight();
        }
        hero.step();
        hero.rest();
        hero.step(2);
    }
}
