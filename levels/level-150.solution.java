import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        boolean[] taken = new boolean[10];
        for (Enemy e : hero.scan()) {
            taken[e.getX()] = true;
        }
        int lane = 3;
        while (taken[lane]) {
            lane += 2;
        }
        hero.step(lane - 1);
        hero.turn(Direction.RIGHT);
        hero.step(6);
    }
}
