import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(2);
        for (int i = 0; i < 4; i++) {
            hero.rest(2);
        }
        hero.step(4);
    }
}
