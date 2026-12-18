import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Mover m = new Mover();
        m.forward(hero, 4);
        hero.turn(Direction.RIGHT);
        m.forward(hero, 3);
        hero.turn(Direction.LEFT);
        m.forward(hero, 3);
    }
}

class Mover {
    void forward(Hero hero, int n) {
        hero.step(n);
    }
}
