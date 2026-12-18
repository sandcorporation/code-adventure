import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void corner(int n, Direction d) {
        hero.step(n);
        hero.turn(d);
    }

    void stair(int n) {
        corner(n, Direction.RIGHT);
        corner(n, Direction.LEFT);
    }

    @Override
    public void run() {
        stair(2);
        stair(2);
        stair(3);
        hero.step(1);
    }
}
