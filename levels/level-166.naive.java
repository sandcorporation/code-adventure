import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(6);
        hero.turnLeft();
        hero.turnLeft();
        hero.step(9);
    }
}
