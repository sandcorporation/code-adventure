import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Map<String, Direction> turns = new HashMap<>();
        turns.put("L", Direction.LEFT);
        turns.put("R", Direction.RIGHT);
        hero.step(3);
        hero.turn(turns.get("R"));
        hero.step(2);
        hero.turn(turns.get("L"));
        hero.step(3);
    }
}
