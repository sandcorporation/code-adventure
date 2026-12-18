import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void stair(int n) {
        hero.step(n);
        hero.turn(Direction.RIGHT);
        hero.step(n);
        hero.turn(Direction.LEFT);
    }

    @Override
    public void run() {
        for (int k = 1; k <= 10; k++) {
            stair(k);
        }
    }
}
