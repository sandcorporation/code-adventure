import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    int dive() {
        int n = 0;
        while (hero.canStep()) {
            hero.step();
            n++;
        }
        for (int i = 0; i < 2; i++) {
            hero.turnLeft();
        }
        hero.step(n);
        hero.turnLeft();
        return n;
    }

    @Override
    public void run() {
        int total = 0;
        while (hero.canStep()) {
            hero.turnLeft();
            if (hero.canStep()) {
                total += dive();
            } else {
                hero.turnRight();
            }
            hero.step();
        }
        hero.answer(total * hero.ask());
        hero.step();
    }
}
