import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        for (int k = 0; k < 30; k++) {
            if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            } else if (hero.isEnemyAhead()) {
                hero.turnLeft();
                hero.turnRight();
            } else if (hero.canStep()) {
                hero.step();
            }
        }
        hero.turnRight();
        hero.step(3);
        hero.turnRight();
        for (int k = 0; k < 30; k++) {
            if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            } else if (hero.isEnemyAhead()) {
                hero.turnLeft();
                hero.turnRight();
            } else if (hero.canStep()) {
                hero.step();
            }
        }
        hero.turnLeft();
        hero.step();
        hero.turnLeft();
        for (int k = 0; k < 30; k++) {
            if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            } else if (hero.isEnemyAhead()) {
                hero.turnLeft();
                hero.turnRight();
            } else if (hero.canStep()) {
                hero.step();
            }
        }
        hero.turnRight();
        hero.step();
        hero.turnRight();
        for (int k = 0; k < 30; k++) {
            if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            } else if (hero.isEnemyAhead()) {
                hero.turnLeft();
                hero.turnRight();
            } else if (hero.canStep()) {
                hero.step();
            }
        }
        hero.turnLeft();
        hero.step();
        hero.turnLeft();
        for (int k = 0; k < 30; k++) {
            if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            } else if (hero.isEnemyAhead()) {
                hero.turnLeft();
                hero.turnRight();
            } else if (hero.canStep()) {
                hero.step();
            }
        }
    }
}
