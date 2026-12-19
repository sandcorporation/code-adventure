import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        int n = hero.getShout();
        for (int i = 0; i < 9; i++) {
            hero.step(n);
            hero.turn(Direction.RIGHT);
            n--;
        }
    }
}
