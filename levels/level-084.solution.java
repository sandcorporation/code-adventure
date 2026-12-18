import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        int total = 0;
        while (hero.canStep()) {
            hero.step();
            total++;
        }
        hero.turn(Direction.RIGHT);
        int a = 0;
        while (hero.canStep()) {
            hero.step();
            a++;
        }
        hero.turn(Direction.RIGHT);
        hero.step(total - a);
    }
}
