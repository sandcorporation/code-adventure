import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        do {
            hero.step();
        } while (hero.canStep());
        hero.turnRight();
        do {
            hero.step();
        } while (hero.canStep());
        hero.turnLeft();
        do {
            hero.step();
        } while (hero.canStep());
    }
}
