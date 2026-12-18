import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void onBlocked() {
        hero.turnRight();
    }

    @Override
    public void onTreasure() {
        hero.turnLeft();
    }

    @Override
    public void run() {
        hero.step(40);
    }
}
