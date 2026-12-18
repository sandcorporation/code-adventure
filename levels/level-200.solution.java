import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Map<String, Strategy> actions = new HashMap<>();
        actions.put("go", new Careful());
        actions.put("left", h -> h.turn(Direction.LEFT));
        actions.put("right", h -> h.turn(Direction.RIGHT));
        String[] script = {
            "go", "go", "go", "go", "go", "go", "right", "go", "go", "go", "go", "left",
            "go", "go", "go", "go", "go", "right", "go", "go", "go", "go"
        };
        for (String word : script) {
            actions.get(word).act(hero);
        }
    }
}

class Walker {
    void pause(Hero hero) {
        hero.turnLeft();
        hero.turnRight();
    }
}

class Careful extends Walker implements Strategy {
    public void act(Hero hero) {
        while (hero.isTrapAhead() || hero.isEnemyAhead() || hero.isBlocked()) {
            pause(hero);
        }
        hero.step();
    }
}
