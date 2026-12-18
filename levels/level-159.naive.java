import kr.sandcorp.dungeon.*;
import java.util.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        walk(8);
        hero.turn(Direction.RIGHT);
        walk(6);
        hero.turn(Direction.RIGHT);
        walk(6);
        hero.turn(Direction.LEFT);
        walk(4);
    }

    void walk(int n) {
        for (int k = 0; k < n; k++) {
            while (hero.isEnemyAhead()) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
    }
}
