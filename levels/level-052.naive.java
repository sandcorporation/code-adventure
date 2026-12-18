import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(1);
        hero.rest(4);
        hero.step(5);
    }
}
