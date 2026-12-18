import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step();
        hero.step();
        hero.step();
        hero.step();
        hero.turnRight();
        hero.step();
        hero.step();
        hero.step();
        hero.step();
        hero.turnLeft();
        hero.turnLeft();
        hero.rest(2);
        hero.turnRight();
        hero.step();
        hero.step();
        hero.step();
        hero.step();
        hero.step();
        hero.step();
        hero.turnLeft();
        hero.step();
        hero.step();
        hero.step();
        hero.turnRight();
        hero.turnRight();
        hero.step();
        hero.step();
        hero.step();
        hero.turnLeft();
        hero.step();
        hero.step();
        hero.step();
        hero.step();
        hero.rest(2);
        hero.rest(2);
        hero.turnRight();
        hero.step();
        hero.step();
        hero.step();
        hero.step();
        hero.step();
    }
}
