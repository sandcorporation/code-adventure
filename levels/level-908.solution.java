import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        int[] lens = new int[]{3, 3, 3};
        Direction[] turns = new Direction[]{Direction.RIGHT, Direction.LEFT, Direction.LEFT};
        List<Enemy> west = new ArrayList<>();
        List<Enemy> east = new ArrayList<>();
        for (int y = 1; y <= 9; y += 2) {
            for (Enemy e : hero.scanList()) {
                if (e.getX() < hero.getX()) {
                    west.add(e);
                } else {
                    east.add(e);
                }
            }
            if (y < 9) {
                hero.step(2);
            }
        }
        int lane = 1;
        while (hasSentry(east, lane)) {
            lane += 2;
        }
        hero.turnRight();
        hero.turnRight();
        hero.step(9 - lane);
        hero.turn(Direction.RIGHT);
        hero.step(3);
        holdOn();
        hero.step(5);
        for (int i = 0; i < turns.length; i++) {
            hero.turn(turns[i]);
            hero.step(lens[i]);
        }
    }

    void holdOn() {
        boolean danger = true;
        while (danger) {
            danger = false;
            for (Enemy e : hero.scan()) {
                if (e.getX() == hero.getX() + 1 && e.getY() == hero.getY() + 1) {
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
