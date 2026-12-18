import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.turnRight();
        hero.step(1);
        hero.turnLeft();
        hero.step(1);
        hero.turnRight();
        hero.step(1);
        hero.turnLeft();
        hero.step(1);
        hero.turnRight();
        hero.step(1);
        hero.turnLeft();
        hero.step(1);
        hero.turnRight();
        hero.step(3);
        hero.turnRight();
        hero.step(3);
    }
}
