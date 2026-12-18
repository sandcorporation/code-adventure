import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 12; i++) {
            if (hero.isTrapAhead()) {
                hero.turnLeft();
                hero.turnRight();
            }
            if (i == 5 && hero.getTurn() % 4 == 2) {
                hero.turnLeft();
                hero.turnRight();
            }
            hero.step();
        }
    }
}
