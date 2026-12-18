import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void corner(int n) {
        hero.step(n);
        hero.turn(Direction.RIGHT);
    }

    @Override
    public void run() {
        corner(4);
        corner(3);
        corner(2);
        hero.step(1);
    }
}
