import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 3; i++) {
            while (hero.canStep()) {
                if (hero.isTrapAhead()) {
                    hero.rest();
                    continue;
                }
                hero.step();
            }
            hero.turnRight();
        }
    }
}
