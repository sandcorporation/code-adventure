import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    boolean doorSafe() {
        return hero.getTurn() % 4 != 2;
    }

    @Override
    public void run() {
        while (true) {
            while (!doorSafe()) {
                hero.rest();
            }
            hero.step();
        }
    }
}
