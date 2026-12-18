import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        boolean right = true;
        for (int i = 0; i < 20; i++) {
            for (int k = 0; k < 2; k++) {
                while (hero.canStep()) {
                    hero.step();
                }
                if (right) {
                    hero.turnRight();
                } else {
                    hero.turnLeft();
                }
            }
            right = !right;
        }
    }
}
