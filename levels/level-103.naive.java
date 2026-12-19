import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(7);
        hero.turnRight();
        hero.step(4);
        hero.turnRight();
        hero.step(6);
        hero.turnLeft();
        hero.step(4);
        hero.turnLeft();
        hero.step(8);
    }
}
