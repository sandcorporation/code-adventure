import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(14);
        hero.turnRight();
        hero.step(6);
        hero.turnRight();
        hero.step(14);
        hero.turnLeft();
        hero.step(4);
        hero.turnLeft();
        hero.step(14);
    }
}
