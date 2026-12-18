import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    boolean doorSafe() {
        return hero.getTurn() % 4 != 2;
    }

    @Override
    public void run() {
        hero.step(2);
        while (!doorSafe()) {
            hero.turnLeft();
            hero.turnRight();
        }
        hero.step(6);
    }
}
