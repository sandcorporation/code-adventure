import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        int far = 0;
        while (hero.canStep()) {
            hero.step();
            far++;
        }
        hero.turn(Direction.RIGHT);
        int deep = 0;
        while (hero.canStep()) {
            hero.step();
            deep++;
        }
        hero.turn(Direction.RIGHT);
        hero.step(far);
    }
}
