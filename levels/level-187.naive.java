import kr.sandcorp.dungeon.*;
import java.util.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 8; i++) {
            while (hero.isEnemyAhead()) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
    }
}
