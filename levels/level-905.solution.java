import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        int target = 10;
        boolean right = true;
        for (int row = 0; row < 3; row++) {
            while (hero.getX() != target) {
                boolean wait = hero.isTrapAhead() || hero.isEnemyAhead();
                if (hero.getY() == 3 && hero.getX() == 7 && hero.getTurn() % 5 != 0) {
                    wait = true;
                }
                if (wait) {
                    hero.turnLeft();
                    hero.turnRight();
                } else {
                    hero.step();
                }
            }
            if (right) {
                hero.turn(Direction.RIGHT);
                hero.step(2);
                hero.turn(Direction.RIGHT);
            } else {
                hero.turn(Direction.LEFT);
                hero.step(2);
                hero.turn(Direction.LEFT);
            }
            right = !right;
            target = 11 - target;
        }
    }
}
