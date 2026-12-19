import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 12; i++) {
            int len = 0;
            switch (i % 3) {
                case 0:
                    len = 1;
                    break;
                case 1:
                    len = 2;
                    break;
                case 2:
                    len = 3;
                    break;
            }
            hero.step(len);
            if (i % 2 == 0) {
                hero.turn(Direction.RIGHT);
            } else {
                hero.turn(Direction.LEFT);
            }
        }
    }
}
