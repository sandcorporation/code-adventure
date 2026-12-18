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
        hero.step(3);
    }
}

class TurnRight implements Strategy {
    public void act(Hero hero) {
        hero.turn(Direction.RIGHT);
        hero.step(3);
    }
}

class TurnLeft implements Strategy {
    public void act(Hero hero) {
        hero.turn(Direction.LEFT);
        hero.step(3);
    }
}
