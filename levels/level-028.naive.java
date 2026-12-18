import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.turn(Direction.LEFT);
        hero.turn(Direction.RIGHT);
        hero.step(2);
        hero.turn(Direction.LEFT);
        hero.turn(Direction.RIGHT);
        hero.step(2);
        hero.turn(Direction.LEFT);
        hero.turn(Direction.RIGHT);
        hero.step(2);
        hero.turn(Direction.LEFT);
        hero.turn(Direction.RIGHT);
        hero.step(2);
        hero.turn(Direction.LEFT);
        hero.turn(Direction.RIGHT);
        hero.step(2);
    }
}
