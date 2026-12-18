import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 40; i++) {
            if (hero.isTrapAhead()) {
                hero.rest(2);
            } else {
                hero.step();
            }
        }
    }
}
