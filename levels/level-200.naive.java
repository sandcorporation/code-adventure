import kr.sandcorp.dungeon.*;
import java.util.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(7);
        hero.rest(4);
        hero.cast("불꽃");
        hero.step(2);
        hero.rest(2);
        hero.step(6);
        hero.rest(4);
        hero.turnRight();
        hero.step(3);
        hero.rest(4);
        hero.cast("불꽃");
        hero.cast("얼음");
        hero.step(6);
        hero.rest(4);
        hero.turnRight();
        hero.step(6);
        hero.rest(4);
        hero.cast("불꽃");
        hero.cast("얼음");
        hero.cast("번개");
        hero.step(8);
    }
}

