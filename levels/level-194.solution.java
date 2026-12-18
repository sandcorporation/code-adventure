import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(3);
        for (Enemy e : hero.scan()) {
            if (e.getKind().equals("skeleton")) {
                if (e.getX() < hero.getX()) {
                    hero.turn(Direction.RIGHT);
                } else {
                    hero.turn(Direction.LEFT);
                }
            }
        }
        hero.step(4);
    }
}
