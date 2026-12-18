import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        while (true) {
            while (hero.canStep()) {
                hero.step();
            }
            hero.turn(Direction.RIGHT);
        }
    }
}
