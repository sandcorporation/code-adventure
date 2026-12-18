import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(8);
        hero.turn(Direction.LEFT);
        hero.turn(Direction.LEFT);
        hero.step(4);
        hero.turn(Direction.LEFT);
        hero.step(2);
    }
}
