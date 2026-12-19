import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(2);
        hero.turn(Direction.RIGHT);
        hero.step(2);
        hero.turn(Direction.LEFT);
        hero.step(2);
        hero.turn(Direction.RIGHT);
        hero.step(2);
        hero.turn(Direction.LEFT);
        hero.step(2);
        hero.turn(Direction.RIGHT);
        hero.step(2);
    }
}
