import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        int total = 0;
        while (hero.canStep()) {
            hero.step();
            total++;
        }
        int n = total / 3;
        hero.turnRight();
        hero.step(n * 2);
        hero.turnRight();
        hero.step(n);
        hero.turnLeft();
        hero.step(n);
    }
}
