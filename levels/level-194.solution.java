import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        while (hero.canStep()) {
            hero.step();
        }
        for (Enemy e : hero.scan()) {
            if (e.getKind().equals("skeleton")) {
                if (e.getX() < hero.getX()) {
                    hero.turn(Direction.RIGHT);
                } else {
                    hero.turn(Direction.LEFT);
                }
            }
        }
        while (hero.canStep()) {
            hero.step();
        }
    }
}
