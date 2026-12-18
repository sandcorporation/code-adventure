import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        while (hero.getX() < 40) {
            boolean wait = hero.isTrapAhead() || hero.isEnemyAhead();
            if (hero.getX() == 9 && hero.getTurn() % 5 != 0) {
                wait = true;
            }
            if (wait) {
                hero.rest(2);
            } else {
                hero.step();
            }
        }
    }
}
