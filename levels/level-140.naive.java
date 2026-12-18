import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(8);
        hero.turnRight();
        hero.step(2);
        hero.turnRight();
        hero.step(3);
        hero.rest(1);
        hero.step(5);
        hero.turnLeft();
        hero.step(2);
        hero.turnLeft();
        hero.step(8);
        hero.turnRight();
        hero.step(2);
        hero.turnRight();
        hero.step(8);
    }
}

