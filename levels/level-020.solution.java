import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(4);
        hero.turn(Direction.RIGHT);
        hero.step(4);
        hero.turn(Direction.LEFT);
        hero.turn(Direction.LEFT);
        hero.rest(2);
        hero.turn(Direction.RIGHT);
        hero.step(6);
        hero.turn(Direction.LEFT);
        hero.step(3);
        hero.turn(Direction.RIGHT);
        hero.turn(Direction.RIGHT);
        hero.step(3);
        hero.turn(Direction.LEFT);
        hero.step(4);
        hero.rest(2);
        hero.rest(2);
        hero.turn(Direction.RIGHT);
        hero.step(5);
    }
}
