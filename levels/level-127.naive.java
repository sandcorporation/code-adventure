import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step();
        hero.rest(2);
        hero.step(3);
        hero.turnLeft();
        hero.step(3);
        hero.turnLeft();
        hero.turnLeft();
        hero.step(3);
        hero.turnLeft();
        hero.step();
        hero.rest();
        hero.step(3);
        hero.turnRight();
        hero.step(5);
        hero.turnLeft();
        hero.turnLeft();
        hero.step(5);
        hero.turnRight();
        hero.step(2);
        hero.answer(8);
        hero.step();
    }
}
