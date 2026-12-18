import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Map<String, Strategy> actions = new HashMap<>();
        actions.put("go", h -> {
            while (h.isTrapAhead() || h.isEnemyAhead()) {
                h.turnLeft();
                h.turnRight();
            }
            h.step();
        });
        actions.put("left", h -> h.turn(Direction.LEFT));
        actions.put("right", h -> h.turn(Direction.RIGHT));
        String[] script = {
            "go", "go", "go", "go", "right", "go", "go", "go",
            "left", "go", "go", "go", "go", "go"
        };
        for (String word : script) {
            actions.get(word).act(hero);
        }
    }
}
