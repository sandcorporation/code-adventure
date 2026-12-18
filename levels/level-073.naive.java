import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        for (int i = 0; i < 3; i++) {
            hero.step();
            hero.turnRight();
            hero.step();
            hero.turnLeft();
            hero.step();
            hero.turnRight();
            hero.step();
            hero.turnLeft();
            hero.step(3);
        }
    }
}
