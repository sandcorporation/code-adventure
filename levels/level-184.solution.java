import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Leg[] route = {
            new Leg(3, Direction.RIGHT),
            new Leg(2, Direction.LEFT),
            new Leg(3, Direction.RIGHT),
            new Leg(2, Direction.LEFT),
            new Leg(3, Direction.LEFT)
        };
        for (Leg leg : route) {
            leg.walk(hero);
        }
    }
}

class Leg {
    int n;
    Direction turn;

    Leg(int n, Direction turn) {
        this.n = n;
        this.turn = turn;
    }

    void walk(Hero hero) {
        hero.step(n);
        hero.turn(turn);
    }
}
