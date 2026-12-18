import kr.sandcorp.dungeon.*;
import java.util.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(10);
        hero.turn(Direction.LEFT);
        hero.step(7);
    }
}
