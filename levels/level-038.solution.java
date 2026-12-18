import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(3);
        for (int i = 0; i < 3; i++) {
            hero.turnLeft();
            hero.turnRight();
            hero.turnRight();
            hero.step(2);
            hero.turnRight();
            hero.step(3);
            hero.turnLeft();
            hero.step(2);
            hero.turnLeft();
            hero.step(3);
        }
    }
}
