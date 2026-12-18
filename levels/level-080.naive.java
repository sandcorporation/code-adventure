import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 200; i++) {
            if (hero.isTrapAhead()) {
                hero.rest(2);
            } else if (hero.isEnemyAhead()) {
                hero.rest(2);
            } else if (hero.canStep()) {
                hero.step();
            } else {
                hero.turnRight();
            }
        }
    }
}
