import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(14);
        hero.turnRight();
        hero.step(5);
        hero.turnRight();
        hero.step(14);
        hero.turnRight();
        hero.turnLeft();
        hero.turnLeft();
        hero.step(5);
        hero.turnRight();
        hero.turnLeft();
        hero.turnLeft();
        hero.step(9);
        hero.rest(2);
        hero.step(5);
        hero.turnRight();
        hero.step(5);
        hero.turnRight();
        hero.step(6);
        hero.rest(2);
        hero.step(8);
        hero.turnRight();
        hero.turnLeft();
        hero.turnLeft();
        hero.step(5);
        hero.turnRight();
        hero.turnLeft();
        hero.turnLeft();
        hero.step(6);
        hero.rest(2);
        hero.step(3);
        hero.rest(2);
        hero.step(5);
        hero.turnRight();
        hero.step(5);
        hero.turnRight();
        hero.step(13);
    }
}
