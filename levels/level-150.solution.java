import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        boolean[] taken = new boolean[8];
        for (Enemy e : hero.scan()) {
            taken[e.getX() / 4] = true;
        }
        int lane = 0;
        while (taken[lane]) {
            lane++;
        }
        hero.step(1 + 4 * lane);
        hero.turn(Direction.RIGHT);
        while (hero.canStep()) {
            hero.step();
        }
        hero.turn(Direction.LEFT);
        while (hero.canStep()) {
            hero.step();
        }
        hero.turn(Direction.RIGHT);
        while (hero.canStep()) {
            hero.step();
        }
    }
}
