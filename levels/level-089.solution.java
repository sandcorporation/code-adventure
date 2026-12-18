import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.turn(Direction.RIGHT);
        while (hero.getY() != 3) {
            hero.step();
        }
        hero.turn(Direction.LEFT);
        while (hero.canStep()) {
            hero.step();
        }
    }
}
