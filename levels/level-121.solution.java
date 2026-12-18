import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    int len() {
        int n = 0;
        while (hero.canStep()) {
            hero.step();
            n++;
        }
        return n;
    }

    @Override
    public void run() {
        int n = len();
        hero.turn(Direction.RIGHT);
        hero.step(n);
    }
}
