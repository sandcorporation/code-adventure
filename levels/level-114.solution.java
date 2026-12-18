import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void corner(int n, Direction d) {
        for (int i = 0; i < n && hero.canStep(); i++) {
            hero.step();
        }
        hero.turn(d);
    }

    void stair(int n) {
        corner(n, Direction.RIGHT);
        corner(n, Direction.LEFT);
    }

    @Override
    public void run() {
        for (int i = 0; i < 10; i++) {
            stair(20);
        }
    }
}
