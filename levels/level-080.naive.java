import kr.sandcorp.dungeon.*;

public class Naive extends Adventure {
    @Override
    public void run() {
        hero.step(5);
        hero.rest(2);
        hero.step(7);
        hero.turnRight();
        hero.step(6);
        hero.rest(2);
        hero.step(4);
        hero.turnRight();
        hero.step(1);
        hero.rest(2);
        hero.step(8);
        hero.rest(2);
        hero.step(3);
        hero.turnRight();
        hero.step(2);
        hero.rest(2);
        hero.step(4);
        hero.turnRight();
        hero.step(8);
        hero.turnRight();
        hero.step(2);
        hero.turnRight();
        hero.step(4);
    }
}
