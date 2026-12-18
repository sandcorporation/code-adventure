import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    boolean clear() {
        return hero.canStep() && !hero.isTrapAhead();
    }

    @Override
    public void run() {
        while (hero.canStep()) {
            while (!clear()) {
                hero.rest();
            }
            hero.step();
        }
    }
}
