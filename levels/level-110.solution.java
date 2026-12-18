import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void right(int n) {
        for (int i = 0; i < n && hero.canStep(); i++) {
            hero.step();
        }
        hero.turn(Direction.RIGHT);
    }

    void left(int n) {
        for (int i = 0; i < n && hero.canStep(); i++) {
            hero.step();
        }
        hero.turn(Direction.LEFT);
    }

    @Override
    public void run() {
        right(20);
        right(20);
        left(20);
        left(20);
        right(20);
        hero.step(20);
    }
}
