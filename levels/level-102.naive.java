import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(8);
        hero.turnLeft();
        hero.step(6);
        hero.turnRight();
        hero.step(8);
        hero.turnRight();
        hero.step(6);
    }
}
