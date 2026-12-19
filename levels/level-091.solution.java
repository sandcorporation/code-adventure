import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        while (hero.getX() < 5) {
            hero.step();
        }
        while (hero.getTurn() % 5 != 0) {
            hero.rest();
        }
        while (hero.canStep()) {
            hero.step();
        }
        hero.turnRight();
        while (hero.canStep()) {
            hero.step();
        }
        hero.turnLeft();
        while (hero.canStep()) {
            hero.step();
        }
    }
}
