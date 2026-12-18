import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    int twice(int n) {
        return n * 2;
    }

    @Override
    public void run() {
        hero.step(twice(2));
        hero.turn(Direction.RIGHT);
        hero.step(twice(3));
        hero.turn(Direction.LEFT);
        hero.step(twice(1));
    }
}
