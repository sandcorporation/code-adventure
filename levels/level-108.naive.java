import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(6);
        hero.turnRight();
        hero.step(3);
        hero.turnLeft();
        hero.step(6);
        hero.turnRight();
        hero.step(3);
        hero.turnLeft();
        hero.step(6);
    }
}
