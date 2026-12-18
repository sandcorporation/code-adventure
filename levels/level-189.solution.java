import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Strategy[] plan = {
            new Straight(), new TurnRight(), new TurnLeft(), new TurnRight(), new TurnLeft()
        };
        for (Strategy s : plan) {
            s.act(hero);
        }
    }
}

class Straight implements Strategy {
    public void act(Hero hero) {
        while (hero.canStep()) {
            hero.step();
        }
    }
}

class TurnRight implements Strategy {
    public void act(Hero hero) {
        hero.turn(Direction.RIGHT);
        while (hero.canStep()) {
            hero.step();
        }
    }
}

class TurnLeft implements Strategy {
    public void act(Hero hero) {
        hero.turn(Direction.LEFT);
        while (hero.canStep()) {
            hero.step();
        }
    }
}
