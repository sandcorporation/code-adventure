import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    boolean safe() {
        return hero.canStep() && !hero.isTrapAhead();
    }

    @Override
    public void run() {
        for (int i = 0; i < 9; i++) {
            while (!safe()) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
    }
}
