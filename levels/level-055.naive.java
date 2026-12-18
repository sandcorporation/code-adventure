import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(5);
        hero.turnRight();
        hero.step(5);
        hero.turnRight();
        hero.step(4);
    }
}
