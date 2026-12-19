import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(3);
        hero.turn(Direction.RIGHT);
        hero.step(4);
    }
}
