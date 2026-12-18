import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        int[] lens = new int[]{6, 6, 6, 4, 4, 2};
        for (int i = 0; i < lens.length; i++) {
            hero.step(lens[i]);
            hero.turn(Direction.RIGHT);
        }
    }
}
