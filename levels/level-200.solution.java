import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Map<String, Strategy> actions = new HashMap<>();
        actions.put("go", new Careful());
        actions.put("left", h -> h.turn(Direction.LEFT));
        actions.put("right", h -> h.turn(Direction.RIGHT));
        String[] script = {"go", "right", "go", "left", "go", "right", "go"};
        for (String word : script) {
            actions.get(word).act(hero);
        }
    }
}

class Walker {
    void pause(Hero hero) {
        hero.rest(2);
    }
}

class Careful extends Walker implements Strategy {
    public void act(Hero hero) {
        int blocked = 0;
        while (blocked < 2) {
            if (hero.isTrapAhead() || hero.isEnemyAhead()) {
                pause(hero);
            } else if (hero.isBlocked()) {
                pause(hero);
                blocked++;
            } else {
                hero.step();
                blocked = 0;
            }
        }
    }
}
