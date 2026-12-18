import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Map<String, Strategy> actions = new HashMap<>();
        actions.put("run", h -> {
            while (h.canStep()) {
                while (h.isTrapAhead() || h.isEnemyAhead()) {
                    h.rest(2);
                }
                h.step();
            }
        });
        actions.put("left", h -> h.turn(Direction.LEFT));
        actions.put("right", h -> h.turn(Direction.RIGHT));
        String[] script = {"run", "right", "run", "left", "run"};
        for (String word : script) {
            actions.get(word).act(hero);
        }
    }
}
