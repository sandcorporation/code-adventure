import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void walk() {
        while (hero.canStep()) {
            while (hero.isEnemyAhead()) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
    }

    @Override
    public void run() {
        Direction[] turns = new Direction[]{Direction.RIGHT, Direction.RIGHT, Direction.LEFT};
        for (int i = 0; i < turns.length; i++) {
            walk();
            hero.turn(turns[i]);
        }
        walk();
    }
}
