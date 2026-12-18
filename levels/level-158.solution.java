import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        boolean[] taken = new boolean[6];
        for (Enemy e : hero.scan()) {
            taken[e.getY()] = true;
        }
        int lane = 1;
        while (taken[lane]) {
            lane++;
        }
        hero.step(lane - 1);
        hero.turn(Direction.LEFT);
        hero.step(4);
        boolean danger = true;
        while (danger) {
            danger = false;
            for (Enemy e : hero.scan()) {
                if (e.getX() == hero.getX() + 1 && e.getY() == hero.getY() - 1) {
                    danger = true;
                }
            }
            if (danger) {
                hero.turnLeft();
                hero.turnRight();
            }
        }
        while (hero.canStep()) {
            hero.step();
        }
    }
}
