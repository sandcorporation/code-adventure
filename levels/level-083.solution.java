import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        int n = 0;
        while (hero.canStep()) {
            hero.step();
            n++;
        }
        hero.turn(Direction.RIGHT);
        hero.step(n);
        hero.turn(Direction.RIGHT);
        hero.step(n);
    }
}
