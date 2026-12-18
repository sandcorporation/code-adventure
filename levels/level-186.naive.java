import kr.sandcorp.dungeon.*;
import java.util.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 7; i++) {
            while (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
        hero.turn(Direction.RIGHT);
        for (int i = 0; i < 4; i++) {
            while (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
    }
}
