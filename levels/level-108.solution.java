import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void stair() {
        hero.step(2);
        hero.turn(Direction.RIGHT);
        hero.step(2);
        hero.turn(Direction.LEFT);
    }

    @Override
    public void run() {
        for (int i = 0; i < 3; i++) {
            stair();
        }
        hero.step(1);
    }
}
