import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Map<String, Direction> turns = new HashMap<>();
        turns.put("L", Direction.LEFT);
        turns.put("R", Direction.RIGHT);
        String[] route = {"R", "L"};
        for (String key : route) {
            while (hero.canStep()) {
                hero.step();
            }
            hero.turn(turns.get(key));
        }
        while (hero.canStep()) {
            hero.step();
        }
    }
}
