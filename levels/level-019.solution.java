import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(3);
        hero.turn(Direction.RIGHT);
        hero.turn(Direction.LEFT);
        hero.turn(Direction.RIGHT);
        hero.turn(Direction.LEFT);
        hero.turn(Direction.RIGHT);
        hero.step(5);
        hero.turn(Direction.LEFT);
        hero.step(2);
        hero.turn(Direction.LEFT);
        hero.step(2);
        hero.turn(Direction.RIGHT);
        hero.turn(Direction.RIGHT);
        hero.step(2);
        hero.turn(Direction.LEFT);
        hero.turn(Direction.LEFT);
        hero.turn(Direction.RIGHT);
        hero.step(3);
    }
}
