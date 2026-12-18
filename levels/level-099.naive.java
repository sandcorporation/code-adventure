import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        while (hero.canStep()) {
            if (hero.isTrapAhead()) {
                hero.rest();
                hero.rest();
            } else {
                if (hero.isEnemyAhead()) {
                    hero.rest();
                    hero.rest();
                } else {
                    hero.step();
                }
            }
        }
    }
}
