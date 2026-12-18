import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        String[] plan = new String[] {
            "run", "right", "run", "right", "run", "left", "run"
        };
        for (String word : plan) {
            if (word.equals("run")) {
                while (hero.canStep()) {
                    hero.step();
                }
            } else if (word.equals("right")) {
                hero.turn(Direction.RIGHT);
            } else if (word.equals("left")) {
                hero.turn(Direction.LEFT);
            }
        }
    }
}
