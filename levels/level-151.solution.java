import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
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
