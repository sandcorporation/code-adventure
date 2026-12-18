import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        int[] lens = new int[]{7, 5, 7, 3, 5, 1};
        for (int len : lens) {
            hero.step(len);
            hero.turn(Direction.RIGHT);
        }
    }
}
