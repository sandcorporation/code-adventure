import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.rest(2);
        hero.turn(Direction.RIGHT);
        hero.step(2);
        hero.turn(Direction.LEFT);
        hero.step(2);
        hero.rest(2);
        hero.turn(Direction.RIGHT);
        hero.step(2);
        hero.turn(Direction.LEFT);
        hero.step(2);
        hero.rest(2);
        hero.turn(Direction.RIGHT);
        hero.step(2);
        hero.turn(Direction.LEFT);
        hero.step(2);
        hero.rest(2);
        hero.turn(Direction.LEFT);
        hero.step(2);
        hero.turn(Direction.RIGHT);
        hero.step(2);
        hero.rest(2);
        hero.turn(Direction.LEFT);
        hero.step(2);
        hero.turn(Direction.RIGHT);
        hero.step(2);
    }
}
