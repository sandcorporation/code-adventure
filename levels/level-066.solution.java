import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        while (hero.canStep()) {
            hero.step();
        }
        hero.turnLeft();
        hero.turnLeft();
        while (hero.canStep()) {
            hero.step();
        }
    }
}
