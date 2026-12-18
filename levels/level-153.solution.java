import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        List<Enemy> es = hero.scanList();
        boolean[] taken = new boolean[5];
        for (Enemy e : es) {
            taken[e.getY()] = true;
        }
        int lane = 1;
        while (taken[lane]) {
            lane++;
        }
        hero.step(lane - 1);
        hero.turn(Direction.LEFT);
        while (hero.canStep()) {
            hero.step();
        }
    }
}
