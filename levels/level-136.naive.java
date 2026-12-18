import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(8);
        hero.turn(Direction.RIGHT);
        hero.step(8);
        hero.turn(Direction.RIGHT);
        hero.step(8);
        hero.turn(Direction.RIGHT);
        hero.step(6);
        hero.turn(Direction.RIGHT);
        hero.step(6);
        hero.turn(Direction.RIGHT);
        hero.step(4);
        hero.turn(Direction.RIGHT);
        hero.step(4);
        hero.turn(Direction.RIGHT);
        hero.step(2);
        hero.turn(Direction.RIGHT);
        hero.step(2);
    }
}
