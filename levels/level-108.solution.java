import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void stair() {
        while (hero.canStep()) {
            hero.step();
        }
        hero.turn(Direction.RIGHT);
        while (hero.canStep()) {
            hero.step();
        }
        hero.turn(Direction.LEFT);
    }

    @Override
    public void run() {
        for (int i = 0; i < 10; i++) {
            stair();
        }
    }
}
