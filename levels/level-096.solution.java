import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        while (hero.getFacing() != Compass.NORTH) {
            hero.turnRight();
        }
        for (int i = 0; i < 6; i++) {
            while (hero.canStep()) {
                hero.step();
            }
            hero.turnRight();
            while (hero.canStep()) {
                hero.step();
            }
            hero.turnLeft();
        }
    }
}
