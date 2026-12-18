import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        int n = 5;
        hero.step(n);
        hero.turn(Direction.RIGHT);
        hero.step(n);
        hero.turn(Direction.RIGHT);
        hero.step(n);
    }
}
