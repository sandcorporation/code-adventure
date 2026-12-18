import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        int n = 2;
        hero.step(n * 3);
        hero.turn(Direction.RIGHT);
        hero.step(n * 2);
        hero.turn(Direction.RIGHT);
        hero.step(n);
    }
}
