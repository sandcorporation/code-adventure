import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(10);
        hero.turnLeft();
        hero.turnLeft();
        hero.step(11);
    }
}
