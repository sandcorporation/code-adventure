import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        while (true) {
            while (hero.canStep()) {
                if (hero.isTrapAhead()) {
                    hero.rest(2);
                } else if (hero.isEnemyAhead()) {
                    hero.rest(2);
                } else {
                    hero.step();
                }
            }
            hero.turnRight();
        }
    }
}
