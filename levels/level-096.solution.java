import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        while (hero.getFacing() != Compass.NORTH) {
            hero.turnRight();
        }
        hero.step(5);
    }
}
