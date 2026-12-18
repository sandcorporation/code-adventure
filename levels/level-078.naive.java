import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        for (int k = 0; k < 12; k++) {
            if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            } else if (hero.canStep()) {
                hero.step();
            }
        }
        hero.turnRight();
        hero.step(2);
        hero.turnRight();
        for (int k = 0; k < 12; k++) {
            if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            } else if (hero.canStep()) {
                hero.step();
            }
        }
        hero.turnLeft();
        hero.step(2);
        hero.turnLeft();
        for (int k = 0; k < 12; k++) {
            if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            } else if (hero.canStep()) {
                hero.step();
            }
        }
        hero.turnRight();
        hero.step(2);
        hero.turnRight();
        for (int k = 0; k < 12; k++) {
            if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            } else if (hero.canStep()) {
                hero.step();
            }
        }
    }
}
