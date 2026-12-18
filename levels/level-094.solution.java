import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        boolean right = true;
        for (int i = 0; i < 5; i++) {
            hero.step(4);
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
        }
        hero.step(4);
    }
}
