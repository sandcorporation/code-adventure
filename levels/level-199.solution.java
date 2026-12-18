import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Map<String, Strategy> actions = new HashMap<>();
        actions.put("run", new Run());
        actions.put("left", new Turn(Direction.LEFT));
        actions.put("right", new Turn(Direction.RIGHT));
        String[] script = {"run", "right", "run", "left", "run"};
        for (String word : script) {
            actions.get(word).act(hero);
        }
    }
}

class Run implements Strategy {
    public void act(Hero hero) {
        while (hero.canStep()) {
            while (hero.isTrapAhead() || hero.isEnemyAhead()) {
                hero.rest(2);
            }
            hero.step();
        }
    }
}

class Turn implements Strategy {
    Direction side;

    Turn(Direction side) {
        this.side = side;
    }

    public void act(Hero hero) {
        hero.turn(side);
    }
}
