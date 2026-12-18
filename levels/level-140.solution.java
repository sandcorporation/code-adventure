import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    boolean safe() {
        return hero.canStep() && !hero.isTrapAhead();
    }

    boolean doorSafe() {
        return hero.getTurn() % 4 != 2;
    }

    void walk(int n, int doorAt) {
        for (int i = 0; i < n; i++) {
            while (!safe() || (i == doorAt && !doorSafe())) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
    }

    void bend(Direction d) {
        hero.turn(d);
        walk(2, -1);
        hero.turn(d);
    }

    @Override
    public void run() {
        walk(8, -1);
        bend(Direction.RIGHT);
        walk(8, 3);
        bend(Direction.LEFT);
        walk(8, -1);
        bend(Direction.RIGHT);
        walk(8, -1);
    }
}
