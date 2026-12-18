import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(2);
        while (hero.getTurn() % 5 != 0) {
            hero.turnLeft();
            hero.turnRight();
        }
        hero.step(4);
    }
}
