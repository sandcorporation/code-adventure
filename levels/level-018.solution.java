import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(2);
        hero.rest();
        hero.step(4);
        hero.turn(Direction.RIGHT);
        hero.step(4);
        hero.turn(Direction.LEFT);
        hero.step();
        hero.rest();
        hero.step(5);
        hero.turn(Direction.RIGHT);
        hero.step(2);
    }
}
