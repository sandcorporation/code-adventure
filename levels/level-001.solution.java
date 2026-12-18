import kr.sandcorp.dungeon.*;
import java.util.*;

public class Solution extends Adventure {
    @Override
    public void run() {
        hero.step(3);
        hero.turn(Direction.RIGHT);
        hero.step(2);
    }
}
