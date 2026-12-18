import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    void corner(int n) {
        for (int i = 0; i < n && hero.canStep(); i++) {
            hero.step();
        }
        hero.turn(Direction.RIGHT);
    }

    @Override
    public void run() {
        for (int i = 0; i < 10; i++) {
            corner(20);
        }
    }
}
