import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(2);
        hero.turnLeft();
        hero.step(14);
    }
}
