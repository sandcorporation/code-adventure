import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    boolean trapSafe() {
        return hero.canStep() && !hero.isTrapAhead();
    }

    boolean doorSafe() {
        return hero.getTurn() % 4 != 2;
    }

    @Override
    public void run() {
        for (int i = 0; i < 12; i++) {
            while (!trapSafe() || (i == 5 && !doorSafe())) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
    }
}
