import kr.sandcorp.dungeon.*;
import java.util.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(2);
        hero.turn(Direction.LEFT);
        hero.step(6);
        hero.turnLeft();
        hero.turnRight();
        hero.step(3);
    }
}
