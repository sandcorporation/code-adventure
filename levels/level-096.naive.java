import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.turnRight();
        hero.step(5);
        hero.turnRight();
        hero.step(4);
        hero.turnLeft();
        hero.step(4);
        hero.turnRight();
        hero.step(4);
        hero.turnLeft();
        hero.step(3);
    }
}
