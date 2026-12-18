import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    boolean safe() {
        return !hero.isTrapAhead();
    }

    @Override
    public void run() {
        while (hero.canStep()) {
            while (!safe()) {
                hero.rest();
            }
            hero.step();
        }
    }
}
