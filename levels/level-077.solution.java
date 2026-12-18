import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        while (hero.canStep()) {
            if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
                continue;
            }
            hero.step();
        }
    }
}
