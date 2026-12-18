import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 12; i++) {
            if (hero.isBlocked()) {
                hero.turnRight();
            }
            hero.step();
        }
    }
}
