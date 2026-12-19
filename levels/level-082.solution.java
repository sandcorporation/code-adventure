import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        int far = 0;
        while (hero.canStep()) {
            hero.step();
            far++;
        }
        hero.turnRight();
        int deep = 0;
        while (hero.canStep()) {
            hero.step();
            deep++;
        }
        hero.turnRight();
        hero.step(far);
        hero.turnLeft();
        hero.step(deep);
    }
}
