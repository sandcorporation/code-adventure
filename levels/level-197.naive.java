import kr.sandcorp.dungeon.*;
import java.util.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(2);
        while (hero.isEnemyAhead()) {
            hero.rest(2);
        }
        hero.step(7);
    }
}
