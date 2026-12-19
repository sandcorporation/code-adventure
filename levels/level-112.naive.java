import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(6);
        hero.turnLeft();
        hero.step(5);
        hero.turnRight();
        hero.step(6);
        hero.turnRight();
        hero.step(5);
        hero.turnLeft();
        hero.step(6);
    }
}
