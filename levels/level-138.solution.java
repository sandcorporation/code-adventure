import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void bend(Direction d) {
        hero.turn(d);
        hero.step(2);
        hero.turn(d);
    }

    int walkToWall() {
        int n = 0;
        while (hero.canStep()) {
            hero.step();
            n++;
        }
        return n;
    }

    @Override
    public void run() {
        int n = walkToWall();
        bend(Direction.RIGHT);
        hero.step(n);
        bend(Direction.LEFT);
        hero.step(n);
        bend(Direction.RIGHT);
        hero.step(n);
    }
}
