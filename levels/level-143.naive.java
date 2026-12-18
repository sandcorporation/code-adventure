import kr.sandcorp.dungeon.*;
import java.util.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 3; i++) {
            hero.step(6);
            hero.turn(Direction.RIGHT);
        }
        hero.step(4);
        hero.turn(Direction.RIGHT);
        hero.step(4);
        hero.turn(Direction.RIGHT);
        hero.step(2);
    }
}
