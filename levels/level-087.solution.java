import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        int n = 1;
        for (int i = 0; i < 5; i++) {
            hero.step(n);
            hero.turn(Direction.RIGHT);
            n++;
        }
    }
}
