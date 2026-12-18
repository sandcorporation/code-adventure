import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(1);
        hero.rest(2);
        hero.step(3);
        hero.turnRight();
        hero.step(3);
        hero.turnRight();
        hero.step(4);
        hero.turnRight();
        hero.step(1);
    }
}
