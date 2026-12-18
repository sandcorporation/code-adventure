import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        List<Enemy> es = hero.scanList();
        int lane = 1;
        while (hasSentry(es, lane)) {
            lane++;
        }
        hero.step(lane - 1);
        hero.turn(Direction.LEFT);
        while (hero.canStep()) {
            hero.step();
        }
    }

    boolean hasSentry(List<Enemy> es, int y) {
        for (int i = 0; i < es.size(); i++) {
            if (es.get(i).getY() == y) {
                return true;
            }
        }
        return false;
    }
}
