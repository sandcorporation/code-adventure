import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        while (hero.getX() < 14) {
            boolean wait = hero.isTrapAhead() || hero.isEnemyAhead();
            if (hero.getX() == 9 && hero.getTurn() % 5 != 0) {
                wait = true;
            }
            if (wait) {
                hero.turnLeft();
                hero.turnRight();
            } else {
                hero.step();
            }
        }
    }
}
