import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(9);
        hero.turn(Direction.LEFT);
        hero.turn(Direction.LEFT);
        hero.step(3);
        hero.turn(Direction.LEFT);
        hero.step(3);
    }
}
