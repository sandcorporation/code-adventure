import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Walker w = new Walker();
        w.go(hero);
        hero.turn(Direction.RIGHT);
        hero.step(2);
    }
}

class Walker {
    void go(Hero hero) {
        hero.step(6);
    }
}
