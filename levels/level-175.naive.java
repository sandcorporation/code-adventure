import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(2);
        hero.turnLeft();
        hero.turnRight();
        hero.step(6);
        hero.turnLeft();
        hero.turnRight();
        hero.turnLeft();
        hero.turnRight();
        hero.step(7);
    }
}
