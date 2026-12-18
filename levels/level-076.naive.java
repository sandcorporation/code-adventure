import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 60; i++) {
            if (hero.isEnemyAhead()) {
                hero.turnLeft();
                hero.turnRight();
            } else if (hero.canStep()) {
                hero.step();
            } else {
                hero.turnRight();
            }
        }
    }
}
