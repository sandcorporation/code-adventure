import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        int[] lens = new int[4];
        lens[0] = 2;
        lens[1] = 3;
        lens[2] = 2;
        lens[3] = 4;
        hero.step(lens[0]);
        hero.turn(Direction.RIGHT);
        hero.step(lens[1]);
        hero.turn(Direction.LEFT);
        hero.step(lens[2]);
        hero.turn(Direction.RIGHT);
        hero.step(lens[3]);
    }
}
