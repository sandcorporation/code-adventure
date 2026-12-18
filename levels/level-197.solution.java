import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(2);
        Map<String, Enemy> seen = hero.scanMap();
        while (seen.containsKey("m1")) {
            hero.rest(2);
            seen = hero.scanMap();
        }
        while (hero.canStep()) {
            hero.step();
        }
    }
}
