import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(2);
        hero.cast("불꽃");
        hero.step(5);
    }
}
