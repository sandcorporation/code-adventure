import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        int[] lens = new int[]{3, 2, 3, 2, 3, 2, 3};
        boolean right = true;
        for (int len : lens) {
            hero.step(len);
            if (right) {
                hero.turn(Direction.RIGHT);
            } else {
                hero.turn(Direction.LEFT);
            }
            right = !right;
        }
    }
}
