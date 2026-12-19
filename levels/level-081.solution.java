import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        int n = hero.getShout();
        hero.step(n);
        hero.turnRight();
        hero.step(n);
        hero.turnLeft();
        hero.step(n);
    }
}
