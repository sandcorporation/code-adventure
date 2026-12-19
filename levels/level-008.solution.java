import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(5);
        hero.turn(Direction.LEFT);
        hero.step(4);
        hero.turn(Direction.LEFT);
        hero.step(5);
    }
}
