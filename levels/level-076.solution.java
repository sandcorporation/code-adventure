import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 3; i++) {
            while (hero.canStep()) {
                if (hero.isEnemyAhead()) {
                    hero.rest();
                } else {
                    hero.step();
                }
            }
            hero.turnRight();
        }
    }
}
