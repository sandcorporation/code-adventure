import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        int far = 5;
        int deep = 3;
        hero.step(far);
        hero.turn(Direction.RIGHT);
        hero.step(deep);
        hero.turn(Direction.RIGHT);
        hero.step(far);
    }
}
