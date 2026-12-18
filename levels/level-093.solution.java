import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        while (hero.canStep() && !hero.isTrapAhead()) {
            hero.step();
        }
        hero.turn(Direction.RIGHT);
        while (hero.canStep()) {
            hero.step();
        }
    }
}
