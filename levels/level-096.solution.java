import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        while (hero.getFacing() != Compass.NORTH) {
            hero.turnRight();
        }
        while (hero.canStep()) {
            hero.step();
        }
    }
}
