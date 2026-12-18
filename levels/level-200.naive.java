import kr.sandcorp.dungeon.*;
import java.util.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 6; i++) {
            while (hero.isTrapAhead() || hero.isEnemyAhead() || hero.isBlocked()) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
        hero.turn(Direction.RIGHT);
        for (int i = 0; i < 4; i++) {
            while (hero.isTrapAhead() || hero.isEnemyAhead() || hero.isBlocked()) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
        hero.turn(Direction.LEFT);
        for (int i = 0; i < 5; i++) {
            while (hero.isTrapAhead() || hero.isEnemyAhead() || hero.isBlocked()) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
        hero.turn(Direction.RIGHT);
        for (int i = 0; i < 4; i++) {
            while (hero.isTrapAhead() || hero.isEnemyAhead() || hero.isBlocked()) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
    }
}
