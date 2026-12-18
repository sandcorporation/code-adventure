import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(4);
        while (hero.isTrapAhead()) {
            hero.turnLeft();
            hero.turnRight();
        }
        hero.step(4);
    }
}
