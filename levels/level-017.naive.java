import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.rest(2);
        hero.step();
        hero.step();
        hero.step();
        hero.step();
        hero.step();
        hero.step();
        hero.step();
        hero.step();
    }
}
