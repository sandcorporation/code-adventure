import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Map<String, Strategy> actions = new HashMap<>();
        actions.put("go", new Go());
        actions.put("right", new Right());
        actions.put("left", new Left());
        String[] script = {"go", "right", "go", "left", "go", "right", "go"};
        for (String word : script) {
            actions.get(word).act(hero);
        }
    }
}

class Go implements Strategy {
    public void act(Hero hero) {
        while (hero.canStep()) {
            hero.step();
        }
    }
}

class Right implements Strategy {
    public void act(Hero hero) {
        hero.turn(Direction.RIGHT);
    }
}

class Left implements Strategy {
    public void act(Hero hero) {
        hero.turn(Direction.LEFT);
    }
}
