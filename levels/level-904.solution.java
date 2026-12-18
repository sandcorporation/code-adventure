import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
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
        hero.step(3);
        hero.turnRight();
        for (int i = 0; i < 2; i++) {
            while (hero.canStep()) {
                if (hero.isTrapAhead()) {
                    hero.rest(2);
                } else if (hero.isEnemyAhead()) {
                    hero.rest(2);
                } else {
                    hero.step();
                }
            }
            hero.turnLeft();
            hero.step(2);
            hero.turnLeft();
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
            hero.step(2);
            hero.turnRight();
        }
    }
}
