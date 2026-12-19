import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        int total = 0;
        while (hero.canStep()) {
            hero.step();
            total++;
        }
        hero.turnRight();
        int a = 0;
        while (hero.canStep()) {
            hero.step();
            a++;
        }
        hero.turnRight();
        hero.step(total - a);
        hero.turnLeft();
        hero.step(a);
    }
}
