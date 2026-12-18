import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        String[] plan = new String[] {
            "go", "go", "go", "right", "go", "go", "go", "go",
            "right", "go", "go", "left", "go", "go", "go"
        };
        for (String word : plan) {
            if (word.equals("go")) {
                hero.step();
            } else if (word.equals("right")) {
                hero.turn(Direction.RIGHT);
            } else if (word.equals("left")) {
                hero.turn(Direction.LEFT);
            }
        }
    }
}
