import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.turn(Direction.LEFT);
        hero.turn(Direction.RIGHT);
        hero.step(8);
    }
}
