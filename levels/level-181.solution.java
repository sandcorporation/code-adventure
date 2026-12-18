import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Walker w = new Walker();
        w.go(hero);
        hero.turn(Direction.RIGHT);
        w.go(hero);
    }
}

class Walker {
    void go(Hero hero) {
        while (hero.canStep()) {
            hero.step();
        }
    }
}
