import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        while (hero.getX() < 15) {
            if (hero.isTrapAhead() || hero.isEnemyAhead()) {
                hero.rest();
            } else {
                hero.step();
            }
        }
    }
}
