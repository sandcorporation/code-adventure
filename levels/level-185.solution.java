import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Runner r = new Runner();
        r.go(hero);
        r.corner(hero);
        r.go(hero);
        r.corner(hero);
    }
}

class Walker {
    void go(Hero hero) {
        hero.step();
    }

    void corner(Hero hero) {
        hero.turn(Direction.RIGHT);
        hero.step();
    }
}

class Runner extends Walker {
    void go(Hero hero) {
        while (hero.canStep()) {
            hero.step();
        }
    }
}
