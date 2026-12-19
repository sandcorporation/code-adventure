import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void onBlocked() {
        hero.turnLeft();
    }

    @Override
    public void onTreasure() {
        hero.turnLeft();
        hero.turnLeft();
    }

    @Override
    public void run() {
        hero.step(80);
    }
}
