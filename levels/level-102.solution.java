import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void walk(int n) {
        hero.step(n);
    }

    @Override
    public void run() {
        walk(4);
        hero.turn(Direction.LEFT);
        walk(2);
        hero.turn(Direction.LEFT);
        walk(4);
        hero.turn(Direction.RIGHT);
        walk(2);
    }
}
