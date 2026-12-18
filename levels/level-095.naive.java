import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        while (hero.canStep()) {
            if (hero.isTrapAhead()) {
                hero.rest(2);
            } else {
                if (hero.isEnemyAhead()) {
                    hero.rest(2);
                } else {
                    hero.step();
                }
            }
        }
    }
}
