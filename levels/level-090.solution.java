import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        while (hero.getX() < 9) {
            hero.step();
        }
        hero.turnRight();
        while (hero.getY() < 5) {
            hero.step();
        }
        hero.turnRight();
        while (hero.getX() > 3) {
            hero.step();
        }
    }
}
