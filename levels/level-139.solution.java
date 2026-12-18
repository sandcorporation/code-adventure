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
        while (true) {
            while (!trapSafe() || (hero.getX() == 6 && !doorSafe())) {
                hero.rest();
            }
            hero.step();
        }
    }
}
