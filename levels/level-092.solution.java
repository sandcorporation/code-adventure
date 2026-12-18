import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        while (hero.getX() < 10) {
            if (hero.isTrapAhead() || hero.isEnemyAhead()) {
                hero.rest(2);
            } else {
                hero.step();
            }
        }
    }
}
