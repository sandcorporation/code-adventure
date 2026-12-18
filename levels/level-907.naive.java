import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 8; i++) {
            if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
        hero.turn(Direction.RIGHT);
        for (int i = 0; i < 8; i++) {
            if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
        hero.turn(Direction.RIGHT);
        for (int i = 0; i < 8; i++) {
            if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
        hero.turn(Direction.RIGHT);
        for (int i = 0; i < 6; i++) {
            if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
        hero.turn(Direction.RIGHT);
        for (int i = 0; i < 6; i++) {
            if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
        hero.turn(Direction.RIGHT);
        for (int i = 0; i < 4; i++) {
            if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
        hero.turn(Direction.RIGHT);
        for (int i = 0; i < 4; i++) {
            if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
        hero.turn(Direction.RIGHT);
        for (int i = 0; i < 2; i++) {
            if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
        hero.turn(Direction.RIGHT);
        for (int i = 0; i < 2; i++) {
            if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
    }
}
