import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 12; i++) {
            int n = 1;
            switch (i % 3) {
                case 0:
                    n = 1;
                    break;
                case 1:
                    n = 2;
                    break;
                case 2:
                    n = 3;
                    break;
            }
            hero.step(n);
            if (i % 2 == 0) {
                hero.turn(Direction.RIGHT);
            } else {
                hero.turn(Direction.LEFT);
            }
        }
    }
}
