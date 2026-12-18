import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        int[] gates = new int[]{5, 10};
        int[] sides = new int[]{-1, 1};
        for (int i = 0; i < gates.length; i++) {
            hero.step(gates[i] - hero.getX());
            cross(sides[i]);
        }
        while (hero.canStep()) {
            hero.step();
        }
    }

    void cross(int side) {
        boolean danger = true;
        while (danger) {
            danger = false;
            for (Enemy e : hero.scan()) {
                if (e.getX() == hero.getX() + 1 && e.getY() == hero.getY() + side) {
                    danger = true;
                }
            }
            if (danger) {
                hero.turnLeft();
                hero.turnRight();
            }
        }
        hero.step(2);
    }
}
