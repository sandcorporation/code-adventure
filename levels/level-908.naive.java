import kr.sandcorp.dungeon.*;
import java.util.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(4);
        hero.turn(Direction.LEFT);
        hero.step(3);
        hero.turnLeft();
        hero.turnRight();
        hero.step(5);
        hero.turn(Direction.RIGHT);
        hero.step(3);
        hero.turn(Direction.LEFT);
        hero.step(3);
        hero.turn(Direction.LEFT);
        hero.step(3);
    }
}
