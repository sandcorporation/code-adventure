import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        int a = 3;
        int b = 2;
        hero.step(a + b);
        hero.turn(Direction.RIGHT);
        hero.step(a);
        hero.turn(Direction.RIGHT);
        hero.step(b);
    }
}
