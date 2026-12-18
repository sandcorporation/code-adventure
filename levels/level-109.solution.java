import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void stair(int n) {
        hero.step(n);
        hero.turn(Direction.RIGHT);
        hero.step(n);
        hero.turn(Direction.LEFT);
    }

    @Override
    public void run() {
        stair(1);
        stair(2);
        stair(3);
        hero.step(1);
    }
}
