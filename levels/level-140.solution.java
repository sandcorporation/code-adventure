import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    boolean ready() {
        if (hero.isTrapAhead()) {
            return false;
        }
        if (hero.getX() == 6 && hero.getY() == 3) {
            return hero.getTurn() % 4 < 2;
        }
        return true;
    }

    void walk() {
        while (true) {
            while (!ready()) {
                hero.rest();
            }
            if (!hero.canStep()) {
                return;
            }
            hero.step();
        }
    }

    void bend(Direction d) {
        hero.turn(d);
        hero.step(2);
        hero.turn(d);
    }

    @Override
    public void run() {
        walk();
        bend(Direction.RIGHT);
        walk();
        bend(Direction.LEFT);
        walk();
        bend(Direction.RIGHT);
        walk();
    }
}
