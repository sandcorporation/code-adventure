import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(3);
        hero.rest(2);
        hero.rest(2);
        hero.step(6);
    }
}
