import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Dasher d = new Dasher();
        while (hero.canStep()) {
            d.cross(hero);
        }
    }
}

class Walker {
    void pause(Hero hero) {
        hero.rest(2);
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
