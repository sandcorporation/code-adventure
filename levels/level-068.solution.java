import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(4);
        while (hero.isTrapAhead()) {
            hero.rest(2);
        }
        hero.step(4);
    }
}
