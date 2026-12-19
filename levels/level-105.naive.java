import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(8);
        hero.turnRight();
        hero.step(4);
        hero.turnLeft();
        hero.turnLeft();
        hero.step(8);
        hero.turnLeft();
        hero.step(8);
    }
}
