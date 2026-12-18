import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void walk(int n) {
        hero.step(n);
    }

    void detour(int n) {
        hero.turn(Direction.RIGHT);
        walk(2);
        hero.turn(Direction.LEFT);
        walk(n);
        hero.turn(Direction.LEFT);
        walk(2);
        hero.turn(Direction.RIGHT);
    }

    @Override
    public void run() {
        walk(1);
        detour(4);
        walk(1);
    }
}
