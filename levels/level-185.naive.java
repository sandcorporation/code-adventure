import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(22);
        hero.turnRight();
        hero.step(4);
        hero.turnRight();
        hero.step();
    }
}
