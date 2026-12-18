import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    boolean clear() {
        return hero.canStep() && !hero.isTrapAhead();
    }

    @Override
    public void run() {
        for (int i = 0; i < 8; i++) {
            while (!clear()) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
    }
}
