import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        int n = 1;
        for (int i = 0; i < 4; i++) {
            hero.step(n);
            hero.turn(Direction.RIGHT);
            n++;
        }
        while (hero.getX() < 14) {
            boolean wait = hero.isTrapAhead() || hero.isEnemyAhead();
            if (hero.getX() == 10 && hero.getTurn() % 5 != 0) {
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
