import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(7);
        hero.turnRight();
        hero.step(2);
        hero.turnLeft();
        hero.turnRight();
        hero.turnLeft();
        hero.turnRight();
        hero.step(4);
    }
}
