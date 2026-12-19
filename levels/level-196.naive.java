import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(4);
        hero.turnRight();
        hero.step(4);
        hero.turnLeft();
        hero.step(18);
        hero.turnRight();
        hero.step(4);
    }
}
