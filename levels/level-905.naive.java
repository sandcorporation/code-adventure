import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        while (hero.canStep()) {
            if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            } else {
                if (hero.isEnemyAhead()) {
                    hero.turnLeft();
                    hero.turnRight();
                } else {
                    hero.step();
                }
            }
        }
        hero.turn(Direction.RIGHT);
        hero.step(2);
        hero.turn(Direction.RIGHT);
        while (hero.canStep()) {
            if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            } else {
                if (hero.isEnemyAhead()) {
                    hero.turnLeft();
                    hero.turnRight();
                } else {
                    hero.step();
                }
            }
        }
        hero.turn(Direction.LEFT);
        hero.step(2);
        hero.turn(Direction.LEFT);
        while (hero.canStep()) {
            if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            } else {
                if (hero.isEnemyAhead()) {
                    hero.turnLeft();
                    hero.turnRight();
                } else {
                    hero.step();
                }
            }
        }
    }
}
