import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Walker a = new Walker(Direction.RIGHT);
        Walker b = new Walker(Direction.LEFT);
        Walker c = new Walker(Direction.RIGHT);
        Walker d = new Walker(Direction.RIGHT);
        a.go(hero);
        b.go(hero);
        c.go(hero);
        d.go(hero);
    }
}

class Walker {
    Direction turn;

    Walker(Direction turn) {
        this.turn = turn;
    }

    void go(Hero hero) {
        while (hero.canStep()) {
            hero.step();
        }
        hero.turn(turn);
    }
}
