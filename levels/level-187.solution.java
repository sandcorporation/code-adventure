import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Dasher d = new Dasher();
        for (int i = 0; i < 8; i++) {
            d.cross(hero);
        }
    }
}

class Walker {
    void pause(Hero hero) {
        hero.turnLeft();
        hero.turnRight();
    }
}

class Dasher extends Walker {
    void cross(Hero hero) {
        while (hero.isEnemyAhead()) {
            pause(hero);
        }
        hero.step();
    }
}
