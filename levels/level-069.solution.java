import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        while (true) {
            if (hero.isTrapAhead()) {
                break;
            }
            hero.step();
        }
        hero.turnLeft();
        hero.step();
        hero.turnRight();
        hero.step(2);
        hero.turnRight();
        hero.step();
        hero.turnLeft();
        hero.step(3);
    }
}
