import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        SafeWalker w = new SafeWalker();
        for (int i = 0; i < 7; i++) {
            w.advance(hero);
        }
        hero.turn(Direction.RIGHT);
        for (int i = 0; i < 4; i++) {
            w.advance(hero);
        }
    }
}

class Walker {
    void advance(Hero hero) {
        hero.step();
    }

    void pause(Hero hero) {
        hero.turnLeft();
        hero.turnRight();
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
