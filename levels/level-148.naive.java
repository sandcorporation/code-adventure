import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(5);
        hero.turnLeft();
        hero.step(9);
        hero.turnRight();
        hero.step(5);
        hero.turnLeft();
        hero.step(4);
    }
}
