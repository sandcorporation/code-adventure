import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(5);
        hero.turn(Direction.RIGHT);
        hero.step(3);
        hero.turn(Direction.RIGHT);
        hero.step(2);
    }
}
