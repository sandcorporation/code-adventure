import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Leg[] route = {
            new Leg(Direction.RIGHT),
            new Leg(Direction.LEFT),
            new Leg(Direction.RIGHT),
            new Leg(Direction.LEFT),
            new Leg(Direction.LEFT)
        };
        for (Leg leg : route) {
            leg.walk(hero);
        }
    }
}

class Leg {
    Direction turn;

    Leg(Direction turn) {
        this.turn = turn;
    }

    void walk(Hero hero) {
        while (hero.canStep()) {
            hero.step();
        }
        hero.turn(turn);
    }
}
