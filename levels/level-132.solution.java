import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    boolean doorSafe(int phase) {
        return (hero.getTurn() + phase) % 4 != 2;
    }

    @Override
    public void run() {
        hero.step(2);
        while (!doorSafe(0)) {
            hero.rest(2);
        }
        hero.step(4);
        while (!doorSafe(2)) {
            hero.rest(2);
        }
        hero.step(4);
        while (!doorSafe(0)) {
            hero.rest(2);
        }
        while (true) {
            hero.step();
        }
    }
}
