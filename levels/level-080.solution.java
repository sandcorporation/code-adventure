import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        while (true) {
            while (hero.canStep()) {
                if (hero.isTrapAhead()) {
                    hero.turnLeft();
                    hero.turnRight();
                } else if (hero.isEnemyAhead()) {
                    hero.turnLeft();
                    hero.turnRight();
                } else {
                    hero.step();
                }
            }
            hero.turnRight();
        }
    }
}
