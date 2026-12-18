import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(6);
        hero.turn(Direction.RIGHT);
        hero.step(1);
        hero.turnLeft();
        hero.turnRight();
        hero.step(4);
    }
}
