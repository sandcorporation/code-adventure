import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    int triple(int n) {
        return n * 3;
    }

    @Override
    public void run() {
        hero.step(triple(1));
        hero.turn(Direction.RIGHT);
        hero.step(triple(2));
        hero.turn(Direction.LEFT);
        hero.step(triple(1));
    }
}
