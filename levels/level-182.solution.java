import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Mover m = new Mover();
        m.forward(hero);
        hero.turn(Direction.RIGHT);
        m.forward(hero);
        hero.turn(Direction.LEFT);
        m.forward(hero);
    }
}

class Mover {
    void forward(Hero hero) {
        while (hero.canStep()) {
            hero.step();
        }
    }
}
