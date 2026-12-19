import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(7);
        hero.turn(Direction.RIGHT);
        hero.step();
        hero.rest();
        hero.step(5);
        hero.turn(Direction.LEFT);
        hero.step(3);
        hero.rest(3);
        hero.step(4);
        hero.turn(Direction.RIGHT);
        hero.step(4);
    }
}
