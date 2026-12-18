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
        hero.step(1);
    }

    void corner(Hero hero) {
        hero.turn(Direction.RIGHT);
        hero.step(1);
    }
}

class Runner extends Walker {
    @Override
    void go(Hero hero) {
        hero.step(3);
    }
}
