import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Strategy go = new Go();
        Strategy left = new Turn(Direction.LEFT);
        Strategy right = new Turn(Direction.RIGHT);
        Strategy[] plan = {go, left, go, right, go, left, go};
        for (Strategy s : plan) {
            s.act(hero);
        }
    }
}

class Go implements Strategy {
    public void act(Hero hero) {
        while (hero.canStep()) {
            hero.step();
        }
    }
}

class Turn implements Strategy {
    Direction side;

    Turn(Direction side) {
        this.side = side;
    }

    public void act(Hero hero) {
        hero.turn(side);
    }
}
