import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 12; i++) {
            switch (i % 2) {
                case 0:
                    while (hero.canStep()) {
                        hero.step();
                    }
                    hero.turn(Direction.RIGHT);
                    break;
                case 1:
                    while (hero.canStep()) {
                        hero.step();
                    }
                    hero.turn(Direction.LEFT);
                    break;
            }
        }
    }
}
