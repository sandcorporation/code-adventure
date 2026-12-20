import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        Map<String, Strategy> actions = new HashMap<>();
        actions.put("go", new Careful());
        actions.put("open", new Opener());
        actions.put("left", new Turn(Direction.LEFT));
        actions.put("right", new Turn(Direction.RIGHT));
        String[] script = {"go", "open", "go", "right", "go", "open", "go", "right", "go", "open", "go"};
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

class Opener implements Strategy {
    String[] gates = {"첫째 문", "둘째 문", "셋째 문"};
    int next = 0;

    public void act(Hero hero) {
        Map<String, String> book = hero.getSpellBook();
        for (String spell : book.keySet()) {
            if (hero.isBlocked() && book.get(spell).equals(gates[next])) {
                hero.cast(spell);
            }
        }
        next++;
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
