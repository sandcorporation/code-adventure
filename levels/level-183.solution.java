import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Walker a = new Walker(3);
        Walker b = new Walker(2);
        Walker c = new Walker(4);
        Walker d = new Walker(2);
        a.go(hero);
        hero.turn(Direction.RIGHT);
        b.go(hero);
        hero.turn(Direction.LEFT);
        c.go(hero);
        hero.turn(Direction.RIGHT);
        d.go(hero);
    }
}

class Walker {
    int n;

    Walker(int n) {
        this.n = n;
    }

    void go(Hero hero) {
        hero.step(n);
    }
}
