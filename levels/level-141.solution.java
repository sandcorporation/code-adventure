import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        int[] lens = new int[]{3, 2, 3};
        hero.step(lens[0]);
        hero.turn(Direction.RIGHT);
        hero.step(lens[1]);
        hero.turn(Direction.LEFT);
        hero.step(lens[2]);
    }
}
