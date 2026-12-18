import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Strategy patient = new Patient();
        while (hero.canStep()) {
            patient.act(hero);
        }
        hero.turn(Direction.RIGHT);
        while (hero.canStep()) {
            patient.act(hero);
        }
    }
}

class Patient implements Strategy {
    public void act(Hero hero) {
        while (hero.isTrapAhead()) {
            hero.rest(2);
        }
        hero.step();
    }
}
