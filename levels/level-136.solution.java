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
        for (int i = 0; i < 2; i++) {
            hero.turn(Direction.RIGHT);
            hero.step(n);
        }
        hero.turn(Direction.RIGHT);
        for (int k = n - 2; k >= 2; k -= 2) {
            hero.step(k);
            hero.turn(Direction.RIGHT);
            hero.step(k);
            hero.turn(Direction.RIGHT);
        }
    }
}
