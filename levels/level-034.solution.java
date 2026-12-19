import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(4);
        hero.rest();
        for (int i = 0; i < 2; i++) {
            hero.step(2);
            hero.turnRight();
            hero.step(2);
            hero.turnLeft();
        }
        hero.rest(2);
        hero.step(3);
    }
}
