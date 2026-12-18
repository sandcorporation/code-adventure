import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Strategy s = new GoStraight();
        s.act(hero);
        hero.turn(Direction.LEFT);
        hero.step(2);
    }
}

class GoStraight implements Strategy {
    public void act(Hero hero) {
        hero.step(6);
    }
}
