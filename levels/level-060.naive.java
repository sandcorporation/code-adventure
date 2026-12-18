import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(2);
        hero.rest(2);
        hero.step(2);
        hero.turnRight();
        hero.step(3);
        hero.turnRight();
        hero.turnLeft();
        hero.turnLeft();
        hero.step(4);
        hero.turnRight();
        hero.turnLeft();
        hero.turnLeft();
        hero.step(3);
        hero.turnRight();
        hero.step(2);
        hero.rest(2);
        hero.step(2);
        hero.turnRight();
        hero.step(2);
        hero.rest(2);
        hero.step(4);
        hero.turnRight();
        hero.step(3);
    }
}
