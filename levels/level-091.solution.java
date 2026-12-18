import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(2);
        while (hero.getTurn() % 5 != 0) {
            hero.rest(2);
        }
        while (hero.canStep()) {
            hero.step();
        }
        hero.turnRight();
        while (hero.canStep()) {
            hero.step();
        }
    }
}
