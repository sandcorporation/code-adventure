import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 20; i++) {
            if (hero.isEnemyAhead()) {
                hero.rest(2);
            } else {
                hero.step();
            }
        }
    }
}
