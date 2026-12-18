import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(1);
        hero.turn(Direction.RIGHT);
        hero.step(2);
        hero.turn(Direction.RIGHT);
        hero.step(3);
        hero.turn(Direction.RIGHT);
        hero.step(4);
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
    }
}
