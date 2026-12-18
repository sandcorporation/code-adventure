import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void right(int n) {
        hero.step(n);
        hero.turn(Direction.RIGHT);
    }

    void left(int n) {
        hero.step(n);
        hero.turn(Direction.LEFT);
    }

    @Override
    public void run() {
        right(3);
        right(2);
        left(3);
        left(2);
        right(3);
        hero.step(2);
    }
}
