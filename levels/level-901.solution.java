import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.rest(2);
        hero.rest(2);
        hero.rest(2);
        hero.step(8);
        hero.turn(Direction.RIGHT);
        hero.step(6);
        hero.rest(2);
        hero.turn(Direction.RIGHT);
        hero.step(4);
        hero.turn(Direction.RIGHT);
        hero.step(4);
        hero.turn(Direction.RIGHT);
        hero.step(2);
    }
}
