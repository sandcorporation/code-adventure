import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 3; i++) {
            hero.step(5);
            hero.turnRight();
            hero.rest();
        }
        hero.step(2);
    }
}
