import kr.sandcorp.dungeon.*;
import java.util.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(2);
        hero.turn(Direction.RIGHT);
        hero.step(7);
    }
}
