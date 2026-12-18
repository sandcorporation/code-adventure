import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 5; i++) {
            switch (i % 2) {
                case 0:
                    hero.step(3);
                    hero.turn(Direction.RIGHT);
                    break;
                case 1:
                    hero.step(2);
                    hero.turn(Direction.LEFT);
                    break;
            }
        }
    }
}
