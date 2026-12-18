import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        int[] lens = new int[]{8, 6, 6, 4};
        Direction[] turns = new Direction[]{Direction.RIGHT, Direction.RIGHT, Direction.LEFT};
        for (int i = 0; i < turns.length; i++) {
            walk(lens[i]);
            hero.turn(turns[i]);
        }
        walk(lens[lens.length - 1]);
    }

    void walk(int n) {
        for (int k = 0; k < n; k++) {
            while (hero.isEnemyAhead()) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
    }
}
