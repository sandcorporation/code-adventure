import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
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
        hero.turn(Direction.LEFT);
        hero.turn(Direction.LEFT);
        hero.step(n / 2);
        hero.turn(Direction.LEFT);
        hero.step(2);
    }
}
