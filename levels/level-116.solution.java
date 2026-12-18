import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void walk(int n) {
        for (int i = 0; i < n && hero.canStep(); i++) {
            hero.step();
        }
    }

    void detour(int n) {
        hero.turn(Direction.RIGHT);
        walk(20);
        hero.turn(Direction.LEFT);
        walk(n);
        hero.turn(Direction.LEFT);
        walk(20);
        hero.turn(Direction.RIGHT);
    }

    @Override
    public void run() {
        walk(20);
        detour(20);
        walk(20);
        detour(20);
        walk(20);
    }
}
