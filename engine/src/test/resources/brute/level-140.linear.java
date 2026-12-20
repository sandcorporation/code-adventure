import kr.sandcorp.dungeon.*;

public class Brute extends Adventure {
    @Override
    public void run() {
        while (hero.canStep()) {
            hero.step();
        }
        for (int n = 0; n < 1000; n++) {
            hero.answer(n);
            if (hero.canStep()) {
                hero.step();
            }
        }
    }
}
