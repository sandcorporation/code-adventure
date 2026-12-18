import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        List<Enemy> seen = new ArrayList<>();
        for (int k = 0; k < 3; k++) {
            for (Enemy e : hero.scanList()) {
                seen.add(e);
            }
            if (k < 2) {
                hero.step(4);
            }
        }
        boolean[] taken = new boolean[14];
        for (Enemy e : seen) {
            taken[e.getY()] = true;
        }
        int lane = 1;
        while (taken[lane]) {
            lane += 2;
        }
        hero.step(lane - hero.getY());
        hero.turn(Direction.LEFT);
        while (hero.canStep()) {
            hero.step();
        }
    }
}
