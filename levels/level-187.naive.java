import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step();
        hero.rest(2);
        hero.step(21);
    }
}
