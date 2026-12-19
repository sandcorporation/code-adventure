import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(6);
        hero.turn(Direction.RIGHT);
        hero.step();
        hero.rest(3);
        hero.step(3);
        hero.turn(Direction.LEFT);
        hero.step(2);
        hero.rest(2);
        hero.step(4);
        hero.turn(Direction.RIGHT);
        hero.step(2);
    }
}
