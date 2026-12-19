import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        while (hero.getX() < 7) {
            if (hero.isTrapAhead()) {
                hero.rest();
            } else {
                hero.step();
            }
        }
        while (!(hero.isDoorOpen(1) && hero.isDoorOpen(2))) {
            hero.rest();
        }
        while (hero.canStep()) {
            hero.step();
        }
    }
}
