import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.turnLeft();
        hero.step();
        hero.step();
        hero.turnRight();
        hero.step();
        hero.step();
        hero.step();
        hero.turnLeft();
        hero.step();
        hero.step();
        hero.turnRight();
        hero.step();
        hero.step();
        hero.step();
        hero.turnLeft();
        hero.step();
        hero.step();
        hero.turnRight();
        hero.step();
        hero.step();
        hero.step();
    }
}
