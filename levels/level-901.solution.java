import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.turn(Direction.LEFT);
        hero.turn(Direction.RIGHT);
        hero.turn(Direction.LEFT);
        hero.turn(Direction.RIGHT);
        hero.turn(Direction.LEFT);
        hero.turn(Direction.RIGHT);
        hero.step(8);
        hero.turn(Direction.RIGHT);
        hero.step(6);
        hero.turn(Direction.RIGHT);
        hero.turn(Direction.LEFT);
        hero.turn(Direction.RIGHT);
        hero.step(4);
        hero.turn(Direction.RIGHT);
        hero.step(4);
        hero.turn(Direction.RIGHT);
        hero.step(2);
    }
}
