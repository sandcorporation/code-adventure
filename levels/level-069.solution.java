import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        while (true) {
            if (hero.isTrapAhead()) {
                hero.rest();
            } else if (hero.canStep()) {
                hero.step();
            } else {
                break;
            }
        }
        hero.turnRight();
        while (true) {
            if (hero.isTrapAhead()) {
                hero.rest();
            } else if (hero.canStep()) {
                hero.step();
            } else {
                break;
            }
        }
    }
}
