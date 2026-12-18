import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Strategy go = h -> {
            while (h.canStep()) {
                h.step();
            }
        };
        Strategy left = h -> h.turn(Direction.LEFT);
        Strategy right = h -> h.turn(Direction.RIGHT);
        Strategy[] plan = {go, left, go, right, go, left, go};
        for (Strategy s : plan) {
            s.act(hero);
        }
    }
}
