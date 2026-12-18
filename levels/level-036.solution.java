import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 3; i++) {
            hero.rest(2);
            hero.step(2);
        }
        for (int i = 0; i < 2; i++) {
            hero.turnRight();
            hero.step(3);
        }
    }
}
