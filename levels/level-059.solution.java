import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 70; i++) {
            hero.turnRight();
            if (hero.canStep()) {
                hero.step();
            } else {
                hero.turnLeft();
                if (hero.canStep()) {
                    hero.step();
                } else {
                    hero.turnLeft();
                    if (hero.canStep()) {
                        hero.step();
                    } else {
                        hero.turnLeft();
                        hero.step();
                    }
                }
            }
        }
    }
}
