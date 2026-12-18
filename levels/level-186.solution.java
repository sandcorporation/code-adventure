import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        SafeWalker w = new SafeWalker();
        while (hero.canStep()) {
            w.advance(hero);
        }
        hero.turn(Direction.RIGHT);
        while (hero.canStep()) {
            w.advance(hero);
        }
    }
}

class Walker {
    void advance(Hero hero) {
        hero.step();
    }

    void pause(Hero hero) {
        hero.rest(2);
    }
}

class SafeWalker extends Walker {
    @Override
    void advance(Hero hero) {
        while (hero.isTrapAhead()) {
            pause(hero);
        }
        super.advance(hero);
    }
}
