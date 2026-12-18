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
        hero.step(2);
        hero.turn(Direction.RIGHT);
        for (int i = 0; i < 8; i++) {
            if (hero.getTurn() % 4 == 2) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
        hero.turn(Direction.LEFT);
        hero.step(2);
        hero.turn(Direction.LEFT);
        for (int i = 0; i < 8; i++) {
            if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
        hero.turn(Direction.RIGHT);
        hero.step(2);
        hero.turn(Direction.RIGHT);
        hero.step(8);
    }
}
