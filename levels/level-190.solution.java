import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Strategy patient = new Patient();
        for (int i = 0; i < 7; i++) {
            patient.act(hero);
        }
        hero.turn(Direction.RIGHT);
        for (int i = 0; i < 5; i++) {
            patient.act(hero);
        }
    }
}

class Patient implements Strategy {
    public void act(Hero hero) {
        while (hero.isTrapAhead()) {
            hero.turnLeft();
            hero.turnRight();
        }
        hero.step();
    }
}
