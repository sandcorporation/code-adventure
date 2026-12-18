import kr.sandcorp.dungeon.*;

public class Solution extends Adventure {
    int walk() {
        int n = 0;
        while (hero.canStep()) {
            hero.step();
            n++;
        }
        return n;
    }

    @Override
    public void run() {
        walk();
        hero.turn(Direction.RIGHT);
        walk();
        hero.turn(Direction.LEFT);
        walk();
    }
}
