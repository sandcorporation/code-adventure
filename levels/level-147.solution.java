import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        int[] lens = new int[]{3, 2, 2, 3, 5, 2, 2, 3};
        Direction[] turns = new Direction[]{Direction.RIGHT, Direction.RIGHT, Direction.LEFT, Direction.LEFT, Direction.LEFT, Direction.RIGHT, Direction.RIGHT};
        for (int i = 0; i < turns.length; i++) {
            hero.step(lens[i]);
            hero.turn(turns[i]);
        }
        hero.step(lens[lens.length - 1]);
    }
}
