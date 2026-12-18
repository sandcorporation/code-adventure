import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        String route = "WRWLWRW";
        for (int i = 0; i < route.length(); i++) {
            char c = route.charAt(i);
            if (c == 'W') {
                while (hero.canStep()) {
                    hero.step();
                }
            } else if (c == 'R') {
                hero.turn(Direction.RIGHT);
            } else if (c == 'L') {
                hero.turn(Direction.LEFT);
            }
        }
    }
}
