import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.rest(2);
        hero.step(1);
        hero.rest(2);
        hero.step(4);
        hero.rest(2);
        hero.step(1);
        hero.rest(2);
        hero.step(2);
        hero.turnRight();
        hero.rest(2);
        hero.step(1);
        hero.rest(2);
        hero.step(4);
        hero.turnRight();
        hero.step(8);
        hero.turnRight();
        hero.step(2);
        hero.rest(2);
        hero.step(1);
        hero.turnRight();
        hero.rest(2);
        hero.step(1);
        hero.rest(2);
        hero.step(2);
        hero.rest(2);
        hero.step(1);
        hero.turnLeft();
        hero.turnLeft();
        hero.rest(2);
        hero.step(1);
        hero.rest(2);
        hero.step(4);
        hero.turnLeft();
        hero.step(3);
        hero.turnLeft();
        hero.step(2);
        hero.rest(2);
        hero.step(2);
        hero.rest(2);
        hero.step(4);
        hero.turnLeft();
        hero.step(5);
        hero.turnLeft();
        hero.step(1);
        hero.rest(2);
        hero.step(2);
        hero.rest(2);
        hero.step(1);
        hero.rest(2);
        hero.step(4);
    }
}

