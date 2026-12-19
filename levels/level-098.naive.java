import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step();
        hero.turnRight();
        hero.step(2);
        hero.turnLeft();
        hero.step(3);
        hero.turnRight();
        hero.step();
        hero.turnLeft();
        hero.step(2);
        hero.turnRight();
        hero.step(3);
        hero.turnLeft();
        hero.step();
        hero.turnRight();
        hero.step(2);
        hero.turnLeft();
        hero.step(3);
    }
}
