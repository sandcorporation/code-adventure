import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(2);
        Map<String, Enemy> seen = hero.scanMap();
        while (seen.containsKey("m1")) {
            hero.turnLeft();
            hero.turnRight();
            seen = hero.scanMap();
        }
        hero.step(7);
    }
}
