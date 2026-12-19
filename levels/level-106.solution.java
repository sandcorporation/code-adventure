import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void uTurn() {
        hero.turn(Direction.LEFT);
        hero.turn(Direction.LEFT);
    }

    void dive() {
        hero.turn(Direction.RIGHT);
        while (hero.canStep()) {
            hero.step();
        }
        uTurn();
        while (hero.canStep()) {
            hero.step();
        }
        hero.turn(Direction.RIGHT);
    }

    @Override
    public void run() {
        while (hero.getX() < 6) {
            hero.step();
        }
        dive();
        while (hero.getX() < 13) {
            hero.step();
        }
        dive();
        while (hero.canStep()) {
            hero.step();
        }
    }
}
