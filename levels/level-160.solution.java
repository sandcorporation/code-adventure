import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        List<Enemy> west = new ArrayList<>();
        List<Enemy> east = new ArrayList<>();
        for (Enemy e : hero.scanList()) {
            if (e.getX() < hero.getX()) {
                west.add(e);
            } else {
                east.add(e);
            }
        }
        List<Enemy> side = east;
        Direction toward = Direction.LEFT;
        if (west.size() < east.size()) {
            side = west;
            toward = Direction.RIGHT;
        }
        int lane = 1;
        while (hasSentry(side, lane)) {
            lane++;
        }
        hero.step(lane - 1);
        hero.turn(toward);
        hero.step(6);
        holdOn();
        hero.step(3);
    }

    void holdOn() {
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
